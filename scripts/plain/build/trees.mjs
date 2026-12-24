// The Hollow: the dead trees of the plain. Nothing here has a leaf: what one sees from afar is a black drawing on a sick
// sky, so everything rests on how the wood grew.
//
//   grow()    a skeleton: a trunk and great limbs drawn by hand (guides), then twigs that crowd toward the light (space
//             colonisation: every branch end reaches for the free air nearest to it, and dies when it has none)
//   weigh()   how thick it is: Leonardo's rule, a limb's cross-section is the sum of what it carries
//   limbs()   the skeleton cut into limbs, each a line of points that runs out into its thickest child
//   dress()   those limbs as tubes, broken ends as splinters, fine twigs as spikes; fewer of all of it farther off
//   bole()    trunk, roots and the first forks as one sculpture, so that limbs flow out of the trunk instead of sticking in it
//
// usage: node scripts/plain/build/trees.mjs [name ...]     (TELL=1: also what went into each level, and where a rope could hang)
import { Shape, S, carve, sheet, normals, rng, noise, fbm, clamp, lerp, smooth, build } from '../kit.mjs';
import { THREE, BVH } from '../tools.mjs';

const TAU = Math.PI * 2;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k);
const ball = rnd => { for (;;) { const v = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; if (len(v) <= 1) return v; } };
// Any direction square to d, turned by angle t about it.
const around = (d, t) => { const s = norm(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), u = cross(d, s); return add(mul(s, Math.cos(t)), u, Math.sin(t)); };

/* ---------------------------------------------------------------- growth */
// A smooth line through hand-drawn points, a point every `step` metres.
function line(points, step) {
  const P = points, out = [P[0].slice(0, 3)];
  for (let k = 0; k < P.length - 1; k++) {
    const a = P[Math.max(0, k - 1)], b = P[k], c = P[k + 1], d = P[Math.min(P.length - 1, k + 2)], n = Math.max(1, Math.round(dist(b, c) / step));
    for (let j = 1; j <= n; j++) { const t = j / n; out.push([0, 1, 2].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  return out;
}
// guides: [{ path: [[x, y, z] ...], r: [from, to] least radii, bare: metres of it that grow nothing, cut: broken off at its end }]
//   the first stands on the ground; the others start from the wood nearest to their first point
// clouds: [{ c: centre, r: half sizes, n: how many buds of light, hollow: 0..1 empties its middle }]
function grow({ seed, guides, clouds, step = .33, near = 2.3, kill = .75, keep = .55, pull = () => [0, .08, 0], wander = .3, gnarl = .1, rounds = 70, most = 1500 }) {
  const rnd = rng(seed), N = [];
  const node = (p, up, more) => { N.push({ p, up, kids: [], d: up < 0 ? [0, 1, 0] : norm(sub(p, N[up].p)), min: 0, bare: false, ...more }); if (up >= 0) N[up].kids.push(N.length - 1); return N.length - 1; };
  for (const g of guides) {
    let pts = line(g.path, step), up = -1, run = 0;
    if (N.length) { let best = 1e9; N.forEach((n, j) => { const d = dist(n.p, pts[0]); if (d < best) { best = d; up = j; } }); pts = pts.slice(1); }
    pts.forEach((p, k) => {
      const f = k / Math.max(1, pts.length - 1), a = gnarl * smooth(0, 1.2, run); run += step;
      p = add(p, [noise(p[0] * 1.1, p[1] * 1.1, p[2] * 1.1, seed + 3) * a, noise(p[0] * 1.1, p[1] * 1.1, p[2] * 1.1, seed + 4) * a * .8, noise(p[0] * 1.1, p[1] * 1.1, p[2] * 1.1, seed + 5) * a]);
      up = node(p, up, { min: g.r ? lerp(g.r[0], g.r[1], f) : 0, trunk: g === guides[0], bare: run <= (g.bare || 0) || !!g.cut, cut: !!g.cut && k === pts.length - 1, guide: true });
    });
  }
  let air = [];
  for (const c of clouds) for (let k = 0; k < c.n; k++) { let v; do v = ball(rnd); while (c.hollow && len(v) < c.hollow * rnd()); air.push({ p: [c.c[0] + v[0] * c.r[0], c.c[1] + v[1] * c.r[1], c.c[2] + v[2] * c.r[2]], d: 1e9, n: -1 }); }
  const seen = j => { if (N[j].bare) return; for (const a of air) { const d = dist(a.p, N[j].p); if (d < a.d) { a.d = d; a.n = j; } } };
  N.forEach((_, j) => seen(j)); air = air.filter(a => a.d > kill);
  for (let round = 0; round < rounds && air.length && N.length < most; round++) {
    const want = new Map();
    for (const a of air) if (a.d < near) { const d = norm(sub(a.p, N[a.n].p)), w = want.get(a.n); w ? want.set(a.n, add(w, d)) : want.set(a.n, d); }
    const born = [];
    for (const [j, w] of want) {
      const n = N[j], d = norm(add(add(add(norm(w), n.d, keep), pull(n.p, n.d)), ball(rnd), wander));
      if (dot(d, n.d) < .25 && !n.guide || n.kids.length > 2 || n.kids.some(k => dot(N[k].d, d) > .8)) { n.tired = (n.tired || 0) + 1; if (n.tired > 2) n.bare = true; continue; }
      born.push(node(add(n.p, d, step * rnd.range(.8, 1.2)), j));
    }
    for (const a of air) if (a.n >= 0 && N[a.n].bare) { a.d = 1e9; a.n = -1; N.forEach((n, j) => { if (n.bare) return; const d = dist(a.p, n.p); if (d < a.d) { a.d = d; a.n = j; } }); }
    born.forEach(seen); if (!born.length && !want.size) break;
    air = air.filter(a => a.d > kill);
  }
  return N;
}
// Radii from what each limb carries; then a few limbs are broken off, and what hung on them goes.
function weigh(N, { R, tip = .012, e = 2.1, breaks = 0, seed = 1, sway = 1, from = [.035, .16], girth }) {
  const rnd = rng(seed + 77);
  for (let j = N.length - 1; j >= 0; j--) { const n = N[j]; n.s = n.kids.reduce((a, k) => a + N[k].s, 0) + (n.kids.length ? .12 : 1); }
  const k = R / N[0].s ** (1 / e); for (const n of N) n.r = Math.max(tip, k * n.s ** (1 / e), n.min);
  if (girth) N.forEach(n => { if (n.trunk) n.r = girth(n.p[1]); });
  N.forEach(n => { if (n.up >= 0) n.r = Math.min(n.r, N[n.up].r * .995); });
  const gone = j => { for (const c of N[j].kids) gone(c); N[j].gone = true; };
  const ripe = N.map((n, j) => j).filter(j => !N[j].guide && !N[j].cut && N[j].r > from[0] && N[j].r < from[1] && N[j].kids.length); let left = breaks;
  while (left > 0 && ripe.length) { const [j] = ripe.splice(Math.floor(rnd() * ripe.length), 1), n = N[j]; if (n.gone || N[n.up].cut) continue; for (const c of n.kids) gone(c); n.kids = []; n.cut = true; left--; }
  for (const n of N) { const u = n.up < 0 ? null : N[n.up]; n.w = u ? clamp(u.w + .055 * sway * smooth(.09, .02, n.r), 0, .45) : 0; n.kids = n.kids.filter(c => !N[c].gone); }
  return N;
}
// The skeleton as limbs: { pts: [{ p, r, w }], up: index of the limb it grows from, order, end: 'tip' | 'break', first: node indices }
function limbs(N) {
  const out = [], todo = [[0, -1, -1, 0]];
  while (todo.length) {
    const [start, stem, up, order] = todo.shift(), L = { pts: [], ids: [], up, order, end: 'tip' }, me = out.push(L) - 1;
    if (stem >= 0) { const s = N[stem], n = N[start]; L.pts.push({ p: s.p, r: Math.min(s.r * .9, n.r * 1.3), w: s.w }); L.ids.push(stem); }
    for (let j = start; ;) {
      const n = N[j]; L.pts.push({ p: n.p, r: n.r, w: n.w, bole: n.bole }); L.ids.push(j); if (n.cut) { L.end = 'break'; break; } if (!n.kids.length) break;
      const kids = n.kids.slice().sort((a, b) => N[b].s * (1 + .5 * dot(N[b].d, n.d)) - N[a].s * (1 + .5 * dot(N[a].d, n.d)));
      for (const c of kids.slice(1)) todo.push([c, j, me, order + 1]); j = kids[0];
    }
    // a little ease along the line: growth in steps leaves corners
    for (let pass = 0; pass < 2; pass++) { const q = L.pts.map(v => v.p); for (let k = 1; k < q.length - 1; k++) if (L.ids[k] !== undefined) L.pts[k] = { ...L.pts[k], p: mix(q[k], mul(add(q[k - 1], q[k + 1]), .5), .3) }; }
    L.long = L.pts.reduce((a, v, k) => k ? a + dist(v.p, L.pts[k - 1].p) : 0, 0);
  }
  return out;
}

/* ---------------------------------------------------------------- wood as triangles */
const blank = () => ({ p: [], n: [], uv: [], i: [], c: [], w: [] });
const vert = (m, p, n, u, v, c, w) => { m.p.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); m.uv.push(u, v); m.c.push(c[0], c[1], c[2], c[3] || 0); m.w.push(w); return m.p.length / 3 - 1; };
// A tube with n sides looks thinner than the round thing it stands for: by this much.
const round = n => Math.PI / (n * Math.sin(Math.PI / n));
// pts: [{ p, r, w, c }]. sides(r) -> how many; end 'tip' runs out to a point, 'break' ends in splinters (their inside goes to `wood`), 'open' is left open (hidden).
function skin(m, wood, pts, { sides, end = 'tip', rnd }) {
  const n = pts.length; if (n < 2) return;
  let side = null, run = rnd() * 7, last = null, lastN = 0, span = 0, off = rnd() * 3; const spin = rnd() * TAU;
  for (let k = 0; k < n; k++) {
    const q = pts[k], d = norm(sub(pts[Math.min(n - 1, k + 1)].p, pts[Math.max(0, k - 1)].p)); if (k) run += dist(q.p, pts[k - 1].p);
    if (!side) side = norm(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); else side = norm(sub(side, mul(d, dot(side, d))));
    const up = cross(d, side), c = q.c || [1, 1, 1];
    if (k === n - 1 && end === 'tip') { const a = vert(m, q.p, d, off + span / 2, run, c, q.w); for (let s = 0; s < lastN; s++) m.i.push(last + s, last + s + 1, a); break; }
    const s0 = Math.max(3, Math.min(lastN || 99, sides(q.r))), broken = k === n - 1 && end === 'break';
    const ring = (cnt, spanOf, jags) => {
      const base = m.p.length / 3, slope = k && k < n - 1 ? clamp((q.r - pts[k + 1].r) / (dist(q.p, pts[k + 1].p) || 1), -.5, .5) : 0;
      for (let s = 0; s <= cnt; s++) { const t = s / cnt * TAU + spin, o = add(mul(side, Math.cos(t)), up, Math.sin(t)), rr = q.r * round(cnt); vert(m, add(add(q.p, o, rr), d, jags ? jags[s % cnt] : 0), norm(add(o, d, slope * .7)), off + s / cnt * spanOf, run + (jags ? jags[s % cnt] : 0), jags ? c.map(v => v * .8) : c, q.w); }
      return base;
    };
    const spanAt = r => r > .13 ? Math.max(1, Math.round(r * TAU / 1.2)) * 1.2 : Math.max(.09, r * TAU);
    if (last === null) { span = spanAt(q.r); lastN = s0; last = ring(s0, span); continue; }
    const jags = broken ? Array.from({ length: s0 }, (_, s) => q.r * (s % 2 ? rnd.range(.5, 2.4) : rnd.range(-.6, .5))) : null, now = ring(s0, span, jags);
    for (let a = 0, b = 0; a < lastN || b < s0;) if (b === s0 || a < lastN && (a + 1) / lastN <= (b + 1) / s0 + 1e-6) { m.i.push(last + a, last + a + 1, now + b); a++; } else { m.i.push(last + a, now + b + 1, now + b); b++; }
    if (broken && wood) {                             // the torn inside: a cup of pale wood below a ragged rim
      const c0 = vert(wood, add(q.p, d, -q.r * .5), d, 0, 0, [.62, .5, .42], q.w), b0 = wood.p.length / 3;
      for (let s = 0; s <= s0; s++) { const o = (now + s) * 3; vert(wood, [m.p[o], m.p[o + 1], m.p[o + 2]], norm(add(d, [m.n[o], m.n[o + 1], m.n[o + 2]], -.8)), s / s0 * .3, q.r + jags[s % s0], [1.15, 1, .85], q.w); }
      for (let s = 0; s < s0; s++) wood.i.push(c0, b0 + s, b0 + s + 1);
    }
    last = now; if (s0 !== lastN) { lastN = s0; span = spanAt(q.r); last = ring(s0, span); } else lastN = s0;
  }
}
// A thorn, twig or splinter: three sides from a base that sits inside its branch to a point; `bend` gives it a knee.
function spike(m, a, b, r, w0, w1, c, bend = null, tint1 = 1) {
  const d = norm(sub(b, a)), L = dist(a, b), R = r * round(3), t = (a[0] * 7.3 + a[1] * 3.1 + a[2] * 5.7) % TAU, o = [0, 1, 2].map(k => around(d, t + k * TAU / 3)), u0 = a[0] * 1.7, v0 = a[2] * 2.3 + a[1];
  let base = o.map((q, k) => vert(m, add(a, q, R), q, u0 + k * r * 2, v0, c, w0));
  if (bend) { const e = add(mul(add(a, b), .5), bend), next = o.map((q, k) => vert(m, add(e, q, R * .62), q, u0 + k * r * 2, v0 + L / 2, c, (w0 + w1) / 2)); for (let k = 0; k < 3; k++) { const l = (k + 1) % 3; m.i.push(base[k], base[l], next[k], base[l], next[l], next[k]); } base = next; }
  const tip = vert(m, b, d, u0 + r * 2, v0 + L, c.map(v => v * tint1), w1); for (let k = 0; k < 3; k++) m.i.push(base[k], base[(k + 1) % 3], tip);
}
// A spindle (a seed head): from a through a ring at b to c.
function spindle(m, a, b, c, r, w, col) {
  const d = norm(sub(c, a)), o = [0, 1, 2].map(k => around(d, k * TAU / 3 + a[0] * 9)), A = vert(m, a, mul(d, -1), 0, 0, mul(col, .8), w), C = vert(m, c, d, 0, dist(a, c), mul(col, 1.1), Math.min(1, w + .15)), R = o.map((q, k) => vert(m, add(b, q, r * round(3)), q, k * r * 2, dist(a, b), col, w));
  for (let k = 0; k < 3; k++) { const l = (k + 1) % 3; m.i.push(A, R[l], R[k], R[k], R[l], C); }
}
// Fewer points along a limb, never straying more than its own thickness allows.
function ease(pts, tol, most = 99) {
  for (let k = 1; ; k *= 1.35) { const q = easeOnce(pts, r => tol(r) * k); if (q.length <= most || k > 1e3) return q; }
}
function easeOnce(pts, tol) {
  const keep = new Set([0, pts.length - 1]), cut = (a, b) => {
    let worst = 0, at = -1; const A = pts[a].p, D = sub(pts[b].p, A), l = dot(D, D) || 1;
    for (let k = a + 1; k < b; k++) { const t = clamp(dot(sub(pts[k].p, A), D) / l), off = dist(pts[k].p, add(A, D, t)) / tol(pts[k].r) + Math.abs(pts[k].r - lerp(pts[a].r, pts[b].r, t)) / (pts[k].r * .5 + .01) * .8; if (off > worst) { worst = off; at = k; } }
    if (worst > 1) { keep.add(at); cut(a, at); cut(at, b); }
  };
  cut(0, pts.length - 1); return [...keep].sort((a, b) => a - b).map(k => pts[k]);
}

// The point of a line closest to p; and a limb moved so that it starts on its (simplified) parent, easing back to its own place.
function nearest(pts, p) {
  let best = 1e9, at = p; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1].p, d = sub(pts[k].p, a), q = add(a, d, clamp(dot(sub(p, a), d) / (dot(d, d) || 1))), l = dist(p, q); if (l < best) { best = l; at = q; } }
  return at;
}
function settle(pts, on) { const off = sub(nearest(on, pts[0].p), pts[0].p); if (len(off) < .004) return pts; let run = 0; return pts.map((q, k) => { if (k) run += dist(q.p, pts[k - 1].p); return { ...q, p: add(q.p, off, smooth(1.2, 0, run)) }; }); }

