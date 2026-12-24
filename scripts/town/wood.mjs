// The Folded Town: how its trees grow. The tools of the plain's dead trees (scripts/plain/build/trees.mjs, where each is
// told of at length), kept here so that several builders can use them, and what the town's trees have besides: leaves.
//
//   grow() weigh() limbs()   a skeleton: guides drawn by hand, twigs that crowd toward the light, Leonardo's rule for how thick
//   bole() dress() sprays()  trunk and forks as one sculpture, limbs as tubes, fine twigs as spikes, for three levels of detail
//   tree(o)                  all of it: [lod0, lod1, lod2]
//   clump()                  one tuft of leaves: a bent, ragged face or two on the `hedge` surface. Crowns are many of them
//   leaf()                   one single leaf, for those still hanging and those on the ground
import { Shape, S, carve, sheet, normals, rng, noise, fbm, clamp, lerp, smooth } from '../plain/kit.mjs';
import { THREE, BVH } from '../plain/tools.mjs';

export const TAU = Math.PI * 2;
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const mix = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k);
export const ball = rnd => { for (;;) { const v = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; if (len(v) <= 1) return v; } };
// Any direction square to d, turned by angle t about it.
export const around = (d, t) => { const s = norm(cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), u = cross(d, s); return add(mul(s, Math.cos(t)), u, Math.sin(t)); };