/* ---------------------------------------------------------------- colour */
// Lichen on the north, wet dark at the foot, bleached where the bark has gone, mottled everywhere.
const barkTint = ({ lichen = 1, foot = 1.6, bleach = 1, warm = 0, dark = 1, seed = 1, top = 10 } = {}) => (x, y, z, nx, ny, nz) => {
  const m = fbm(x * 1.3, y * .55, z * 1.3, seed, 3), f = fbm(x * 4.1, y * 1.7, z * 4.1, seed + 9, 2);
  let c = [.98 + warm * .12, .93 + warm * .02, .9 - warm * .06];
  const pale = bleach * smooth(.02, .5, m + ny * .12 + y / top * .3 - .2); c = mix(c, [1.55, 1.5, 1.45], pale * .7);
  const li = lichen * smooth(.15, .75, -nz * .62 + ny * .28 + f * .7) * smooth(top * .95, top * .3, y); c = mix(c, [1, 1.23, .95], li * .8);
  const wet = smooth(foot, 0, y + m * foot * .45); c = mix(c, [.36, .34, .3], wet * .88);
  const k = dark * .9 * (1 + f * .3) * lerp(1, .74, smooth(.1, -.7, ny)); return c.map(v => clamp(v * k, .05, 1.95));
};
const HEART = (x, y, z) => { const f = fbm(x * 5, y * 2, z * 5, 5, 2); return [.7 + f * .16, .655 + f * .16, .585 + f * .14]; };