/* ---------------------------------------------------------------- growth */
// A smooth line through hand-drawn points, a point every `step` metres.
export function line(points, step) {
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
export function grow({ seed, guides, clouds, step = .33, near = 2.3, kill = .75, keep = .55, pull = () => [0, .08, 0], wander = .3, gnarl = .1, rounds = 70, most = 1500 }) {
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
export function weigh(N, { R, tip = .012, e = 2.1, breaks = 0, seed = 1, sway = 1, from = [.035, .16], girth }) {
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
export function limbs(N) {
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
export const blank = () => ({ p: [], n: [], uv: [], i: [], c: [], w: [] });
export const vert = (m, p, n, u, v, c, w) => { m.p.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); m.uv.push(u, v); m.c.push(c[0], c[1], c[2], c[3] || 0); m.w.push(w); return m.p.length / 3 - 1; };
// A tube with n sides looks thinner than the round thing it stands for: by this much.
export const round = n => Math.PI / (n * Math.sin(Math.PI / n));
// pts: [{ p, r, w, c }]. sides(r) -> how many; end 'tip' runs out to a point, 'break' ends in splinters (their inside goes to `wood`), 'open' is left open (hidden).
export function skin(m, wood, pts, { sides, end = 'tip', rnd }) {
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
export function spike(m, a, b, r, w0, w1, c, bend = null, tint1 = 1) {
  const d = norm(sub(b, a)), L = dist(a, b), R = r * round(3), t = (a[0] * 7.3 + a[1] * 3.1 + a[2] * 5.7) % TAU, o = [0, 1, 2].map(k => around(d, t + k * TAU / 3)), u0 = a[0] * 1.7, v0 = a[2] * 2.3 + a[1];
  let base = o.map((q, k) => vert(m, add(a, q, R), q, u0 + k * r * 2, v0, c, w0));
  if (bend) { const e = add(mul(add(a, b), .5), bend), next = o.map((q, k) => vert(m, add(e, q, R * .62), q, u0 + k * r * 2, v0 + L / 2, c, (w0 + w1) / 2)); for (let k = 0; k < 3; k++) { const l = (k + 1) % 3; m.i.push(base[k], base[l], next[k], base[l], next[l], next[k]); } base = next; }
  const tip = vert(m, b, d, u0 + r * 2, v0 + L, c.map(v => v * tint1), w1); for (let k = 0; k < 3; k++) m.i.push(base[k], base[(k + 1) % 3], tip);
}
// A spindle (a seed head): from a through a ring at b to c.
export function spindle(m, a, b, c, r, w, col) {
  const d = norm(sub(c, a)), o = [0, 1, 2].map(k => around(d, k * TAU / 3 + a[0] * 9)), A = vert(m, a, mul(d, -1), 0, 0, mul(col, .8), w), C = vert(m, c, d, 0, dist(a, c), mul(col, 1.1), Math.min(1, w + .15)), R = o.map((q, k) => vert(m, add(b, q, r * round(3)), q, k * r * 2, dist(a, b), col, w));
  for (let k = 0; k < 3; k++) { const l = (k + 1) % 3; m.i.push(A, R[l], R[k], R[k], R[l], C); }
}
// Fewer points along a limb, never straying more than its own thickness allows.
export function ease(pts, tol, most = 99) {
  for (let k = 1; ; k *= 1.35) { const q = easeOnce(pts, r => tol(r) * k); if (q.length <= most || k > 1e3) return q; }
}
export function easeOnce(pts, tol) {
  const keep = new Set([0, pts.length - 1]), cut = (a, b) => {
    let worst = 0, at = -1; const A = pts[a].p, D = sub(pts[b].p, A), l = dot(D, D) || 1;
    for (let k = a + 1; k < b; k++) { const t = clamp(dot(sub(pts[k].p, A), D) / l), off = dist(pts[k].p, add(A, D, t)) / tol(pts[k].r) + Math.abs(pts[k].r - lerp(pts[a].r, pts[b].r, t)) / (pts[k].r * .5 + .01) * .8; if (off > worst) { worst = off; at = k; } }
    if (worst > 1) { keep.add(at); cut(a, at); cut(at, b); }
  };
  cut(0, pts.length - 1); return [...keep].sort((a, b) => a - b).map(k => pts[k]);
}

// The point of a line closest to p; and a limb moved so that it starts on its (simplified) parent, easing back to its own place.
export function nearest(pts, p) {
  let best = 1e9, at = p; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1].p, d = sub(pts[k].p, a), q = add(a, d, clamp(dot(sub(p, a), d) / (dot(d, d) || 1))), l = dist(p, q); if (l < best) { best = l; at = q; } }
  return at;
}
export function settle(pts, on) { const off = sub(nearest(on, pts[0].p), pts[0].p); if (len(off) < .004) return pts; let run = 0; return pts.map((q, k) => { if (k) run += dist(q.p, pts[k - 1].p); return { ...q, p: add(q.p, off, smooth(1.2, 0, run)) }; }); }

/* ---------------------------------------------------------------- colour */
// Lichen on the north, wet dark at the foot, bleached where the bark has gone, mottled everywhere.
export const barkTint = ({ lichen = 1, foot = 1.6, bleach = 1, warm = 0, dark = 1, seed = 1, top = 10 } = {}) => (x, y, z, nx, ny, nz) => {
  const m = fbm(x * 1.3, y * .55, z * 1.3, seed, 3), f = fbm(x * 4.1, y * 1.7, z * 4.1, seed + 9, 2);
  let c = [.98 + warm * .12, .93 + warm * .02, .9 - warm * .06];
  const pale = bleach * smooth(.02, .5, m + ny * .12 + y / top * .3 - .2); c = mix(c, [1.55, 1.5, 1.45], pale * .7);
  const li = lichen * smooth(.15, .75, -nz * .62 + ny * .28 + f * .7) * smooth(top * .95, top * .3, y); c = mix(c, [1, 1.23, .95], li * .8);
  const wet = smooth(foot, 0, y + m * foot * .45); c = mix(c, [.36, .34, .3], wet * .88);
  const k = dark * .9 * (1 + f * .3) * lerp(1, .74, smooth(.1, -.7, ny)); return c.map(v => clamp(v * k, .05, 1.95));
};
export const HEART = (x, y, z) => { const f = fbm(x * 5, y * 2, z * 5, 5, 2); return [.7 + f * .16, .655 + f * .16, .585 + f * .14]; };

/* ---------------------------------------------------------------- dressing a skeleton */
// Three levels of detail of the same wood. sides: how many round a limb of radius r; tol: how far a line may stray (in radii,
// plus metres); least: nothing thinner than this (it would only flicker); fat: what the lost twigs weighed.
export const LEVELS = [
  { sides: r => r > .3 ? 9 : r > .15 ? 7 : r > .07 ? 5 : r > .04 ? 4 : 3, tol: r => r * .4 + .022, k: 1, least: .008, fat: 1, more: 0, twig: 1, points: r => r > .2 ? 13 : r > .1 ? 8 : r > .055 ? 6 : r > .034 ? 4 : 3 },
  { sides: r => r > .24 ? 5 : r > .1 ? 4 : 3, tol: r => r * .8 + .06, k: 1, least: .024, fat: 1.08, more: .01, twig: 2.3, points: r => r > .2 ? 5 : r > .11 ? 4 : r > .03 ? 3 : 2 },
  { sides: r => r > .16 ? 4 : 3, tol: r => r > .3 ? r * .4 + .1 : r * .8 + .2, k: 1, least: .05, fat: 1.15, more: .028, twig: 4, points: r => r > .3 ? 4 : r > .13 ? 3 : 2 }
];
// Fewer sides and corners for the limbs, so that there is more to spend on twigs: for trees that live by their fine wood.
export const FINE = [{ ...LEVELS[0], sides: r => r > .2 ? 7 : r > .09 ? 5 : r > .045 ? 4 : 3, tol: r => r * .6 + .035, points: r => r > .15 ? 8 : r > .06 ? 5 : r > .022 ? 3 : 2 }, LEVELS[1], LEVELS[2]];
// The same for wood k times as big (or as far off).
export const scaled = k => LEVELS.map(V => ({ k, more: V.more * k, sides: r => V.sides(r / k), tol: r => V.tol(r / k) * k, least: V.least * k, fat: V.fat, twig: V.twig, points: r => V.points(r / k) }));
// Fine wood to hang on thin limbs. Each: { a, b, bend, r, w0, w1, forks: [[a, b, r] ...] }, in an order that thins out evenly.
export function sprays(L, { seed, every = .3, size = [.35, .9], thin = .05, angle = [.6, 1], rise = .25, r = .0105, forks = 2, ends = 3 }) {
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
export function dress(L, twigs, { lod, budget, share = .68, seed = 1, tint, layer = 'bark', shade = {}, extra, heart = HEART, levels = LEVELS, knees = .5 }) {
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
    spike(m, a0, b0, r, t.w0, t.w1, c, lod || t.long < knees ? null : t.bend, .85); if (!lod) for (const [a, b, q, w] of t.forks) spike(m, t.long < knees ? add(a, t.bend, -(1 - Math.abs(dist(a, t.a) / t.long - .5) * 2)) : a, b, q, w, t.w1, c, null, .85);
  }
  s.add(m, layer, { tint }); if (wood.i.length) s.add(wood, 'straw', { tint: heart });
  if (process.env.TELL) console.log('  level', lod, 'limbs', drawn.size, 'of', L.length, 'twigs', hung, 'of', twigs.length, 'bole', spent, 'wood', tri());
  return s.shade({ rays: 40, reach: 1.6, dark: .32, bias: .05 * V.k, ...shade });   // (the bias keeps the seam where a tube leaves the bole from going black)
}

/* ---------------------------------------------------------------- the bole: trunk, roots and forks in one piece */
// Everything of the skeleton thicker than `r` becomes a field; dress() starts its tubes just inside it.
// roots: how many; spread: their reach in trunk radii; flutes: [how deep, how many, twist a metre]; holes: fields to cut away.
export function bole(N, { r = .12, seed = 1, roots = 6, spread = 3, flutes = [.07, 5, .5], rough = .05, holes = [], blend = .5, sink = .08, upto = 99 }) {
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
export function whole(m) {
  const id = new Map(), root = [], at = v => { const k = [0, 1, 2].map(j => Math.round(m.p[v * 3 + j] * 1e3)).join(); let j = id.get(k); if (j === undefined) { j = root.length; id.set(k, j); root.push(j); } while (root[j] !== j) j = root[j]; return j; }, size = new Map();
  for (let t = 0; t < m.i.length; t += 3) { const a = at(m.i[t]); root[at(m.i[t + 1])] = a; root[at(m.i[t + 2])] = a; }
  for (let t = 0; t < m.i.length; t += 3) { const a = at(m.i[t]); size.set(a, (size.get(a) || 0) + 1); }
  const big = [...size].sort((a, b) => b[1] - a[1])[0][0], i = []; for (let t = 0; t < m.i.length; t += 3) if (at(m.i[t]) === big) i.push(m.i[t], m.i[t + 1], m.i[t + 2]);
  return { ...m, i };
}
// Bark coming away: strips that hold on at the top and curl out at the foot. field: whose skin they hang on.
export function peel(s, field, { at, out, long, wide, tint, curl = .5 }) {
  let p = add(at, out, 1.2); for (let k = 0; k < 110 && field(...p) > .004; k++) p = add(p, out, -.01);
  const side = norm(cross([0, 1, 0], out)), m = normals(sheet((u, v) => { const o = .014 + v * v * long * curl * .5 + Math.abs(u - .5) * wide * .35 * (1 - v), q = add(add(p, side, (u - .5) * wide * (1 - v * .45) + v * v * .05), out, o); return [q[0], q[1] - long * v * (1 - .12 * v), q[2]]; }, 1, 3, { width: wide, height: long }), 60);
  s.add(m, 'bark', { tint: (...q) => mul(tint(...q), .88) });
}
/* ---------------------------------------------------------------- a whole tree */
export function tree(o) {
  const N = weigh(grow(o), o), B1 = bole(N, { seed: o.seed, ...o.bole, r: Math.max(o.bole.r || .12, N[0].r * .45) }), B = bole(N, { seed: o.seed, ...o.bole }), L = B.limbs, tint = barkTint({ seed: o.seed, top: o.top || 10, ...o.tint });
  const T = sprays(L, { seed: o.seed, ...o.twigs });
  const budget = o.budget || [3480, 540, 118], count = o.count || [540, 90];
  if (o.fit) o.fit({ N, L, T, B });
  // (the second level's bole stops lower: thinned that hard, its thinner forks would vanish)
  return [0, 1, 2].map(lod => dress(lod === 1 ? B1.limbs : L, T, {
    lod, budget: budget[lod], share: o.share?.[lod] ?? [.64, .84, .9][lod], seed: o.seed, tint, shade: o.shade, levels: o.levels || LEVELS, knees: o.knees, heart: o.heart || HEART,
    extra: (s, k) => { const mesh = k < 2 ? (k ? B1 : B).mesh(count[k], k ? o.cell * 1.5 : o.cell, k ? .08 : .03) : null; if (mesh) s.add(mesh, 'bark', { tint: o.boleTint || tint, glow: o.glow || 0 }); if (o.extra) o.extra(s, k, { B, N, L, tint, mesh }); }
  }));
}
// A small lump of eight faces: a seed ball, a knuckle.
export function gem(m, c, r, w, col = [1, 1, 1], tall = 1) {
  const v = [[0, 1, 0], [0, -1, 0], [1, 0, 0], [0, 0, 1], [-1, 0, 0], [0, 0, -1]].map((d, k) => vert(m, add(c, mul(d, r), 1).map((q, j) => j === 1 && k < 2 ? c[1] + d[1] * r * .92 * tall : q), d, d[0] * .1, d[1] * .1 + d[2] * .1, col, w));
  for (let k = 0; k < 4; k++) { const a = v[2 + k], b = v[2 + (k + 1) % 4]; m.i.push(v[0], b, a, v[1], a, b); }
  // (x to z is clockwise seen from above, so the pairs are turned)
}
// Finds the skin of a mesh from outside: (centre, direction) -> the point, or null.
export function onto(mesh) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.p, 3)); g.setIndex(mesh.i.slice());
  const bvh = new BVH.MeshBVH(g), ray = new THREE.Ray(); return (c, o) => { ray.origin.set(c[0] + o[0] * 2, c[1], c[2] + o[2] * 2); ray.direction.set(-o[0], 0, -o[2]); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < 2 ? [h.point.x, h.point.y, h.point.z] : null; };
}