/* ---------------------------------------------------------------- dressing a skeleton */
// Three levels of detail of the same wood. sides: how many round a limb of radius r; tol: how far a line may stray (in radii,
// plus metres); least: nothing thinner than this (it would only flicker); fat: what the lost twigs weighed.
const LEVELS = [
  { sides: r => r > .3 ? 9 : r > .15 ? 7 : r > .07 ? 5 : r > .04 ? 4 : 3, tol: r => r * .4 + .022, k: 1, least: .008, fat: 1, more: 0, twig: 1, points: r => r > .2 ? 13 : r > .1 ? 8 : r > .055 ? 6 : r > .034 ? 4 : 3 },
  { sides: r => r > .24 ? 5 : r > .1 ? 4 : 3, tol: r => r * .8 + .06, k: 1, least: .024, fat: 1.08, more: .01, twig: 2.3, points: r => r > .2 ? 5 : r > .11 ? 4 : r > .03 ? 3 : 2 },
  { sides: r => r > .16 ? 4 : 3, tol: r => r > .3 ? r * .4 + .1 : r * .8 + .2, k: 1, least: .05, fat: 1.15, more: .028, twig: 4, points: r => r > .3 ? 4 : r > .13 ? 3 : 2 }
];
// The same for wood k times as big (or as far off).
const scaled = k => LEVELS.map(V => ({ k, more: V.more * k, sides: r => V.sides(r / k), tol: r => V.tol(r / k) * k, least: V.least * k, fat: V.fat, twig: V.twig, points: r => V.points(r / k) }));
// Fine wood to hang on thin limbs. Each: { a, b, bend, r, w0, w1, forks: [[a, b, r] ...] }, in an order that thins out evenly.
function sprays(L, { seed, every = .3, size = [.35, .9], thin = .05, angle = [.6, 1], rise = .25, r = .0105, forks = 2, ends = 3 }) {
  const rnd = rng(seed + 501), out = [];
  const one = (p, d, r0, w, big, on) => {
    const l = rnd.range(...size) * big, turn = rnd() * TAU, a = rnd.range(...angle), dir = norm(add(add(mul(d, Math.cos(a)), around(d, turn), Math.sin(a)), [0, rise, 0])), b = add(p, dir, l), knee = mul(add(ball(rnd), [0, -rise * .5, 0]), l * .11), rr = Math.min(r * (.7 + l * .55), Math.max(r0, .006)), t = { a: p, b, bend: knee, r: rr, w0: w, w1: clamp(w + l * .22, 0, .65), long: l, on, forks: [], key: rnd() / (.5 + l) };
    for (let k = 0; k < forks; k++) { const f = rnd.range(.3, .8), at = add(add(p, sub(b, p), f), knee, 1 - Math.abs(f - .5) * 2), v = norm(add(add(dir, around(dir, turn + k * 2.6 + rnd()), .85), [0, rise * .6, 0])); t.forks.push([at, add(at, v, l * rnd.range(.3, .55)), rr * .72, lerp(w, t.w1, f)]); }
    out.push(t);
  };
  for (const [j, l] of L.entries()) {
    if (l.end !== 'break') { const n = l.pts.length, q = l.pts[n - 1], d = norm(sub(q.p, l.pts[Math.max(0, n - 2)].p)); for (let k = 0; k < ends; k++) one(add(q.p, d, -.02 - k * .05), d, q.r, q.w, k ? .8 : 1.1, j); }
    for (let k = 1; k < l.pts.length; k++) { const q = l.pts[k], a = l.pts[k - 1]; if (q.r > thin || q.bole) continue; if (rnd() < dist(q.p, a.p) / every) { const f = rnd(); one(add(a.p, sub(q.p, a.p), f), norm(sub(q.p, a.p)), lerp(a.r, q.r, f), lerp(a.w, q.w, f), .85, j); } }
  }
  return out.sort((a, b) => a.key - b.key);
}
// The shape of one level: limbs by weight until the budget's share is spent, then fine wood until it is full.
function dress(L, twigs, { lod, budget, share = .68, seed = 1, tint, layer = 'bark', shade = {}, extra, heart = HEART, levels = LEVELS }) {
  const V = levels[lod], rnd = rng(seed + lod * 7), m = blank(), wood = blank(), tri = () => (m.i.length + wood.i.length) / 3, s = new Shape(), drawn = new Map();
  if (extra) extra(s, lod); const spent = s.triangles, room = budget - spent;
  const thinC = r => r > .1 ? [1, 1, 1] : r > .035 ? mix([1, 1, 1], [1.12, 1.08, 1.02], smooth(.1, .04, r)) : mix([.74, .72, .7], [1.12, 1.08, 1.02], smooth(.012, .035, r));
  const order = L.map((l, j) => ({ l, j, v: l.long * Math.sqrt(l.pts[Math.min(1, l.pts.length - 1)].r) * (l.end === 'break' ? lod === 2 ? .7 : 1.5 : 1) + (l.order === 0 ? 1e3 : 0) })).sort((a, b) => b.v - a.v);
  for (const { l, j } of order) {
    if (l.up >= 0 && !drawn.has(l.up)) continue; if (tri() > room * share) break;
    let pts = l.pts; const f = pts.findIndex(q => !q.bole); if (l.up >= 0) pts = settle(pts, drawn.get(l.up)); const whole = pts; let root = null;   // (root: the hidden ring where the tube comes out of the bole)
    if (lod < 2 && f !== 0) { if (f < 0) { drawn.set(j, whole); continue; } if (f > 1) { root = { ...pts[f - 1], p: mix(pts[f - 1].p, pts[f - 2].p, .28), r: pts[f - 1].r * .55, c: [1, 1, 1] }; pts = pts.slice(f - 1); pts[0] = { ...pts[0], r: pts[0].r * 1.03 }; } }
    if (!l.order && lod === 2) pts = [{ ...pts[0], p: add(pts[0].p, [0, -.12, 0]), r: pts[0].r * 1.18 }, ...pts.slice(1)];
    if (l.end === 'tip') { const a = pts[pts.length - 1], b = pts[pts.length - 2]; pts = [...pts, { ...a, bole: false, p: add(a.p, norm(sub(a.p, b.p)), .1 + a.r * 5), r: a.r * .7, w: a.w + .03 }]; }
    pts = ease(pts, V.tol, V.points(pts[Math.min(1, pts.length - 1)].r) + (lod ? 0 : l.long > 2.6 * V.k ? 2 : l.long > 1.3 * V.k ? 1 : 0)).map(q => { const r = Math.max(q.r * V.fat + V.more, V.least); return { ...q, r, c: thinC(q.r / V.k) }; }); if (root) pts.unshift(root); drawn.set(j, f > 1 && lod < 2 ? [...whole.slice(0, f - 1), ...pts.slice(1)] : pts);
    skin(m, wood, pts, { sides: V.sides, end: l.end === 'break' && (lod < 2 || pts[pts.length - 1].r > .2 * V.k) ? 'break' : 'tip', rnd });
  }
  let hung = 0;
  for (const t of twigs) {
    if (tri() >= room - 2) break; const c = [.74, .7, .68], r = Math.max(t.r * V.twig, V.least * .8);
    if (t.on !== undefined && !drawn.has(t.on)) continue; hung++;
    const a0 = lod && t.on !== undefined ? nearest(drawn.get(t.on), t.a) : t.a, b0 = lod ? add(t.b, sub(a0, t.a), .7) : t.b;
    spike(m, a0, b0, r, t.w0, t.w1, c, lod || t.long < .5 ? null : t.bend, .85); if (!lod) for (const [a, b, q, w] of t.forks) spike(m, t.long < .5 ? add(a, t.bend, -(1 - Math.abs(dist(a, t.a) / t.long - .5) * 2)) : a, b, q, w, t.w1, c, null, .85);
  }
  s.add(m, layer, { tint }); if (wood.i.length) s.add(wood, 'straw', { tint: heart });
  if (process.env.TELL) console.log('  level', lod, 'limbs', drawn.size, 'of', L.length, 'twigs', hung, 'of', twigs.length, 'bole', spent, 'wood', tri());
  return s.shade({ rays: 40, reach: 1.6, dark: .32, bias: .05 * V.k, ...shade });   // (the bias keeps the seam where a tube leaves the bole from going black)
}

/* ---------------------------------------------------------------- the bole: trunk, roots and forks in one piece */
// Everything of the skeleton thicker than `r` becomes a field; dress() starts its tubes just inside it.
// roots: how many; spread: their reach in trunk radii; flutes: [how deep, how many, twist a metre]; holes: fields to cut away.
function bole(N, { r = .12, seed = 1, roots = 6, spread = 3, flutes = [.07, 5, .5], rough = .05, holes = [], blend = .5, sink = .08, upto = 99 }) {
  const rnd = rng(seed + 900), R = N[0].r, lo = [1e9, -sink, 1e9], hi = [-1e9, 0, -1e9];
  const grow = (p, q) => { for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], k === 1 ? -sink : p[k] - q); hi[k] = Math.max(hi[k], p[k] + q); } };
  N.forEach((n, j) => { if (!n.gone) n.bole = j === 0 || !!(n.r > r && n.p[1] < upto && N[n.up].bole); });
  const all = limbs(N), fields = [], axis = [];
  for (const l of all) { const q = l.pts.filter((v, k) => k === 0 || v.bole); if (q.length < 2 || !q[1].bole) continue; const f = []; q.forEach((v, k) => { grow(v.p, v.r + .1); if (!l.order) axis.push(v); if (k) f.push(S.limb(q[k - 1].p, v.p, q[k - 1].r * (k === 1 && l.order ? .9 : 1), v.r * (k === q.length - 1 && !(l.end === 'break' && q.length === l.pts.length) ? l.order ? .9 : .99 : 1))); }); fields.push(S.union(...f)); }
  const foot = [];
  for (let k = 0; k < roots; k++) {
    const t = (k + rnd.range(-.3, .3)) / roots * TAU, out = R * spread * rnd.range(.6, 1.15), w = rnd.range(-.5, .5), at = (f, y) => [N[0].p[0] + Math.sin(t + w * f * f) * out * f, y, N[0].p[2] + Math.cos(t + w * f * f) * out * f], a = [at(.08, R * rnd.range(1.6, 2.4)), at(.32, R * rnd.range(.55, .8)), at(.62, R * .2), at(1, -sink - .02)], q = [.3, .36, .26, .12].map(v => v * R * rnd.range(.85, 1.15));
    a.forEach((p, j) => grow(p, q[j] + .05)); foot.push(S.union(...a.slice(1).map((p, j) => S.limb(a[j], p, q[j], q[j + 1]))));
  }
  const k = R * blend, body = S.blend(k, ...fields, ...foot);
  const mid = y => { let a = axis[0], b = a; for (let j = 1; j < axis.length; j++) { b = axis[j]; if (b.p[1] >= y) break; a = b; } const f = clamp((y - a.p[1]) / (b.p[1] - a.p[1] || 1)); return [lerp(a.p[0], b.p[0], f), lerp(a.p[2], b.p[2], f), lerp(a.r, b.r, f)]; };
  const wood = (x, y, z) => { let d = body(x, y, z); if (d > .5 * R + .1 || d < -.6 * R - .1) return d; const c = mid(y), t = Math.atan2(x - c[0], z - c[1]), h = Math.hypot(x - c[0], z - c[1]), calm = smooth(.25, .85, c[2] / R) * smooth(upto, upto * .55, y) * smooth(2.4 * R, 1.15 * R, h) + .12;
    d -= flutes[0] * R * (Math.cos(t * flutes[1] + y * flutes[2] * TAU + noise(x, y, z, seed) * 2) - .15) * calm;
    return d + fbm(x * 2.6 / R * .4, y * .9 / R * .4, z * 2.6 / R * .4, seed + 2, 3) * rough * R * 2 * calm; };
  const f = holes.length ? S.carve(.05 * R / .4, wood, ...holes) : wood, lift = (x, y, z) => f(x, y - sink, z);
  return { limbs: all, field: f, axis, mesh: (count, cell, error = .03) => { const m = carve(lift, [lo[0] - .1, -.05, lo[2] - .1], [hi[0] + .1, hi[1] + sink + .15, hi[2] + .1], cell, count, { floor: true, error }); for (let j = 1; j < m.p.length; j += 3) m.p[j] -= sink; m.w = undefined; return whole(m); } };
}
// Only the biggest piece of a sculpture: thin roots may leave crumbs where they dip into the ground.
function whole(m) {
  const id = new Map(), root = [], at = v => { const k = [0, 1, 2].map(j => Math.round(m.p[v * 3 + j] * 1e3)).join(); let j = id.get(k); if (j === undefined) { j = root.length; id.set(k, j); root.push(j); } while (root[j] !== j) j = root[j]; return j; }, size = new Map();
  for (let t = 0; t < m.i.length; t += 3) { const a = at(m.i[t]); root[at(m.i[t + 1])] = a; root[at(m.i[t + 2])] = a; }
  for (let t = 0; t < m.i.length; t += 3) { const a = at(m.i[t]); size.set(a, (size.get(a) || 0) + 1); }
  const big = [...size].sort((a, b) => b[1] - a[1])[0][0], i = []; for (let t = 0; t < m.i.length; t += 3) if (at(m.i[t]) === big) i.push(m.i[t], m.i[t + 1], m.i[t + 2]);
  return { ...m, i };
}
// Bark coming away: strips that hold on at the top and curl out at the foot. field: whose skin they hang on.
function peel(s, field, { at, out, long, wide, tint, curl = .5 }) {
  let p = add(at, out, 1.2); for (let k = 0; k < 110 && field(...p) > .004; k++) p = add(p, out, -.01);
  const side = norm(cross([0, 1, 0], out)), m = normals(sheet((u, v) => { const o = .014 + v * v * long * curl * .5 + Math.abs(u - .5) * wide * .35 * (1 - v), q = add(add(p, side, (u - .5) * wide * (1 - v * .45) + v * v * .05), out, o); return [q[0], q[1] - long * v * (1 - .12 * v), q[2]]; }, 1, 3, { width: wide, height: long }), 60);
  s.add(m, 'bark', { tint: (...q) => mul(tint(...q), .88) });
}

/* ---------------------------------------------------------------- a whole tree */
function tree(o) {
  const N = weigh(grow(o), o), B1 = bole(N, { seed: o.seed, ...o.bole, r: Math.max(o.bole.r || .12, N[0].r * .45) }), B = bole(N, { seed: o.seed, ...o.bole }), L = B.limbs, tint = barkTint({ seed: o.seed, top: o.top || 10, ...o.tint });
  const T = sprays(L, { seed: o.seed, ...o.twigs });
  const budget = o.budget || [3480, 540, 118], count = o.count || [540, 90];
  if (o.fit) o.fit({ N, L, T, B }); if (process.env.TELL && o.top < 20) console.log('  ropes', ropes(L, { thin: o.top < 6 ? .035 : .055, thick: .3, away: o.top < 6 ? .8 : 1.3, low: 1.75, high: 6.5, gap: .8, body: 2.2, most: 8 }).map(q => '[' + q.p.map(v => v.toFixed(2)).join(', ') + ']').join(' '));
  // (the second level's bole stops lower: thinned that hard, its thinner forks would vanish)
  return [0, 1, 2].map(lod => dress(lod === 1 ? B1.limbs : L, T, {
    lod, budget: budget[lod], share: o.share?.[lod] ?? [.64, .84, .9][lod], seed: o.seed, tint, shade: o.shade, levels: o.levels || LEVELS, heart: o.heart || HEART,
    extra: (s, k) => { const mesh = k < 2 ? (k ? B1 : B).mesh(count[k], k ? o.cell * 1.5 : o.cell, k ? .08 : .03) : null; if (mesh) s.add(mesh, 'bark', { tint: o.boleTint || tint, glow: o.glow || 0 }); if (o.extra) o.extra(s, k, { B, N, L, tint, mesh }); }
  }));
}

const parts = {
  // An old oak that had a field to itself: a short bole, elbows, one great limb lying out over the ground.
  tree_a: () => tree({
    seed: 11, R: .5, e: 1.62, tip: .012, step: .34, near: 2.2, kill: .62, wander: .5, gnarl: .26, top: 11, cell: .062, breaks: 7,
    pull: (p, d) => [0, p[1] > 7.5 ? -.03 : .12, 0],
    guides: [
      { path: [[0, 0, 0], [.14, .9, .05], [-.06, 1.8, .1], [.1, 2.7, 0], [.46, 3.7, -.1], [.16, 4.9, -.15], [.8, 6, .1], [.6, 7.2, .1]], r: [.5, .07], bare: 3 },
      { path: [[.05, 2.4, 0], [.95, 3.3, .3], [2.1, 3.7, .15], [3, 3.35, .5], [4, 3.9, .3], [4.9, 3.75, .5]], r: [.27, .045], bare: 1 },
      { path: [[.05, 2.7, 0], [-.75, 3.8, -.3], [-1.15, 5, -.2], [-2.25, 5.9, .1], [-2.2, 7.1, .2]], r: [.24, .05], bare: 1 },
      { path: [[-.02, 2.2, .1], [-1.2, 2.8, .8], [-2.5, 2.8, 1.4], [-3.4, 3.5, 1.15], [-4.6, 3.3, 1.2]], r: [.21, .04], bare: 1 },
      { path: [[.1, 2.6, 0], [.35, 3.6, -1.2], [.1, 4.4, -2.4], [.85, 5.2, -3.3]], r: [.18, .04], bare: 1 },
      { path: [[.1, 2.8, 0], [.55, 3.7, 1.3], [.2, 4.7, 2.3], [-.35, 5.2, 3.3]], r: [.16, .04], bare: 1 },
      { path: [[.3, 3.9, -.1], [1.3, 5.1, -.5], [2.4, 5.7, -.9], [3, 6.8, -.9]], r: [.13, .04], bare: .7 },
      { path: [[0, 1.7, .1], [.75, 2.05, -.45], [1.25, 2.5, -.85]], r: [.17, .12], cut: true }
    ],
    clouds: [
      { c: [.7, 8.7, .1], r: [2.5, 1.9, 2.2], n: 260 }, { c: [-2.9, 7.7, .2], r: [2.1, 1.9, 2], n: 200 }, { c: [4.1, 5, .4], r: [2, 1.6, 1.9], n: 180 },
      { c: [-4.4, 4.5, 1.2], r: [1.8, 1.5, 1.7], n: 150 }, { c: [.8, 6, -3.5], r: [2.1, 1.8, 1.5], n: 140 }, { c: [-.3, 6.1, 3.4], r: [2.1, 1.7, 1.5], n: 140 }, { c: [3, 7.4, -.9], r: [1.7, 1.3, 1.6], n: 110 }
    ],
    bole: { r: .13, roots: 7, spread: 3, flutes: [.09, 5, .16], rough: .07 }
  }),
  // A beech that has leant away from one wind all its life.
  tree_b: () => tree({
    seed: 23, R: .42, e: 1.6, tip: .011, step: .32, near: 2.2, kill: .58, keep: .75, wander: .4, gnarl: .18, top: 9, cell: .055, breaks: 5,
    pull: p => [.55, p[1] > 7.4 ? -.12 : .02, 0],
    guides: [
      { path: [[0, 0, 0], [-.14, .8, 0], [.03, 1.7, .08], [.5, 2.7, .05], [.95, 3.8, -.1], [1.85, 4.9, 0], [3, 5.8, .1], [4.2, 6.2, .1]], r: [.42, .04], bare: 2.6 },
      { path: [[.35, 2.35, 0], [.15, 3.5, .35], [.4, 4.7, .6], [1.1, 5.9, .7], [2.2, 6.9, .8], [3.5, 7.4, .8]], r: [.2, .04], bare: 1.2 },
      { path: [[.7, 3.2, 0], [.7, 4.4, -.5], [1.1, 5.8, -.9], [2, 7.2, -1], [3.2, 8, -.9]], r: [.17, .04], bare: 1 },
      { path: [[.25, 2.1, 0], [1.2, 2.7, .7], [2.3, 3.15, 1.2], [3.8, 3.5, 1.5]], r: [.15, .035], bare: .9 },
      { path: [[.5, 2.6, 0], [1.5, 3.3, -.8], [2.7, 3.8, -1.3], [4, 4.3, -1.4]], r: [.14, .035], bare: .9 },
      { path: [[.02, 1.75, .05], [-.45, 2.3, -.1], [-.7, 2.95, -.15]], r: [.13, .08], cut: true },
      { path: [[.35, 4.3, .55], [-.1, 5, .7], [-.25, 5.5, .7]], r: [.08, .05], cut: true }
    ],
    clouds: [
      { c: [4.6, 6.9, 0], r: [2.7, 1.3, 1.7], n: 290 }, { c: [2.6, 7.9, .1], r: [2, 1, 1.7], n: 170 }, { c: [4.6, 4, 1.6], r: [2, 1, 1.2], n: 130 }, { c: [4.7, 4.9, -1.5], r: [2, 1, 1.1], n: 130 }
    ],
    bole: { r: .11, roots: 6, spread: 3.2, flutes: [.1, 4, .22], rough: .06 }, twigs: { rise: .02, angle: [.3, .75] }
  }),
  // An elm the lightning opened: two leaders like a tuning fork, the sky between them.
  tree_c: () => tree({
    seed: 37, R: .5, e: 1.62, tip: .012, step: .38, near: 2.5, kill: .68, keep: .65, wander: .36, gnarl: .18, top: 13, cell: .065, breaks: 7,
    pull: (p, d) => { const h = Math.hypot(p[0], p[2]); return [0, h > 2.6 ? -.22 : .25, 0]; },
    guides: [
      { path: [[0, 0, 0], [.05, 1.4, 0], [-.08, 2.8, .05], [-.1, 4, 0], [-.75, 5.3, .05], [-1.45, 6.9, .2], [-1.8, 8.4, .1], [-2.7, 9.9, 0], [-2.8, 11.2, .1]], r: [.5, .05], bare: 4.8 },
      { path: [[-.05, 3.55, 0], [.55, 4.8, -.1], [1.3, 6.3, -.2], [1.5, 7.9, 0], [2.3, 9.4, -.1], [2.3, 10.8, -.2]], r: [.31, .05], bare: 2 },
      { path: [[-1, 5.9, .1], [-1.7, 7, 1], [-2.9, 7.9, 1.7], [-3.9, 8.5, 1.9]], r: [.13, .035], bare: .7 },
      { path: [[1.3, 6.5, -.2], [2.2, 7.6, .7], [3.4, 8.3, 1.1], [4.4, 8.5, 1.3]], r: [.12, .035], bare: .7 },
      { path: [[1.4, 7.2, -.1], [1.9, 8.4, -1.2], [2.6, 9.3, -2.1]], r: [.11, .035], bare: .6 },
      { path: [[-1.6, 7.4, .1], [-1.9, 8.6, -1.1], [-2.6, 9.4, -2]], r: [.11, .035], bare: .6 },
      { path: [[0, 2.9, .05], [.6, 3.4, .5], [.95, 3.9, .75]], r: [.13, .09], cut: true },
      { path: [[-.08, 3.4, 0], [-.8, 3.8, -.5], [-1.5, 4.5, -.7]], r: [.12, .07], cut: true }
    ],
    clouds: [
      { c: [-2.9, 11.3, .1], r: [1.9, 1.7, 1.8], n: 210 }, { c: [2.6, 11.1, -.2], r: [1.8, 1.6, 1.8], n: 200 }, { c: [-4.2, 8.7, 1.8], r: [1.4, 1.5, 1.5], n: 130 }, { c: [4.4, 8.5, 1.3], r: [1.3, 1.5, 1.5], n: 130 },
      { c: [2.9, 9.5, -2.3], r: [1.6, 1.5, 1.4], n: 120 }, { c: [-2.9, 9.6, -2.2], r: [1.6, 1.5, 1.4], n: 120 }, { c: [-1.2, 9.6, .3], r: [.8, 1.4, 1], n: 40 }
    ],
    bole: { r: .14, roots: 7, spread: 2.7, flutes: [.09, 6, .1], rough: .06 }, twigs: { rise: -.12, size: [.4, 1] }
  }),

  /* ---------- dead pines: poles with broken whorls ---------- */
  pine_dead_a: () => pine({ seed: 5, H: 19, R: .3, lean: [.5, .2], reach: 1.85, from: .2, gap: .72 }),
  pine_dead_b: () => pine({ seed: 14, H: 19, R: .29, lean: [-.35, .4], reach: 1.75, from: .25, gap: .66, snapped: .82 }),
  pine_dead_c: () => pine({ seed: 31, H: 13, R: .24, lean: [.3, -.45], reach: 1.6, from: .16, gap: .52, bareSide: 2.2, sag: .55 }),

  /* ---------- the orchard ---------- */
  orchard_a: () => apple({
    seed: 42, hole: [.12, .95, .3],
    guides: [
      { path: [[0, 0, 0], [.1, .5, .03], [-.06, 1, 0], [.05, 1.5, -.03]], r: [.34, .27], bare: 9 },
      { path: [[.02, 1.35, 0], [.6, 1.85, .2], [1.15, 1.95, .35], [1.6, 2.5, .3], [2, 2.75, .5]], r: [.2, .07], bare: .9 },
      { path: [[0, 1.4, 0], [-.5, 2, -.15], [-.75, 2.6, -.4], [-1.4, 2.95, -.35], [-1.9, 3.3, -.6]], r: [.19, .06], bare: .9 },
      { path: [[0, 1.4, 0], [.1, 2, -.6], [.35, 2.3, -1.2], [.2, 2.9, -1.7]], r: [.16, .06], bare: .7 },
      { path: [[0, 1.42, 0], [-.1, 1.95, .6], [-.5, 2.2, 1.15], [-.45, 2.75, 1.65]], r: [.16, .06], bare: .7 },
      { path: [[.02, 1.5, 0], [.15, 2.2, .05], [.05, 2.9, .1]], r: [.15, .1], cut: true }
    ],
    clouds: [{ c: [1.7, 3.3, .4], r: [1, .9, 1], n: 60 }, { c: [-1.7, 3.6, -.5], r: [1, .8, 1], n: 60 }, { c: [.3, 3.4, -1.7], r: [1, .8, .8], n: 45 }, { c: [-.4, 3.2, 1.7], r: [1, .8, .8], n: 45 }, { c: [0, 3.9, 0], r: [1.1, .5, 1], n: 25 }]
  }),
  orchard_b: () => apple({
    seed: 57, hole: [-.1, .7, .28],
    guides: [
      { path: [[0, 0, 0], [-.18, .45, .05], [-.12, .9, .1], [.2, 1.3, .02], [.3, 1.6, -.05]], r: [.33, .24], bare: 9 },
      { path: [[.25, 1.4, 0], [.9, 1.65, -.1], [1.5, 1.45, .1], [2.05, 1.75, .25], [2.3, 2.3, .2]], r: [.19, .06], bare: 1 },
      { path: [[.15, 1.2, 0], [-.45, 1.75, .3], [-1, 1.95, .7], [-1.3, 2.5, .85], [-1.9, 2.7, 1]], r: [.18, .06], bare: .9 },
      { path: [[.3, 1.5, 0], [.35, 2.1, -.5], [-.1, 2.6, -.9], [-.2, 3.1, -1.4]], r: [.16, .06], bare: .8 },
      { path: [[.28, 1.55, 0], [.65, 2.2, .3], [.8, 2.75, .8]], r: [.15, .1], cut: true }
    ],
    clouds: [{ c: [2, 2.7, .2], r: [.8, .9, 1], n: 55 }, { c: [-1.5, 3.1, .9], r: [1, .8, .9], n: 60 }, { c: [-.2, 3.5, -1.3], r: [1.1, .7, .9], n: 60 }, { c: [.8, 3.4, .8], r: [.8, .7, .8], n: 30 }]
  }),

  /* ---------- broken and burnt ---------- */
  snag: () => {
    // the wind took the top: a ragged rim that rises to one side, hollow inside, the bark gone along the tear
    const axis = y => [.02 + .03 * y, .02], turn = (x, y, z) => Math.atan2(x - axis(y)[0], z - axis(y)[1]);
    const rim = t => 4.15 + .75 * Math.max(0, Math.cos(t - 1.1)) ** 2 + noise(Math.sin(t) * 3.2, Math.cos(t) * 3.2, 1, 5) * .42, wound = (x, y, z) => { const t = turn(x, y, z), side = Math.cos(t - 1.1 + noise(1, y * .9, 2, 8) * .5); return smooth(.55, .8, side + smooth(2.2, 4.6, y) * .5 - .5 + noise(x * 9, y * 1.2, z * 9, 3) * .16); };
    const holes = [(x, y, z) => (rim(turn(x, y, z)) - y) * .55, S.limb([.09, 2.7, .02], [.17, 5.4, .02], .13, .24), S.ellipsoid([.075, .13, .3], [-.02, 2.35, .32]), S.ellipsoid([.055, .08, .25], [-.32, 3.05, .1])], rnd = rng(88);
    const bark = barkTint({ seed: 71, top: 6, bleach: 1.2, lichen: .9 }), pale = (x, y, z) => { const f = fbm(x * 8, y * 1.1, z * 8, 6, 3); return mul([1.95, 1.8, 1.6], .82 + f * .28); };
    return tree({
      seed: 71, R: .37, e: 1.7, step: .4, gnarl: .1, top: 6, cell: .036, count: [1050, 190], budget: [1700, 420, 90], share: [.97, .97, .97], clouds: [], girth: y => .37 - .022 * y,
      guides: [{ path: [[0, 0, 0], [.06, 1.4, .02], [.05, 2.8, 0], [.16, 4.2, .02], [.18, 5.4, .02]], r: [.36, .2], cut: true, bare: 9 }, { path: [[.05, 3.1, 0], [-.42, 3.45, .15], [-.66, 3.95, .22], [-1, 4.1, .2]], r: [.11, .06], cut: true }, { path: [[.05, 1.9, 0], [.45, 2.1, -.3], [.62, 2.45, -.42]], r: [.09, .06], cut: true }],
      bole: { r: .1, roots: 6, spread: 2.6, flutes: [.1, 5, .1], rough: .09, holes }, tint: { bleach: 1.2, lichen: .9 },
      boleTint: (x, y, z, nx, ny, nz) => { const c = axis(y), h = Math.hypot(x - c[0], z - c[1]), inward = nx * (x - c[0]) + nz * (z - c[1]) < -.02 && y > 2.5; return inward ? mul(HEART(x, y, z), 1.1) : mix(bark(x, y, z, nx, ny, nz), pale(x, y, z), y > 3.6 && ny > .5 ? 1 : wound(x, y, z)); },
      extra: (s, lod, { B, tint }) => {
        const m = blank(), n = [13, 6, 4][lod];        // the laths of wood that stood when it tore
        for (let k = 0; k < n; k++) {
          const t = k / n * TAU + rnd.range(-.15, .15), high = Math.max(0, Math.cos(t - 1.1)), y = rim(t), c = axis(y), q = rnd.range(.14, .185), tall = high ** 3 * rnd.range(.45, 1.05) + rnd.range(.12, .4), a = [c[0] + Math.sin(t) * q * (lod === 2 ? .4 : 1), y - (lod === 2 ? .9 : .7), c[1] + Math.cos(t) * q * (lod === 2 ? .4 : 1)], b = [c[0] + Math.sin(t) * q * 1.12, y + tall, c[1] + Math.cos(t) * q * 1.12];
          spike(m, a, b, [.085, .11, .13][lod] * rnd.range(.6, 1.35), 0, 0, mul([1.1, 1.05, 1], rnd.range(.75, 1.15)), lod ? null : [rnd.range(-.02, .02), 0, rnd.range(-.02, .02)], 1.25);
        }
        s.add(m, 'straw', { tint: HEART });
        if (!lod) for (const [t, y, l, w] of [[.2, 3.5, 1.2, .24], [2.3, 3.2, 1, .22], [3.9, 3.4, 1.3, .24], [5.2, 2.2, .8, .18], [2, 2, .7, .16]]) peel(s, B.field, { at: [...axis(y), 0].map((v, j) => j === 0 ? v : j === 1 ? y : .02), out: [Math.sin(t), 0, Math.cos(t)], long: l, wide: w, tint });
      }
    });
  },
  charred_a: () => charred({ seed: 81, H: 7.4, R: .34, lean: [.4, .1], arms: [[2.7, .9, 1.35, .085], [3.8, 3.7, 1.15, .08], [4.5, 5.4, 1, .065], [5.2, 2, .75, .05], [5.8, 4.4, .55, .045], [6.3, .4, .4, .035]] }),
  charred_b: () => charred({ seed: 93, H: 4.9, R: .32, lean: [-.3, .15], arms: [[2, 4.4, .95, .085], [2.9, 1.4, .75, .065], [3.6, 5.8, .5, .05], [4, 2.7, .35, .035]] }),

  /* ---------- low things ---------- */
  bush: () => bush(),
  branches: () => fallen(),
  reeds: () => reeds(),

  /* ---------- the hanging tree ---------- */
  gallows_tree: () => gallows()
};