/* ---------------------------------------------------------------- leaves */
// A normal between a face's own and the way out of the crown, so that a crown takes light as one soft body and yet every
// tuft in it catches its own; never one that looks away from its face (soft: how much of the crown's).
const between = (f, out, soft) => { let n = norm(add(mul(f, 1 - soft), out, soft)); const d = dot(n, f); return d < .08 ? norm(add(n, f, .1 - d)) : n; };
// A tuft of leaves: a ragged kite folded along its spine, its foot in the crown, its tip out of it.
//   p: where it sits, out: the way out of the crown there, size: metres from foot to tip, c: its colour (dark at the foot)
//   o: { wide (of its size), tilt (how far it may turn from lying along the crown), both (seen from behind too), soft, w (sway), lift, droop }
export function clump(m, p, out, size, c, rnd, { wide = .8, tilt = .55, both = false, soft = .6, w = 0, lift = .35, droop = 0, up = null, foot = .5 } = {}) {
  const turn = rnd() * TAU, along0 = up ? norm(add(up, ball(rnd), .5)) : around(out, turn), flat = norm(sub(along0, mul(out, dot(along0, out)))), along = norm(add(add(flat, out, lift + (rnd() - .35) * tilt), [0, -droop, 0])), side = norm(cross(out, along));
  const lean = (rnd() - .5) * tilt, sd = norm(add(side, out, lean)), h = size * (.75 + rnd() * .5), hw = h * wide * .5, fold = h * (.1 + rnd() * .16), off = [rnd() * 3, rnd() * 3];
  const a = add(p, along, -h * .4), b = add(a, along, h), l = add(add(add(a, along, h * (.35 + rnd() * .3)), sd, -hw * (.7 + rnd() * .6)), out, -fold), r = add(add(add(a, along, h * (.35 + rnd() * .3)), sd, hw * (.7 + rnd() * .6)), out, -fold);
  const dark = mul(c, foot), lit = mul(c, 1.12), put = (A, B, C, ua, ub, uc, ca, cb, cc, wa, wb, wc) => {
    const f = norm(cross(sub(B, A), sub(C, A)));
    for (const s of both ? [1, -1] : [1]) { const g = mul(f, s), n = between(g, out, soft), v = [vert(m, A, n, off[0] + ua[0], off[1] + ua[1], ca, wa), vert(m, B, n, off[0] + ub[0], off[1] + ub[1], cb, wb), vert(m, C, n, off[0] + uc[0], off[1] + uc[1], cc, wc)]; s > 0 ? m.i.push(v[0], v[1], v[2]) : m.i.push(v[0], v[2], v[1]); }
  };
  const facing = dot(cross(sub(r, a), sub(b, a)), out) > 0, w1 = w + (w ? .06 : 0), U = [[0, 0], [-hw, h * .5], [0, h], [hw, h * .5]];
  if (facing) { put(a, r, b, U[0], U[3], U[2], dark, c, lit, w, w1, w1); put(a, b, l, U[0], U[2], U[1], dark, lit, c, w, w1, w1); } else { put(a, b, r, U[0], U[2], U[3], dark, lit, c, w, w1, w1); put(a, l, b, U[0], U[1], U[2], dark, c, lit, w, w1, w1); }
}
// One leaf by itself, hanging or lying: a stalk's end p, the way d it points, its face's normal n, its length. kind 'kite' (2
// triangles a side) or 'hand' (a plane's or a maple's: five lobes, 5 a side).
export function leaf(m, p, d, n, long, c, { kind = 'kite', both = true, w = 0, curl = .15, wide = .8 } = {}) {
  const s = norm(cross(d, n)), at = (u, v, h = 0) => add(add(add(p, d, v * long), s, u * long * wide), n, h * long), U = kind === 'hand' ? [[0, 0], [.34, .16, .1], [.24, .4], [.62, .58, .3], [.2, .68], [0, 1.02, .2], [-.2, .68], [-.6, .6, .26], [-.24, .4], [-.36, .14, .12]] : [[0, 0], [.42, .42, 1], [0, 1, .5], [-.42, .42, 1]];
  const T = kind === 'hand' ? [[0, 1, 2], [2, 3, 4], [4, 5, 6], [6, 7, 8], [8, 9, 0], [0, 2, 8], [2, 4, 8], [4, 6, 8]] : [[0, 1, 2], [0, 2, 3]], P = U.map(([a, b, h = 0]) => at(a, b, h * curl));
  for (const q of both ? [1, -1] : [1]) {
    const v = P.map((x, k) => vert(m, x, norm(add(mul(n, q), s, U[k][0] * -curl * 2 * q)), U[k][0] * long + p[0] * 3, U[k][1] * long + p[2] * 3, mul(c, k ? 1 : .75), w));
    for (const [a, b, e] of T) { const f = dot(cross(sub(P[b], P[a]), sub(P[e], P[a])), n) * q > 0; f ? m.i.push(v[a], v[b], v[e]) : m.i.push(v[a], v[e], v[b]); }
  }
}
// A blade of grass or a reed's leaf, with a knee, seen from both sides: foot a, knee e, tip b.
export function blade(m, a, e, b, turn, wide, c, { w = .5, knee = true, dark = .5 } = {}) {
  const side = [Math.sin(turn), 0, Math.cos(turn)], n = norm(cross(sub(e, a), side)), tall = dist(a, e), more = dist(e, b);
  for (const f of [0, 1]) {
    const nn = norm(add(mul(n, f ? -1 : 1), [0, .5, 0])), v = [vert(m, add(a, side, -wide), nn, 0, 0, mul(c, dark), 0), vert(m, add(a, side, wide), nn, wide * 2, 0, mul(c, dark), 0), vert(m, add(e, side, wide * .8), nn, wide * 2, tall, c, w * .6), vert(m, add(e, side, -wide * .8), nn, 0, tall, c, w * .6), vert(m, b, nn, wide, tall + more, mul(c, 1.12), w)];
    for (const [x, y, z] of knee ? [[0, 2, 1], [0, 3, 2], [3, 4, 2]] : [[0, 4, 1]]) f ? m.i.push(v[x], v[z], v[y]) : m.i.push(v[x], v[y], v[z]);
  }
}
// Points spread over the outside of a heap of ellipsoids [{ c, r }], each with the way out: where a crown's tufts sit.
//   rough: metres its skin wanders; low: nothing under this height
export function hull(lobes, n, seed, { rough = .12, low = -1e9, deep = 0 } = {}) {
  const rnd = rng(seed), area = lobes.map(l => (l.r[0] * l.r[1] + l.r[1] * l.r[2] + l.r[0] * l.r[2])), sum = area.reduce((a, b) => a + b, 0), out = [];
  for (let k = 0, guard = 0; k < n && guard < n * 40; guard++) {
    let t = rnd() * sum, j = 0; while (j < lobes.length - 1 && t > area[j]) t -= area[j++]; const l = lobes[j], d = norm(ball(rnd)), q = [0, 1, 2].map(i => l.c[i] + d[i] * l.r[i]);
    if (q[1] < low || lobes.some((o, i) => i !== j && ((q[0] - o.c[0]) / o.r[0]) ** 2 + ((q[1] - o.c[1]) / o.r[1]) ** 2 + ((q[2] - o.c[2]) / o.r[2]) ** 2 < .92)) continue;
    const nn = norm([0, 1, 2].map(i => d[i] / l.r[i])), f = fbm(q[0] * 1.7, q[1] * 1.7, q[2] * 1.7, seed + 3, 2) * rough - rnd() * deep; out.push({ p: add(q, nn, f), n: nn, f, key: rnd() }); k++;
  }
  return out;
}
// A closed dark body inside a crown (so that nobody looks through it): the lobes, a little smaller. detail 0: 20 faces a lobe, 1: 80.
export function core(lobes, { shrink = .86, detail = 1, c = [.3, .32, .28], low = -1e9, rough = .1, seed = 1 } = {}) {
  const m = blank(); for (const l of lobes) { const g = new THREE.IcosahedronGeometry(1, detail), a = g.attributes.position, base = m.p.length / 3; for (let v = 0; v < a.count; v++) { const d = norm([a.getX(v), a.getY(v), a.getZ(v)]), k = shrink * (1 + noise(d[0] * 2, d[1] * 2, d[2] * 2, seed) * rough), p = [0, 1, 2].map(i => l.c[i] + d[i] * l.r[i] * k); p[1] = Math.max(low, p[1]); vert(m, p, norm([0, 1, 2].map(i => d[i] / l.r[i])), p[0] + p[2], p[1], mul(c, .8 + .4 * Math.max(0, d[1])), 0); } for (let v = 0; v < a.count; v++) m.i.push(base + v); }
  return m;
}