// A pine pole: whorl above whorl, the low ones stubs, the rest hanging, the tips turned up; gaps where storms have been.
function pine({ seed, H, R, lean, reach, from, gap, snapped = 0, bareSide = null, sag: heavy = .8 }) {
  const rnd = rng(seed), top = snapped ? H * snapped : H, step = .8, calm = y => smooth(0, 4, y), bend = y => [lean[0] * (y / H) ** 1.6 + noise(y * .21, 1, 1, seed) * .3 * calm(y), lean[1] * (y / H) ** 1.6 + noise(y * .21, 7, 1, seed) * .3 * calm(y)], rad = y => R * (Math.max(0, 1 - y / H) ** .8 * .92 + .06);
  const path = []; for (let y = 0; y <= top + .01; y += top / Math.round(top / step)) { const b = bend(y); path.push([b[0], y, b[1]]); }
  const N = grow({ seed, guides: [{ path, r: [R, .02], bare: 99, cut: !!snapped }], clouds: [], step, gnarl: 0 }); weigh(N, { R, tip: .02, girth: rad }); N.forEach(n => { n.w = 0; });
  const B = bole(N, { seed, r: .05, upto: 2.6, roots: 5, spread: 2.5, flutes: [.05, 4, .1], rough: .06 }), L = B.limbs, twigs = [];
  if (!snapped) L[0].pts.forEach(q => { q.w = .25 * smooth(H * .8, H, q.p[1]); });
  // one dead bough: out from p, sagging, its tip turned up again; and the bare twigs that hang from it
  const bough = (up, p, out, l, r, sag, stub) => {
    const curl = rnd.range(-.35, .35), P = [0, .3, .66, 1].map((q, j) => ({ p: [p[0] + out[0] * l * q + out[2] * curl * l * q * q, p[1] + l * (.06 * Math.sin(q * 3) - sag * (1.3 * q - .62 * q ** 3)), p[2] + out[2] * l * q - out[0] * curl * l * q * q], r: r * (1 - q * (stub ? .25 : .74)), w: stub ? 0 : q * q * .35 }));
    const id = L.push({ pts: stub ? [P[0], P[1], P[3]] : P, ids: [], up, order: 1, end: stub ? 'break' : 'tip', long: l }) - 1; if (stub) return;
    for (let j = 0; j < 4 + l * 4; j++) {
      const q = rnd.range(.22, 1), s = q < .66 ? [P[1], P[2], Math.max(0, (q - .3) / .36)] : [P[2], P[3], (q - .66) / .34], a = mix(s[0].p, s[1].p, s[2]), hand = j % 2 ? 1 : -1, w = lerp(s[0].w, s[1].w, s[2]), tl = rnd.range(.25, .62) * (1.2 - q * .55), d = norm([out[0] * .75 + out[2] * hand * .8, rnd.range(-1, -.05), out[2] * .75 - out[0] * hand * .8]), e = add(a, d, tl), f = add(a, d, tl * .5);
      twigs.push({ a, b: e, bend: [0, -.03, 0], r: .008, w0: w, w1: w + .1, long: tl, on: id, forks: tl > .36 ? [[f, add(f, norm(add(d, [out[0], -.5, out[2]], .8)), tl * .45), .006, w]] : [], key: rnd() - (q > .9 ? .5 : 0) });
    }
  };
  let turn = rnd() * TAU;
  for (let y = H * from; y < top - .25; y += gap * rnd.range(.6, 1.5) * lerp(1.15, .7, y / H)) {
    const f = y / H, many = 3 + Math.floor(rnd() * 3), torn = rnd() < .14, b = bend(y); turn += 1.1;
    for (let k = 0; k < many; k++) {
      const t = turn + (k + rnd.range(-.35, .35)) / many * TAU, bare = bareSide !== null && Math.cos(t - bareSide) > .3, full = reach * (smooth(from - .06, .45, f) * .7 + .3) * smooth(1.07, .6, f) ** .75 * (rnd() < .22 ? rnd.range(.35, .6) : rnd.range(.72, 1.08)), stub = torn || bare || rnd() < lerp(.8, .08, smooth(from, .46, f)); if (rnd() < .12) continue;
      const l = stub ? Math.min(full, rnd.range(.12, .55)) : Math.max(.3, full), hand = y + rnd.range(-.12, .12); bough(0, [b[0], hand, b[1]], [Math.sin(t), 0, Math.cos(t)], l, clamp(.02 + full * .021, .02, .062) * (stub ? 1.15 : 1), heavy * rnd.range(.55, 1.15) * (1.1 - f * .55), stub);
    }
  }
  if (snapped) {                                        // the top came down, and hangs by what did not tear
    const b = bend(top), t = 2.1, o = [Math.sin(t), 0, Math.cos(t)], P = [[0, .02], [.3, -.05], [.62, -.85], [.85, -1.9], [.95, -2.75]].map(([q, y], j) => ({ p: [b[0] + o[0] * q, top + y, b[1] + o[2] * q], r: rad(top) * [.62, .85, .72, .46, .2][j], w: 0 })), id = L.push({ pts: P, ids: [], up: 0, order: 1, end: 'tip', long: 3 }) - 1;
    for (let k = 0; k < 9; k++) { const q = P[2 + k % 3], n = P[Math.min(4, 3 + k % 3)], a = rnd() * TAU; bough(id, mix(q.p, n.p, rnd()), [Math.sin(a), 0, Math.cos(a)], rnd.range(.3, .8), .02, rnd.range(-.2, .7), rnd() < .3); }
  }
  twigs.sort((a, b) => a.key - b.key);
  const tint = barkTint({ seed, top: H, bleach: .8, warm: .7, lichen: 1.1 });
  return [0, 1, 2].map(lod => dress(L, twigs, { lod, budget: [2900, 520, 112][lod], share: [.72, .93, 1][lod], seed, tint, extra: (s, k) => {
    if (k < 2) s.add(B.mesh(k ? 70 : 300, k ? .06 : .04, k ? .08 : .03), 'bark', { tint });
    if (!k) for (let j = 0; j < 6; j++) { const y = rnd.range(1.6, H * .5), b = bend(y), t = rnd() * TAU, r = rad(y), at = [b[0], y, b[1]]; peel(s, (x, yy, z) => Math.hypot(x - at[0], z - at[2]) - r, { at, out: [Math.sin(t), 0, Math.cos(t)], long: rnd.range(.4, 1), wide: r * .8, tint }); }
  } }));
}
// An apple tree nobody has pruned for years: a hollow bole, swollen knuckles where it used to be cut, and a brush of water shoots.
function apple({ seed, hole, guides, clouds }) {
  const rnd = rng(seed + 5), T = [];
  return tree({
    seed, R: .34, e: 1.75, tip: .011, step: .24, near: 1.6, kill: .5, wander: .5, keep: .4, gnarl: .16, top: 4.6, cell: .04, count: [640, 120], budget: [2600, 480, 110], guides, clouds, breaks: 3, from: [.03, .09], tint: { lichen: 1.5, top: 5 },
    bole: { r: .115, roots: 5, spread: 2.6, flutes: [.12, 4, .5], rough: .12, holes: [S.ellipsoid([.13, .34, .3], hole), S.ellipsoid([.17, .5, .16], [hole[0] * .4, hole[1] + .1, 0])] },
    twigs: { size: [.28, .75], rise: .9, angle: [.5, 1], every: .2, r: .009, forks: 2 },
    fit: ({ L }) => { for (const l of L) { const q = l.pts[l.pts.length - 1]; if (l.end === 'break' && q.r > .03 && q.r < .2) T.push(q); else if (rnd() < .5 && l.pts.length > 3) T.push({ ...l.pts[l.pts.length - 2], apple: true }); } },
    extra: (s, lod, { tint }) => {
      const m = blank(), fruit = blank();
      for (const q of T) {
        if (q.apple) { if (lod < 2 && (lod === 0 || rnd() < .4)) { const c = add(q.p, [rnd.range(-.05, .05), -rnd.range(.09, .16), rnd.range(-.05, .05)]), r = rnd.range(.032, .045) * (lod ? 1.4 : 1); if (!lod) spike(m, q.p, c, .005, q.w, q.w + .05, [.6, .55, .5]); gem(fruit, c, r, q.w + .05); } continue; }
        if (lod === 2) continue; const k = lod ? 3 : 9; if (!lod) gem(m, q.p, q.r * 1.45, q.w, [1.1, 1.08, 1]);
        for (let j = 0; j < k; j++) { const d = norm([rnd.range(-.55, .55), 1, rnd.range(-.55, .55)]), l = rnd.range(.5, 1.15); spike(m, q.p, add(q.p, d, l), lod ? .02 : .011, q.w, q.w + .25, [.85, .8, .74], lod ? null : mul(ball(rnd), .05)); }
      }
      s.add(m, 'bark', { tint }); s.add(fruit, 'earth', { tint: [1, .42, .3] });
    }
  });
}
// A small lump of eight faces: a shrivelled apple, a knuckle, a seed.
function gem(m, c, r, w, col = [1, 1, 1], tall = 1) {
  const v = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]].map((d, k) => vert(m, add(c, mul(d, r), 1).map((q, j) => j === 1 && k < 2 ? c[1] + d[1] * r * .92 * tall : q), d, d[0] * .1, d[1] * .1 + d[2] * .1, col, w));
  for (let k = 0; k < 4; k++) { const a = v[2 + k], b = v[2 + (k + 1) % 4]; m.i.push(v[0], b, a, v[1], a, b); }
  // (x to z is clockwise seen from above, so the pairs are turned)
}
// What the fire left: a black pole split into scales, a few arms burnt thin, embers still alive in the cracks at the foot.
function charred({ seed, H, R, lean, arms }) {
  const rnd = rng(seed), lerpAt = f => [lean[0] * f * f + noise(f * 4, 1, 2, seed) * .14 * f, H * f, lean[1] * f * f + noise(f * 4, 5, 2, seed) * .14 * f];
  // scales of char: dark plates with paler ash caught along their edges, and burnt-out hollows
  const black = (x, y, z, nx, ny, nz) => { const a = fbm(x * 3, y * 1.4, z * 3, seed, 3), t = Math.atan2(x, z), plate = Math.abs(noise(t * 3.4, y * 4.5, 3, seed + 4)), ash = smooth(.1, .5, a + ny * .5 - .06) * .7 + smooth(.1, 0, plate) * .28 * smooth(H, H * .3, y), k = .15 + a * .05; return [k + ash * .62, k * .97 + ash * .6, k + ash * .59]; };
  const path = [0, .15, .3, .45, .6, .75, .9, 1].map(lerpAt);
  const guides = [{ path, r: [R, .02], bare: 99, cut: true }, ...arms.map(([y, t, l, r]) => { const o = lerpAt(y / H), d = [Math.sin(t), 0, Math.cos(t)], s = [d[2], 0, -d[0]], up = rnd.range(.25, .9), w = rnd.range(-.3, .3) * l; return { path: [o, add(o, d, l * .3).map((v, j) => j === 1 ? v + l * .12 : v), add(add(o, d, l * .62), s, w).map((v, j) => j === 1 ? v + l * up * .55 : v), add(add(o, d, l * .85), s, w * .7).map((v, j) => j === 1 ? v + l * up * 1.1 : v)], r: [r, r * .4], bare: l * .4, cut: rnd() < .4 }; })];
  const top = lerpAt(1);
  return tree({
    seed, R, e: 1.7, tip: .012, step: .3, gnarl: .16, clouds: [], guides, top: H, cell: .04, count: [900, 190], budget: [1500, 400, 90], share: [.86, .93, 1], girth: y => R * (1 - .8 * (y / H) ** 1.35), twigs: { ends: 3, forks: 2, size: [.22, .55], every: .3, thin: .05, r: .012, rise: .3 },
    bole: { r: .055, roots: 5, spread: 2.4, flutes: [.12, 5, .12], rough: .13, holes: [S.ellipsoid([R * .32, H * .075, R * .7], [lerpAt(.3)[0] + .03, H * .3, R * .85]), S.limb([top[0], H * .93, top[2]], [top[0] + .03, H * 1.03, top[2]], .015, .06)] }, boleTint: black, tint: { dark: .26, lichen: 0, bleach: .7, foot: .1 }, heart: (...q) => mul(black(...q), .5),
    extra: (s, lod, { mesh }) => {
      const m = blank(), n = [12, 7, 3][lod], r2 = rng(seed + 9), steps = [6, 3, 2][lod], hit = mesh && onto(mesh);
      for (let k = 0; k < n; k++) {                     // a crack runs up the grain, jogs, and closes; dull red at its edges, hottest low down
        let t = k / n * TAU * 2.3 + r2.range(-.3, .3), y = r2.range(.04, .42) + (k % 4 === 0 ? .45 : 0), drift = r2.range(-.05, .05); const pts = [], wide = r2.range(.009, .017) * [1, 1.8, 3][lod], tall = r2.range(.28, .6);
        for (let j = 0; j <= steps; j++) { const o = [Math.sin(t), 0, Math.cos(t)], p = hit ? hit([0, y, 0], o) : [o[0] * R * 1.32, y, o[2] * R * 1.32]; if (p) pts.push({ p: add(p, o, .006), o }); y += tall / steps * r2.range(.6, 1.4); t += drift + r2.range(-.13, .13); }
        const rows = pts.length, wideAt = pts.map((q, j) => j === 0 || j === rows - 1 ? .06 : r2.range(.45, 1.5)), across = lod ? [-1, 1] : [-1, 0, 1], base = m.p.length / 3;
        pts.forEach((q, j) => { const side = [q.o[2], 0, -q.o[0]], fade = 1 - .55 * j / rows; for (const g of across) { const core = lod ? .6 : g === 0 ? 1 : 0; vert(m, add(add(q.p, side, g * wide * wideAt[j]), q.o, core * .003), q.o, g * wide, j * .1, [...mix([.8, .09, .02], [1.95, .5, .08], core), mix([.22], [.62], core)[0] * fade], 0); } });
        for (let j = 0; j < rows - 1; j++) for (let g = 0; g < across.length - 1; g++) { const v = base + j * across.length + g, u = v + across.length; m.i.push(v, v + 1, u, v + 1, u + 1, u); }
      }
      s.add(m, 'straw');
    }
  });
}
// Finds the skin of a mesh from outside: (centre, direction) -> the point, or null.
function onto(mesh) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.p, 3)); g.setIndex(mesh.i.slice());
  const bvh = new BVH.MeshBVH(g), ray = new THREE.Ray(); return (c, o) => { ray.origin.set(c[0] + o[0] * 2, c[1], c[2] + o[2] * 2); ray.direction.set(-o[0], 0, -o[2]); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < 2 ? [h.point.x, h.point.y, h.point.z] : null; };
}
// A bramble without a leaf: canes that arch out, bow to the ground and tangle, with side shoots and thorns.
function bush() {
  const make = lod => {
    const rnd = rng(17), m = blank(), s = new Shape(), n = [13, 10, 8][lod], fat = [1, 1.55, 2.6][lod], more = [0, .0015, .004][lod], order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
    for (const k of order) {
      const t = k * 2.39996 + rnd() * .6, bow = k % 5 < 3, out = bow ? rnd.range(.55, .8) : rnd.range(.2, .42), tall = bow ? rnd.range(.5, .95) : rnd.range(.95, 1.22), low = bow ? rnd.range(-.02, .4) : tall * .93, twist = rnd.range(-.9, .9), root = [rnd.range(-.12, .12), -.03, rnd.range(-.12, .12)];
      const at = f => { const rise = Math.sin(Math.min(1, f / .62) * Math.PI / 2) * tall, y = f < .62 ? rise : tall - (tall - low) * ((f - .62) / .38) ** 1.7, g = out * f ** 1.25; return [root[0] + Math.sin(t + twist * f * f) * g, Math.max(-.02, y), root[2] + Math.cos(t + twist * f * f) * g]; };
      const c = mix([.72, .58, .52], [1.1, 1.02, .95], rnd()), shoots = Array.from({ length: 6 }, () => [rnd(), rnd(), rnd(), rnd()]); if (k >= n) continue;
      const steps = [5, 3, 2][lod], on = f => { const g = Math.min(.9999, f) * steps, j = Math.floor(g); return mix(at(j / steps), at((j + 1) / steps), g - j); }, pts = Array.from({ length: steps + 1 }, (_, j) => { const f = j / steps; return { p: at(f), r: (.0115 * (1 - f * .82) + .0015) * fat + more, w: f * f * .3, c }; });
      skin(m, null, pts, { sides: () => 3, rnd });
      shoots.slice(0, [5, 2, 1][lod]).forEach((q, j) => {
        const big = j < 2, f = big ? .32 + j * .26 + q[0] * .1 : .12 + q[0] * .8, a = on(f), g = norm(sub(on(Math.min(1, f + .1)), a)), d = norm(add(add(g, around(g, q[1] * TAU), .9), [0, big ? .35 : 0, 0])), l = big ? .24 + q[3] * .3 : .06 + q[3] * .07, w = f * f * .3;
        spike(m, a, add(a, d, l), (big ? .0068 : .005) * fat + more, w, w + l * .35, c, big && !lod ? [q[2] * .04 - .02, .035, q[0] * .04 - .02] : null);
      });
    }
    s.add(m, 'bark', { tint: (x, y, z) => { const f = fbm(x * 3, y * 3, z * 3, 4, 2), k = lerp(.5, 1.12, smooth(0, .55, y)) * (1 + f * .3); return [k * 1.04, k * .9, k * .8]; } }); return s.shade({ rays: 32, reach: .8, dark: .3 });
  };
  return [0, 1, 2].map(make);
}
// Boughs the wind took down, lying as they fell.
function fallen() {
  const lay = [
    { seed: 3, at: [-.08, .07, -.12], turn: .35, R: .06, long: 1.95, path: [[-1, 0, 0], [-.52, .03, .13], [-.2, .06, -.04], [.22, .02, .09], [.62, .06, -.1]], side: [[-.2, .06, -.04], [.08, .05, -.34], [.4, .04, -.42]] },
    { seed: 8, at: [.12, .06, .32], turn: 2.75, R: .042, long: 1.5, path: [[-1, 0, 0], [-.6, .06, -.12], [-.1, .02, .08], [.3, .05, -.06], [.7, .02, .1]], side: [[-.1, .02, .08], [.12, .06, .36], [.42, .03, .4]] },
    { seed: 12, at: [.42, .04, -.4], turn: -.5, R: .026, long: .95, path: [[-1, 0, 0], [-.3, .04, .14], [.2, .02, -.05], [.7, .04, .08]], side: [[-.3, .04, .14], [.1, .03, .42]] }
  ];
  const make = lod => {
    const s = new Shape(), rnd = rng(4 + lod);
    for (const o of lay) {
      const c = Math.cos(o.turn), e = Math.sin(o.turn), place = p => [o.at[0] + p[0] * c + p[2] * e, Math.max(.012, o.at[1] + p[1]), o.at[2] - p[0] * e + p[2] * c], h = o.long / 2;
      const N = weigh(grow({ seed: o.seed, step: .16, near: .8, kill: .22, keep: .6, wander: .4, gnarl: .12, pull: () => [.12, 0, 0], guides: [{ path: o.path.map(q => [q[0] * h, q[1], q[2] * h]), r: [o.R, .012], bare: .3 }, { path: o.side.map(q => [q[0] * h, q[1], q[2] * h]), r: [o.R * .6, .009], bare: .12 }], clouds: [{ c: [h * .4, .08, .02], r: [h * .75, .1, h * .55], n: 60 }] }), { R: o.R, tip: .006, e: 1.7 }), L = limbs(N);
      for (const l of L) l.pts = l.pts.map(q => ({ ...q, p: place(q.p), w: 0 }));
      const T = sprays(L, { seed: o.seed, size: [.1, .28], thin: .02, rise: 0, r: .0065, forks: 1, ends: 2 }).map(t => ({ ...t, b: [t.b[0], clamp(t.b[1], .02, .32), t.b[2]], w0: 0, w1: 0, forks: [] })), m = blank();
      vert(m, [0, -9, 0], [0, 1, 0], 0, 0, [1, 1, 1], 0);
      const levels = [{ ...LEVELS[0], sides: r => r > .035 ? 5 : r > .02 ? 4 : 3, least: .004, tol: r => r * .4 + .01, points: r => r > .03 ? 6 : 3 }, { ...LEVELS[1], sides: r => r > .035 ? 4 : 3, least: .009, tol: r => r + .02 }, { ...LEVELS[2], sides: () => 3, least: .016, tol: r => r + .05, points: r => r > .03 ? 3 : 2 }];
      s.join(dress(L, T, { lod, budget: [205, 60, 18][lod], share: .7, seed: o.seed, levels, tint: barkTint({ seed: o.seed, foot: .05, lichen: 1.2, top: 1, bleach: 1.2 }), shade: { rays: 4, bias: .02 } }));
    }
    return s.shade({ rays: 40, reach: .5, dark: .35 });
  };
  return [0, 1, 2].map(make);
}
// Dead reeds: hundreds of these stand together, so every triangle is a blade or a stalk. Stalks carry a drooping plume,
// all bowed by one wind; blades are bent and broken. Farther off there are fewer and each is wider.
function reeds() {
  const wind = .9, make = lod => {
    const rnd = rng(29), m = blank(), s = new Shape(), stalks = [8, 5, 3][lod], blades = [13, 6, 4][lod], fat = [1, 2, 4.2][lod];
    for (let k = 0; k < 8; k++) {
      const t = k * 2.4 + rnd(), d = Math.sqrt(rnd()) * .36, tall = rnd.range(1.3, 1.82), lean = rnd.range(.04, .2), to = wind + rnd.range(-.7, .7), o = [Math.sin(to), 0, Math.cos(to)], a = [Math.sin(t) * d, -.03, Math.cos(t) * d], b = [a[0] + o[0] * lean, tall - .1, a[2] + o[2] * lean], c = mix([.9, .84, .72], [1.3, 1.2, 1], rnd()), plume = mix([.7, .58, .46], [1.05, .9, .74], rnd()); if (k >= stalks) continue;
      spike(m, a, b, .0065 * fat, 0, .7, c, null, 1.1); if (lod === 2) continue;
      const h = .26 + (k % 3) * .07, foot = mix(a, b, 1 - .12 / tall), along = norm(sub(b, a)), mid = add(add(foot, along, h * .4), o, .012), tip = add(add(foot, along, h * .92), o, h * .42);
      spindle(m, foot, mid, tip, .0145 * (lod ? 1.5 : 1), .68, plume);
    }
    for (let k = 0; k < 13; k++) {
      const t = k * 2.4 + 1 + rnd(), d = Math.sqrt(rnd()) * .4, tall = rnd.range(.55, 1.45), out = rnd.range(.14, .42), snapped = rnd() < .45, to = mix([t, 0, 0], [wind, 0, 0], .3)[0], o = [Math.sin(to), 0, Math.cos(to)], a = [Math.sin(t) * d, -.03, Math.cos(t) * d], e = add(add(a, o, out * .35), [0, tall, 0]), b = snapped ? add(add(e, o, out * .8), [0, -tall * rnd.range(.25, .6), 0]) : add(add(e, o, out * .9), [0, tall * rnd.range(.02, .28), 0]), c = mix([.75, .7, .56], [1.3, 1.2, .98], rnd()), w = .0105 * fat, turn = to + Math.PI / 2 + rnd.range(-.9, .9), side = [Math.sin(turn), 0, Math.cos(turn)]; if (k >= blades) continue;
      const n = norm(cross(sub(e, a), side)), knee = lod < 2;
      for (const f of [0, 1]) {                         // both faces
        const nn = norm(add(mul(n, f ? -1 : 1), [0, .45, 0])), v = [vert(m, add(a, side, -w), nn, 0, 0, mul(c, .55), 0), vert(m, add(a, side, w), nn, w * 2, 0, mul(c, .55), 0), vert(m, add(e, side, w * .85), nn, w * 2, tall, c, .45), vert(m, add(e, side, -w * .85), nn, 0, tall, c, .45), vert(m, b, nn, w, tall + .4, mul(c, 1.1), .75)];
        for (const [x, y, z] of knee ? [[0, 2, 1], [0, 3, 2], [3, 4, 2]] : [[0, 4, 1]]) f ? m.i.push(v[x], v[z], v[y]) : m.i.push(v[x], v[y], v[z]);
      }
    }
    s.add(m, 'straw', { tint: (x, y, z) => { const k = lerp(.42, 1.1, smooth(0, .9, y)); return [k * .92, k * .93, k * .92]; } }); return s.shade({ rays: 24, reach: .5, dark: .45 });
  };
  return [0, 1, 2].map(make);
}
// The hanging tree. It was old when the first war came by.
function gallows() {
  // the hollow: a room in the trunk, a torn mouth toward +z one can look into, and a knot-hole high up where light leaks out
  const LAMP = [0, 1.1, .1], cave = S.blend(.4, S.ellipsoid([.98, 1.5, .95], [0, 1.45, 0]), S.limb([.05, 2.6, 0], [.35, 4.5, .1], .55, .28)), mouth = S.blend(.15, S.limb([.16, .75, .9], [.12, .8, 2.8], .5, .62), S.limb([.1, .8, 1.5], [-.1, 2.1, 1.6], .6, .52), S.limb([-.1, 2.1, 1.5], [-.32, 3.7, 1.5], .5, .16), S.limb([-.1, 2, 1.5], [-.1, 2.1, 2.6], .4, .5)), knot = S.limb([.35, 4.25, .2], [1.5, 4.75, 1.6], .26, .4);
  const inside = (x, y, z) => cave(x, y, z) < .22 && z < 1.25 && y > .02, bark = barkTint({ seed: 61, top: 24, foot: 2.4, lichen: 1.15 }), warm = (x, y, z) => smooth(3.4, .3, dist([x, y, z], LAMP));
  let points = [];
  return tree({
    seed: 61, R: 1.55, e: 1.62, tip: .026, step: .7, near: 4.6, kill: 1.25, keep: .5, wander: .5, gnarl: .7, most: 3000, top: 26, cell: .15, levels: scaled(2.3).map((V, k) => k === 1 ? { ...V, tol: r => r * .3 + .1, points: r => r > .34 ? 8 : r > .22 ? 5 : r > .07 ? 3 : 2 } : V), budget: [11900, 2980, 595], count: [3000, 480], share: [.66, .84, .92], breaks: 14, from: [.07, .3],
    pull: (p, d) => [0, p[1] > 19 ? -.06 : .1, 0],
    guides: [
      { path: [[0, 0, 0], [.12, 2.4, -.1], [-.2, 4.8, 0], [.4, 7.2, .1], [-.1, 9.8, -.4], [1.3, 12.4, -.1], [.7, 15.4, .6], [2.1, 18.2, .1], [1.6, 21, .5]], r: [1.55, .13], bare: 8 },
      { path: [[.1, 4.9, 0], [1.9, 6.5, .4], [3.6, 7.7, 1], [5.4, 7.1, .5], [7.2, 7.3, 1.3], [8.6, 8.6, .9], [10.4, 8.1, 1.4]], r: [.8, .13], bare: 3 },
      { path: [[-.1, 5, 0], [-1.8, 7, .1], [-3.7, 7.7, 1], [-5.6, 6.95, 1.5], [-7.4, 7.5, 1], [-8.7, 8.9, 1.6], [-10.5, 8.6, 2]], r: [.76, .12], bare: 3 },
      { path: [[.1, 5.8, 0], [.7, 7.5, 1.9], [0, 8.3, 3.8], [1, 7.6, 5.7], [.4, 8.6, 7.7], [1.1, 9.5, 9.6]], r: [.58, .11], bare: 2.6 },
      { path: [[0, 6, 0], [-.8, 7.9, -1.9], [.3, 8.6, -3.9], [-.6, 8, -6], [.4, 9.2, -8], [-.2, 9.8, -9.4]], r: [.56, .11], bare: 2.6 },
      { path: [[.2, 7.2, 0], [1.9, 9.3, -1.4], [3.5, 10.7, -2.7], [5.6, 11.9, -3.9], [7.5, 12.4, -5.3]], r: [.46, .1], bare: 1.8 },
      { path: [[0, 7, 0], [-1.5, 9.2, -1], [-2.7, 11.6, -2.1], [-4, 13.8, -1.9], [-5.1, 16.3, -2.8], [-5.8, 18.6, -2.3]], r: [.58, .1], bare: 2 },
      { path: [[.1, 9, -.2], [-1, 11.3, 1.1], [-1.9, 13.4, 2.4], [-2.6, 15.6, 2.9], [-3.4, 17.4, 4]], r: [.38, .09], bare: 1.6 },
      { path: [[.5, 10.6, -.2], [2.4, 12.6, 1.2], [4, 14.6, 1.7], [5.2, 16.6, 2.8]], r: [.36, .09], bare: 1.6 },
      { path: [[.2, 4.2, 0], [1.6, 5.1, -1.5], [2.3, 6.1, -2.4], [3.2, 6.6, -2.9]], r: [.4, .24], cut: true },
      { path: [[1, 14.2, .2], [.1, 16.4, -.9], [.2, 18.2, -1.4]], r: [.3, .2], cut: true },
      { path: [[-3.6, 7.5, .9], [-4.3, 9, 1.9], [-5.4, 10.6, 2.1], [-5.7, 12.2, 2.9]], r: [.24, .08], bare: 1.4 },
      { path: [[3.6, 7.5, .9], [4.2, 9.2, .2], [5.4, 10.4, .5], [5.8, 11.8, 1.2]], r: [.24, .08], bare: 1.4 }
    ],
    clouds: [
      { c: [1.8, 22.6, .5], r: [4.2, 3.2, 4.1], n: 330 }, { c: [-5.8, 19, -2.4], r: [3.8, 3.5, 3.6], n: 290 }, { c: [5.8, 17.3, 2.9], r: [3.7, 3.4, 3.5], n: 270 }, { c: [-3.8, 18.2, 4.6], r: [3.2, 3, 3.2], n: 200 }, { c: [7.8, 13, -5.4], r: [3.4, 3, 3.2], n: 230 },
      { c: [9.6, 10, 1.4], r: [2.4, 2.4, 3.4], n: 180 }, { c: [-9.6, 10.6, 1.9], r: [2.3, 2.4, 3.4], n: 180 }, { c: [1, 11, 9.2], r: [3.6, 2.4, 2.6], n: 180 }, { c: [.1, 11.6, -8.8], r: [3.6, 2.6, 2.8], n: 180 }, { c: [-6, 13.6, 3], r: [2, 1.9, 2], n: 90 }, { c: [6, 13, 1.4], r: [2, 1.7, 2], n: 90 }
    ],
    twigs: { size: [.8, 2], thin: .1, every: .8, r: .022 },
    bole: { r: .3, roots: 9, spread: 2.45, flutes: [.085, 7, .07], rough: .09, holes: [cave, mouth, knot] },
    boleTint: (x, y, z, nx, ny, nz) => inside(x, y, z) ? mul([1.7, .84, .36], .45 + .55 * warm(x, y, z)) : mul(bark(x, y, z, nx, ny, nz), mouth(x, y, z) < .16 ? 1.35 : 1), glow: (x, y, z) => inside(x, y, z) ? .34 * warm(x, y, z) ** 1.4 : 0,
    fit: ({ L }) => { points = ropes(L); if (process.env.TELL) console.log('rope points', points.map(q => '[' + q.p.map(v => v.toFixed(2)).join(', ') + ']').join(' '), 'lamp', LAMP); },
    extra: (s, lod) => {                                // turns of rope where the dead are tied, and a few ends that were cut
      const m = blank(), rnd = rng(6), free = rng(12);
      if (lod < 2) points.forEach(q => { const n = 6, w = lod ? .05 : .042; for (let turn = 0; turn < (lod ? 1 : 2); turn++) { const c = add(q.at, q.d, (turn - .5) * .11 + rnd.range(-.02, .02)), tilt = rnd.range(-.12, .12), pts = []; for (let j = 0; j <= n; j++) { const t = j / n * TAU, o = around(q.d, t); pts.push({ p: add(add(c, o, q.r * 1.09 + w * .5), q.d, tilt * Math.sin(t)), r: w, w: 0 }); } skin(m, null, pts, { sides: () => 3, rnd, end: 'open' }); } });
      points.spare.forEach((q, k) => { const l = [2.3, .9, 3.1, 1.5, 1.9][k % 5], a = add(q.p, [0, q.r * .4, 0]), pts = [0, .4, .8, 1].map(f => ({ p: add(a, [Math.sin(k * 2 + f * 2) * .05, -l * f - q.r * .4, Math.cos(k + f * 2) * .05]), r: [.035, .06, .12][lod], w: 0 })); if (lod === 2 && l < 2) return; skin(m, null, lod ? [pts[0], pts[3]] : pts, { sides: () => 3, rnd, end: lod === 2 ? 'tip' : 'open' }); if (!lod) for (let j = 0; j < 5; j++) spike(m, pts[3].p, add(pts[3].p, [free.range(-.09, .09), -free.range(.12, .3), free.range(-.09, .09)]), .016, 0, 0, [1, 1, 1]); });
      s.add(m, 'straw', { tint: [.7, .64, .55] });
    }
  });
}
// Where a rope can hang: the undersides of level limbs, clear of the trunk and of each other, with nothing in the way below.
function ropes(L, { thin = .13, thick = .52, away = 3.1, low = 6.25, high = 10.5, gap = 1.5, body = 3, most = 12 } = {}) {
  const all = [], out = [];
  L.forEach((l, j) => { for (let k = 1; k < l.pts.length - 1; k++) for (const f of [0, .5]) { const a = l.pts[k], b = l.pts[k + 1], d = norm(sub(b.p, a.p)), c = mix(a.p, b.p, f), r = lerp(a.r, b.r, f), h = Math.hypot(c[0], c[2]); if (r < thin || r > thick || h < away || Math.abs(d[1]) > .5 || c[1] - r < low || c[1] > high) continue; all.push({ at: c, p: [c[0], c[1] - r * .96, c[2]], d, r, j, h }); } });
  const clear = q => !L.some(l => l.pts.some(v => v.r > .05 && Math.hypot(v.p[0] - q.p[0], v.p[2] - q.p[2]) < .55 + v.r && v.p[1] < q.p[1] - q.r - .1 && v.p[1] > q.p[1] - body)), ok = all.filter(clear);
  const rnd = rng(99); ok.sort((a, b) => a.p[1] - b.p[1] + (rnd() - .5) * 1.6);
  for (const q of ok) if (out.every(o => Math.hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]) > gap)) out.push(q);
  const spare = out.splice(most, 5); out.spare = spare; return out;
}

await build(parts);
