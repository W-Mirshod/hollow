// The Hollow: the Ash Orchard of Helion, and all that is cloth in the city. Olives a thousand years old, dead, bleached by
// salt; what their keepers left; shrouds, banners, tents and veils.
//
// The olives. An old olive is no longer one trunk: the heart has rotted out, and what is left are ropes of wood that go
// round each other from root to limb like a wrung cloth. So a tree here is made of such ropes:
//   wring()   the strands: from a root, up round the axis, out into the limb each of them feeds
//   grow()    more wood from their ends, reaching for air (space colonisation, as in the plain's trees)
//   bole()    strands, roots and knots melted into one sculpture; the grain of its surface runs along the strands
//   dress()   the thinner wood as tubes and spikes, by weight, until a level's triangles are spent
// Cloth is drawn as a function of two numbers across it (hang(), drape()), always both sides, hems thick and stiff with salt.
//
// usage: /home/user/helion-tools/build orchard [name ...]     (TELL=1: where trunks stand and where things can hang)
import { Shape, S, carve, box, lathe, tube, face, extrude, sheet, normals, warp, split, put, thin, compact, boxUV, rng, noise, fbm, ridged, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';
import { THREE, BVH } from '../../plain/tools.mjs';

const TAU = Math.PI * 2, { sin, cos, abs, min, max, hypot, PI } = Math;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], mul = (a, k) => a.map(v => v * k);
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dist = (a, b) => hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mix = (a, b, k) => a.map((v, j) => v + (b[j] - v) * k);
const ball = rnd => { for (;;) { const v = [rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]; if (len(v) <= 1) return v; } };
const around = (d, t) => { const s = norm(cross(d, abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), u = cross(d, s); return add(mul(s, cos(t)), u, sin(t)); };   // a direction square to d
// A value along [[key, value ...], ...], eased between its keys.
const along = (list, t) => { let a = list[0], b = a; for (const q of list) { b = q; if (q[0] >= t) break; a = q; } const f = b === a ? 0 : clamp((t - a[0]) / (b[0] - a[0])), e = f * f * (3 - 2 * f); return a.slice(1).map((v, j) => lerp(v, b[j + 1], e)); };
const blank = () => ({ p: [], n: [], uv: [], i: [], c: [], w: [] });
const lods = make => [0, 1, 2].map(make);

/* ---------------------------------------------------------------- growth */
// A smooth line through [x, y, z, r], a point every `step` metres.
function line(P, step) {
  const out = [P[0].slice()];
  for (let k = 0; k < P.length - 1; k++) {
    const a = P[max(0, k - 1)], b = P[k], c = P[k + 1], d = P[min(P.length - 1, k + 2)], n = max(1, Math.round(dist(b, c) / step));
    for (let j = 1; j <= n; j++) { const t = j / n; out.push([0, 1, 2, 3].map(q => q === 3 ? lerp(b[3], c[3], t) : .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  return out;
}
// guides: [{ path: [[x, y, z, r] ...], root (it stands on its own foot), bare: metres of it that grow nothing, cut: broken at its end }]
// clouds: [{ c, r, n }] buds of light the wood reaches for
function grow({ seed, guides, clouds, step = .27, near = 2, kill = .42, keep = .5, pull = () => [0, .1, 0], wander = .5, gnarl = .16, rounds = 60, most = 1200 }) {
  const rnd = rng(seed), N = [];
  const node = (p, up, more) => { N.push({ p, up, kids: [], d: up < 0 ? [0, 1, 0] : norm(sub(p, N[up].p)), min: 0, bare: false, ...more }); if (up >= 0) N[up].kids.push(N.length - 1); return N.length - 1; };
  guides.forEach((g, id) => {
    let pts = line(g.path, g.step || step), up = -1, run = 0;
    if (!g.root) { let best = 1e9; N.forEach((n, j) => { const d = dist(n.p, pts[0]); if (d < best) { best = d; up = j; } }); pts = pts.slice(1); }
    pts.forEach((p, k) => {
      const a = gnarl * smooth(g.calm || 0, (g.calm || 0) + 1.2, run); run += step; const f = [3, 4, 5].map(s => noise(p[0] * 1.2, p[1] * 1.2, p[2] * 1.2, seed + s) * a);
      up = node(add(p.slice(0, 3), f), up, { min: p[3] * (1 + .3 * noise(k * .9, id * 7, 3, seed) * smooth(g.calm || 0, (g.calm || 0) + .8, run)), bare: run <= (g.bare || 0) || !!g.cut, cut: !!g.cut && k === pts.length - 1, guide: true, strand: g.root ? id : -1 });
    });
  });
  let air = [];
  for (const c of clouds) for (let k = 0; k < c.n; k++) { const v = ball(rnd); air.push({ p: [c.c[0] + v[0] * c.r[0], c.c[1] + v[1] * c.r[1], c.c[2] + v[2] * c.r[2]], d: 1e9, n: -1 }); }
  const seen = j => { if (N[j].bare) return; for (const a of air) { const d = dist(a.p, N[j].p); if (d < a.d) { a.d = d; a.n = j; } } };
  N.forEach((_, j) => seen(j)); air = air.filter(a => a.d > kill);
  for (let round = 0; round < rounds && air.length && N.length < most; round++) {
    const want = new Map();
    for (const a of air) if (a.d < near) { const d = norm(sub(a.p, N[a.n].p)), w = want.get(a.n); want.set(a.n, w ? add(w, d) : d); }
    const born = [];
    for (const [j, w] of want) {
      const n = N[j], d = norm(add(add(add(norm(w), n.d, keep), pull(n.p, n.d)), ball(rnd), wander));
      if (dot(d, n.d) < .2 && !n.guide || n.kids.length > 2 || n.kids.some(k => dot(N[k].d, d) > .8)) { n.tired = (n.tired || 0) + 1; if (n.tired > 2) n.bare = true; continue; }
      born.push(node(add(n.p, d, step * rnd.range(.8, 1.2)), j));
    }
    for (const a of air) if (a.n >= 0 && N[a.n].bare) { a.d = 1e9; a.n = -1; N.forEach((n, j) => { if (n.bare) return; const d = dist(a.p, n.p); if (d < a.d) { a.d = d; a.n = j; } }); }
    born.forEach(seen); if (!born.length && !want.size) break;
    air = air.filter(a => a.d > kill);
  }
  return N;
}
// Radii from what each limb carries (Leonardo's rule); then a few limbs are broken off, and what hung on them goes.
function weigh(N, { tip = .012, e = 1.75, breaks = 0, seed = 1, from = [.03, .12], sway = .5 }) {
  const rnd = rng(seed + 77);
  for (let j = N.length - 1; j >= 0; j--) { const n = N[j]; n.s = n.kids.reduce((a, k) => a + N[k].s, 0) + (n.kids.length ? .12 : 1); }
  for (const n of N) { n.r = max(tip * n.s ** (1 / e), n.min); if (n.up >= 0 && n.strand < 0) n.r = min(n.r, N[n.up].r * .995); }
  const gone = j => { for (const c of N[j].kids) gone(c); N[j].gone = true; };
  const ripe = N.map((n, j) => j).filter(j => !N[j].guide && N[j].r > from[0] && N[j].r < from[1] && N[j].kids.length); let left = breaks;
  while (left > 0 && ripe.length) { const [j] = ripe.splice(Math.floor(rnd() * ripe.length), 1), n = N[j]; if (n.gone || N[n.up].cut) continue; for (const c of n.kids) gone(c); n.kids = []; n.cut = true; left--; }
  for (const n of N) { const u = n.up < 0 ? null : N[n.up]; n.w = u ? clamp(u.w + .04 * sway * smooth(.06, .015, n.r), 0, .35) : 0; n.kids = n.kids.filter(c => !N[c].gone); }
  return N;
}
// The skeleton as limbs: { pts: [{ p, r, w }], up: the limb it grows from, order, end: 'tip' | 'break' }
function limbs(N) {
  const out = [], todo = N.map((n, j) => j).filter(j => N[j].up < 0).map(j => [j, -1, -1, 0]);
  while (todo.length) {
    const [start, stem, up, order] = todo.shift(), L = { pts: [], up, order, end: 'tip' }, me = out.push(L) - 1;
    if (stem >= 0) { const s = N[stem], n = N[start]; L.pts.push({ p: s.p, r: min(s.r * .9, n.r * 1.3), w: s.w }); }
    for (let j = start; ;) {
      const n = N[j]; L.pts.push({ p: n.p, r: n.r, w: n.w, bole: n.bole }); if (n.cut) { L.end = 'break'; break; } if (!n.kids.length) break;
      const kids = n.kids.slice().sort((a, b) => N[b].s * (1 + .5 * dot(N[b].d, n.d)) + (N[b].guide ? 1e3 : 0) - N[a].s * (1 + .5 * dot(N[a].d, n.d)) - (N[a].guide ? 1e3 : 0));
      for (const c of kids.slice(1)) todo.push([c, j, me, order + 1]); j = kids[0];
    }
    for (let pass = 0; pass < 2; pass++) { const q = L.pts.map(v => v.p); for (let k = 1; k < q.length - 1; k++) L.pts[k] = { ...L.pts[k], p: mix(q[k], mul(add(q[k - 1], q[k + 1]), .5), .3) }; }
    L.long = L.pts.reduce((a, v, k) => k ? a + dist(v.p, L.pts[k - 1].p) : 0, 0);
  }
  return out;
}

/* ---------------------------------------------------------------- wood as triangles */
const vert = (m, p, n, u, v, c, w) => { m.p.push(p[0], p[1], p[2]); m.n.push(n[0], n[1], n[2]); m.uv.push(u, v); m.c.push(c[0], c[1], c[2], c[3] || 0); m.w.push(w); return m.p.length / 3 - 1; };
const round = n => PI / (n * sin(PI / n));        // a tube with n sides looks thinner than the round thing it stands for: by this much
// pts: [{ p, r, w, c }]. end: 'tip' runs out to a point, 'break' ends in splinters (their inside goes to `wood`), 'open' is left open (hidden).
// grain: how much the texture is stretched along the wood
function skin(m, wood, pts, { sides, end = 'tip', rnd, grain = 1 }) {
  const n = pts.length; if (n < 2) return;
  let side = null, run = rnd() * 7, last = null, lastN = 0, span = 0, off = rnd() * 3; const spin = rnd() * TAU;
  for (let k = 0; k < n; k++) {
    const q = pts[k], d = norm(sub(pts[min(n - 1, k + 1)].p, pts[max(0, k - 1)].p)); if (k) run += dist(q.p, pts[k - 1].p) * grain;
    if (!side) side = norm(cross(d, abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); else side = norm(sub(side, mul(d, dot(side, d))));
    const up = cross(d, side), c = q.c || [1, 1, 1];
    if (k === n - 1 && end === 'tip') { const a = vert(m, q.p, d, off + span / 2, run, c, q.w); for (let s = 0; s < lastN; s++) m.i.push(last + s, last + s + 1, a); break; }
    const s0 = max(3, min(lastN || 99, sides(q.r))), broken = k === n - 1 && end === 'break';
    const ring = (cnt, spanOf, jags) => {
      const base = m.p.length / 3, slope = k && k < n - 1 ? clamp((q.r - pts[k + 1].r) / (dist(q.p, pts[k + 1].p) || 1), -.5, .5) : 0;
      for (let s = 0; s <= cnt; s++) { const t = s / cnt * TAU + spin + (q.twist || 0), o = add(mul(side, cos(t)), up, sin(t)), rr = q.r * round(cnt); vert(m, add(add(q.p, o, rr), d, jags ? jags[s % cnt] : 0), norm(add(o, d, slope * .7)), off + s / cnt * spanOf, run + (jags ? jags[s % cnt] : 0), jags ? c.map(v => v * .8) : c, q.w); }
      return base;
    };
    const spanAt = r => max(.09, r * TAU);
    if (last === null) { span = spanAt(q.r); lastN = s0; last = ring(s0, span); continue; }
    const jags = broken ? Array.from({ length: s0 }, (_, s) => q.r * (s % 2 ? rnd.range(.6, 2.6) : rnd.range(-.6, .5))) : null, now = ring(s0, span, jags);
    for (let a = 0, b = 0; a < lastN || b < s0;) if (b === s0 || a < lastN && (a + 1) / lastN <= (b + 1) / s0 + 1e-6) { m.i.push(last + a, last + a + 1, now + b); a++; } else { m.i.push(last + a, now + b + 1, now + b); b++; }
    if (broken && wood) {                             // the torn inside: a cup of wood below a ragged rim
      const c0 = vert(wood, add(q.p, d, -q.r * .5), d, 0, 0, [.4, .32, .26], q.w), b0 = wood.p.length / 3;
      for (let s = 0; s <= s0; s++) { const o = (now + s) * 3; vert(wood, [m.p[o], m.p[o + 1], m.p[o + 2]], norm(add(d, [m.n[o], m.n[o + 1], m.n[o + 2]], -.8)), s / s0 * .3, q.r + jags[s % s0], [.95, .9, .85], q.w); }
      for (let s = 0; s < s0; s++) wood.i.push(c0, b0 + s, b0 + s + 1);
    }
    last = now; if (s0 !== lastN) { lastN = s0; span = spanAt(q.r); last = ring(s0, span); } else lastN = s0;
  }
}
// A twig, thorn or splinter: three sides from a base that sits inside its branch to a point; `bend` gives it a knee.
function spike(m, a, b, r, w0 = 0, w1 = 0, c = [1, 1, 1], bend = null, tint1 = 1) {
  const d = norm(sub(b, a)), L = dist(a, b), R = r * round(3), t = (a[0] * 7.3 + a[1] * 3.1 + a[2] * 5.7) % TAU, o = [0, 1, 2].map(k => around(d, t + k * TAU / 3)), u0 = a[0] * 1.7, v0 = a[2] * 2.3 + a[1];
  let base = o.map((q, k) => vert(m, add(a, q, R), q, u0 + k * r * 2, v0, c, w0));
  if (bend) { const e = add(mul(add(a, b), .5), bend), next = o.map((q, k) => vert(m, add(e, q, R * .62), q, u0 + k * r * 2, v0 + L / 2, c, (w0 + w1) / 2)); for (let k = 0; k < 3; k++) { const l = (k + 1) % 3; m.i.push(base[k], base[l], next[k], base[l], next[l], next[k]); } base = next; }
  const tip = vert(m, b, d, u0 + r * 2, v0 + L, c.map(v => v * tint1), w1); for (let k = 0; k < 3; k++) m.i.push(base[k], base[(k + 1) % 3], tip);
}
// Fewer points along a limb, never straying more than its own thickness allows.
function ease(pts, tol, most = 99) { for (let k = 1; ; k *= 1.35) { const q = easeOnce(pts, r => tol(r) * k); if (q.length <= most || k > 1e3) return q; } }
function easeOnce(pts, tol) {
  const keep = new Set([0, pts.length - 1]), cut = (a, b) => {
    let worst = 0, at = -1; const A = pts[a].p, D = sub(pts[b].p, A), l = dot(D, D) || 1;
    for (let k = a + 1; k < b; k++) { const t = clamp(dot(sub(pts[k].p, A), D) / l), off = dist(pts[k].p, add(A, D, t)) / tol(pts[k].r) + abs(pts[k].r - lerp(pts[a].r, pts[b].r, t)) / (pts[k].r * .5 + .01) * .8; if (off > worst) { worst = off; at = k; } }
    if (worst > 1) { keep.add(at); cut(a, at); cut(at, b); }
  };
  cut(0, pts.length - 1); return [...keep].sort((a, b) => a - b).map(k => pts[k]);
}
// The point of a line closest to p; and a limb moved so that it starts on its (simplified) parent, easing back to its own place.
function nearest(pts, p) { let best = 1e9, at = p; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1].p, d = sub(pts[k].p, a), q = add(a, d, clamp(dot(sub(p, a), d) / (dot(d, d) || 1))), l = dist(p, q); if (l < best) { best = l; at = q; } } return at; }
function settle(pts, on) { const off = sub(nearest(on, pts[0].p), pts[0].p); if (len(off) < .004) return pts; let run = 0; return pts.map((q, k) => { if (k) run += dist(q.p, pts[k - 1].p); return { ...q, p: add(q.p, off, smooth(1.2, 0, run)) }; }); }

/* ---------------------------------------------------------------- the strands */
// Ropes of wood round an axis. h: height of the trunk; girth: [[y, radius] ...]; axis: [[y, x, z] ...]; n strands turned by
// `turn` radians on the way up; fat: how far they overlap; arms: [[[x, y, z, r] ...], ...] limbs, each fed by the nearest strand;
// stubs: { strand: height it broke off at }; skip: strands that are gone (a way in); from: angle of the first
function wring({ seed, h, girth, axis = [[0, 0, 0], [9, 0, 0]], n = 8, turn = 2, fat = 1.3, arms = [], stubs = {}, skip = [], from = 0, wild = .16, bareArm = .5, step = .26 }) {
  const rnd = rng(seed + 31), out = [];
  for (let k = 0; k < n; k++) {
    const jig = rnd.range(-1, 1), wide = rnd.range(.78, 1.28), own = rnd.range(-.3, .3), a0 = from + (k + jig * wild) / n * TAU, last = stubs[k] || h; if (skip.includes(k)) continue;
    const at = y => { const f = y / h, [R] = along(girth, y), [cx, cz] = along(axis, y), a = a0 + turn * max(0, f) ** .85 + own * f + noise(k * 3.1, y * .7, 1, seed) * .22, r = R * sin(PI / n) * fat * wide * (1 + .16 * noise(k * 5.3, y * 1.1, 4, seed)), q = max(0, R - r * .8); return [cx + sin(a) * q, y, cz + cos(a) * q, r, a]; };
    const path = []; for (let y = -.12; y < last - .02; y += step) path.push(at(y)); path.push(at(last));
    out.push({ k, path, top: at(last), foot: at(0), stub: k in stubs, arm: null });
  }
  for (const arm of arms) {                          // the limb nobody feeds yet asks the strand nearest to its first point
    const s = out.filter(q => !q.arm && !q.stub).sort((a, b) => dist(a.top, arm.path[0]) - dist(b.top, arm.path[0]))[0]; if (s) s.arm = arm;
  }
  return out.map(s => {
    const n0 = s.path.length;
    if (s.arm) return { ...s, guide: { root: true, step, calm: h + .4, path: [...s.path.slice(0, -1).map(p => p.slice(0, 4)), ...s.arm.path], bare: h + bareArm, cut: s.arm.cut } };
    if (s.stub) return { ...s, guide: { root: true, step, calm: 99, path: s.path.map((p, j) => [p[0], p[1], p[2], p[3] * (j > n0 - 3 ? .8 : 1)]), bare: 99, cut: true } };
    const [cx, cz] = along(axis, h), t = s.top; return { ...s, faded: true, guide: { root: true, step, calm: 99, path: [...s.path.map(p => p.slice(0, 4)), [lerp(t[0], cx, .45), h + t[3] * .7, lerp(t[2], cz, .45), t[3] * .62]], bare: 99 } };
  });
}
// Everything thicker than `r` that hangs together with the ground, as one field; dress() starts its tubes just inside it.
// roots: how far they run, in trunk radii; flutes: how deep the wood is grooved; blend: metres over which strands melt together;
// knots: [[x, y, z, r] ...]; holes: fields cut away
function bole(N, { strands, axis = [[0, 0, 0], [9, 0, 0]], r = .1, seed = 1, spread = 1.9, flutes = .34, grooves = 3, blend = .1, knots = [], holes = [], upto = 99, rough = .03, flat = .8, extra = [], drop = 1, bottom = -.1, shoulder = 1, sawn = false }) {
  const rnd = rng(seed + 900);
  N.forEach((n, j) => { if (!n.gone) n.bole = n.up < 0 || !!(n.r > r && n.p[1] < upto && N[n.up].bole); });
  const all = limbs(N), ropes = [], lo = [1e9, -.1, 1e9], hi = [-1e9, 0, -1e9], room = (p, q) => { for (const k of [0, 1, 2]) { if (k !== 1) lo[k] = min(lo[k], p[k] - q); hi[k] = max(hi[k], p[k] + q); } };
  const rope = (pts, oval) => {                      // pts: [{ p, r }]; oval: flattened against the axis, as a strand of a trunk is
    let s = 0; const segs = []; for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], d = sub(b.p, a.p), l = len(d) || 1e-6; room(b.p, b.r * 1.3 + .05); segs.push({ a: a.p, d, l2: l * l, ra: a.r, rb: b.r, s, l, u: mul(d, 1 / l) }); s += l; } room(pts[0].p, pts[0].r * 1.2);
    // The side from which angles are counted is carried along the rope: a jump of it would show as a fold in the grain.
    let side = null; for (const q of segs) { const e = side && sub(side, mul(q.u, dot(side, q.u))); side = q.side = norm(e && len(e) > .05 ? e : cross(q.u, abs(q.u[1]) < .9 ? [0, 1, 0] : [0, 0, 1])); }
    const mid = mul(pts.reduce((v, q) => add(v, q.p), [0, 0, 0]), 1 / pts.length); ropes.push({ segs, oval, mid, reach: max(...pts.map(q => dist(q.p, mid) + q.r)), turn: rnd() * TAU, r: pts.reduce((v, q) => max(v, q.r), 0) });
  };
  for (const l of all) { const q = l.pts.filter((v, k) => k === 0 || v.bole); if (q.length > 1 && q[1].bole) rope(q.map((v, k) => ({ p: v.p, r: v.r * (l.order && k === 0 ? .9 : k === q.length - 1 && q.length < l.pts.length ? .97 : 1) })), l.order === 0); }
  for (const s of strands) {                         // each strand's own root: it runs on the way it was going
    const f = s.path[0], [cx, cz] = along(axis, 0), away = norm([f[0] - cx, 0, f[2] - cz]), t = Math.atan2(away[0], away[2]) + rnd.range(-.35, .35), long = f[3] * spread * rnd.range(.7, 1.5), w = rnd.range(-.7, .7), R = f[3];
    const at = (q, y, r) => ({ p: [f[0] + sin(t + w * q) * long * q, y, f[2] + cos(t + w * q) * long * q], r }); const g = s.path.find(q => q[1] > (.45 + R * 1.3) * shoulder) || s.path[s.path.length - 1]; rope([{ p: mix(g.slice(0, 3), [cx, g[1], cz], .12), r: g[3] * .6 }, at(.24, R * .95, R * (.86 - .22 * (shoulder - 1))), at(.62, R * .28 * drop, R * .6), at(1, -.06 * drop, R * .36), at(1.5, -.3 * drop, R * .2)], false);
  }
  for (const pts of extra) rope(pts.map(q => ({ p: q.slice(0, 3), r: q[3] })), false);
  let who = null; const near = { d: 1e9, second: 1e9, rope: null, seg: null, t: 0 };
  // Which pieces can matter to a point: worked out once for every half metre of air.
  const cells = new Map(), room5 = (x, y, z) => {
    const i = Math.floor(x * 2), j = Math.floor(y * 2), k = Math.floor(z * 2), key = (i + 64) * 65536 + (j + 64) * 256 + k + 64; let l = cells.get(key); if (l) return l;
    const c = [i / 2 + .25, j / 2 + .25, k / 2 + .25]; let up = 1e9; const all = [];
    for (const q of ropes) for (const s of q.segs) { const t = clamp(dot(sub(c, s.a), s.d) / s.l2), v = dist(c, add(s.a, s.d, t)), r = max(s.ra, s.rb); all.push([q, s, v - r * 1.25 - .44]); up = min(up, v - min(s.ra, s.rb) * .5 + .44); }
    l = []; for (const [q, s, v] of all) if (v < up + blend * 2) { let e = l.find(o => o.q === q); if (!e) l.push(e = { q, segs: [] }); e.segs.push(s); } cells.set(key, l); return l;
  };
  // The rope a point belongs to, how far it is, and where on it: the grain and the grooves follow from that.
  const ask = (x, y, z) => {
    let d = 1e9, best = 1e9, next = 1e9, cx = 0, cz = 0, known = false; who = null;
    for (const { q, segs } of room5(x, y, z)) {
      let b = 1e9, bs = null, bt = 0;
      for (const s of segs) {
        const px = x - s.a[0], py = y - s.a[1], pz = z - s.a[2]; let t = (px * s.d[0] + py * s.d[1] + pz * s.d[2]) / s.l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const ex = px - s.d[0] * t, ey = py - s.d[1] * t, ez = pz - s.d[2] * t; let v = Math.sqrt(ex * ex + ey * ey + ez * ez), rr = s.ra + (s.rb - s.ra) * t;
        if (q.oval && v < rr * 2.2 && y < 4) { if (!known) { [cx, cz] = along(axis, y); known = true; } const ax = x - cx, az = z - cz, al = Math.sqrt(ax * ax + az * az) || 1, out = (ex * ax + ez * az) / al / (v || 1); rr *= 1 + (1 - flat) * .55 - (1 - flat) * 1.35 * out * out; } v -= rr; if (v < b) { b = v; bs = s; bt = t; }
      }
      if (b < best) { next = best; best = b; who = q; near.seg = bs; near.t = bt; } else if (b < next) next = b;
      if (d > 1e8) d = b; else { const h = clamp(.5 + .5 * (d - b) / blend); d = lerp(d, b, h) - blend * h * (1 - h); }
    }
    near.d = d; near.rope = who; near.second = next; return d;
  };
  // where on its rope a point lies: angle round it, metres along it, its radius there
  const place = (x, y, z, q = near.rope, s = near.seg, t = near.t) => {
    if (!q) return [0, y, .3]; const c = add(s.a, s.d, t), e = sub([x, y, z], c), o = s.u, side = s.side, up = cross(side, o); return [Math.atan2(dot(e, up), dot(e, side)) + q.turn, s.s + s.l * t, lerp(s.ra, s.rb, t)];
  };
  const wood = (x, y, z) => {
    let d = ask(x, y, z); if (d > .3 || d < -.35 || !near.rope) return d;
    const [a, s, R] = place(x, y, z), calm = smooth(0, .3 * R, near.second - near.d) * .8 + .2, sharp = 1 - abs(sin(a * grooves / 2 + s * .9 + noise(s * .8, near.rope.turn, 2, seed) * 1.6));
    return d + flutes * R * (sharp * sharp * 1.1 - .3) * calm + fbm(x * 2.2, y * 1.1, z * 2.2, seed + 2, 3) * rough * 2;
  };
  const lump = knots.length ? (x, y, z) => { let d = wood(x, y, z); for (const [kx, ky, kz, kr] of knots) { const q = hypot(x - kx, (y - ky) * .85, z - kz) - kr * (1 + .22 * noise(x * 5, y * 5, z * 5, 7)), h = clamp(.5 + .5 * (d - q) / .16); d = lerp(d, q, h) - .16 * h * (1 - h); } return d; } : wood;
  for (const [kx, ky, kz, kr] of knots) room([kx, ky, kz], kr * 1.2);
  const field = holes.length ? S.carve(.07, lump, ...holes) : lump;
  // The grain: every triangle takes its texture from the one rope it lies on, so joints fall into the grooves between ropes.
  const grained = (m, stretch) => {
    const o = { p: [], n: [], uv: [], i: [] }, made = new Map();
    for (let t = 0; t < m.i.length; t += 3) {
      const q = [m.i[t], m.i[t + 1], m.i[t + 2]], c = [0, 1, 2].map(j => (m.p[q[0] * 3 + j] + m.p[q[1] * 3 + j] + m.p[q[2] * 3 + j]) / 3); ask(...c); const r = near.rope, a0 = place(...c), rr = clamp(r ? r.r : .3, .1, .5); const id0 = ropes.indexOf(r), top = sawn && q.every(v => m.n[v * 3 + 1] > .8) && c[1] > .6;
      for (const v of q) {
        const p = [m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]]; let b = 1e9, bs = near.seg, bt = 0; if (r) for (const s of r.segs) { const e = sub(p, s.a), k = clamp(dot(e, s.d) / s.l2), l = dist(e, mul(s.d, k)); if (l < b) { b = l; bs = s; bt = k; } }
        const [a, s] = r ? place(...p, r, bs, bt) : a0; let w = a - a0[0]; w -= Math.round(w / TAU) * TAU; const u = (a0[0] + w) * rr, key = v + '|' + id0 + '|' + (top ? 't' : Math.round(u * 50)); let j = made.get(key);
        if (j === undefined) { j = o.p.length / 3; o.p.push(...p); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(...(top ? [p[0], p[2]] : [u + id0 * .37, s * stretch + id0 * .53])); made.set(key, j); } o.i.push(j);
      }
    }
    return o;
  };
  let raw = null;                                    // carved once; every level thins the same sculpture
  return { limbs: all, field, ask, mesh: (count, cell, { error = .03, stretch = .4 } = {}) => {
    raw = raw || whole(welded(carve(field, [lo[0] - .1, bottom, lo[2] - .1], [hi[0] + .1, hi[1] + .15, hi[2] + .1], cell))); return grained(thin(raw, count, error), stretch);
  } };
}
// One vertex where several lie on each other with the same normal (carve() parts them by the side they look to).
function welded(m) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [] };
  for (const v of m.i) { const k = [0, 1, 2].map(j => Math.round(m.p[v * 3 + j] * 1e4)).join(); let j = at.get(k); if (j === undefined) { j = o.p.length / 3; at.set(k, j); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); } o.i.push(j); }
  return o;
}
// Only the biggest piece of a sculpture: thin roots may leave crumbs where they dip into the ground.
function whole(m) {
  const root = Array.from({ length: m.p.length / 3 }, (_, j) => j), at = j => { while (root[j] !== j) j = root[j] = root[root[j]]; return j; }, size = new Map();
  for (let t = 0; t < m.i.length; t += 3) { const a = at(m.i[t]); root[at(m.i[t + 1])] = a; root[at(m.i[t + 2])] = at(a); }
  for (let t = 0; t < m.i.length; t += 3) { const a = at(m.i[t]); size.set(a, (size.get(a) || 0) + 1); }
  const big = [...size].sort((a, b) => b[1] - a[1])[0][0], i = []; for (let t = 0; t < m.i.length; t += 3) if (at(m.i[t]) === big) i.push(m.i[t], m.i[t + 1], m.i[t + 2]);
  return { ...m, i };
}

/* ---------------------------------------------------------------- colour of dead wood */
const SALT = [1.62, 1.62, 1.72], IVORY = [1.42, 1.44, 1.64];
// Bleached olive: ivory, silver where the rain ran, a last dark rag of bark here and there, black in the grooves, a crust of
// salt at the foot. field: whose hollows are dark; core: x, y, z -> how deep inside the hollow; burnt: 0..1, how much of its
// south side (+z) the fire had
const woodTint = ({ seed = 1, field = null, core = null, burnt = 0, rags = .5, top = 6, fire = null, face = null } = {}) => (x, y, z, nx, ny, nz) => {
  const a = fbm(x * 1.1, y * .5, z * 1.1, seed, 3), b = fbm(x * 5, y * 1.6, z * 5, seed + 9, 3);
  let c = mix(IVORY, [.95, 1, 1.18], smooth(-.1, .5, a + b * .3)); c = mix(c, [1.3, 1.12, .95], smooth(.2, .6, fbm(x * 1.7, y * .8, z * 1.7, seed + 4, 2)) * .5);
  c = mix(c, [.42, .37, .34], rags * smooth(.2, .34, fbm(x * 1.6, y * .7, z * 1.6, seed + 14, 3) + b * .16) * smooth(top * .8, top * .3, y));
  if (field) { const e = .1, dig = clamp((e - field(x + nx * e, y + ny * e, z + nz * e)) / e * 1.9 - .12); c = mix(c, [.2, .155, .13], dig * .95); }
  c = mix(c, SALT, smooth(.5, .08, y - b * .3 - a * .25) * .85 + .3 * smooth(.55, .95, ny) * smooth(-.1, .3, b));
  if (face && ny > .6 && abs(face(x, y, z) - y) < .06) { const r = hypot(x, z) + noise(x * 2, 1, z * 2, 5) * .08; c = mix([1.15, .98, .84], [.62, .5, .42], smooth(-.2, .5, sin(r * 30))); }
  if (core) { const k = core(x, y, z, nx, ny, nz); c = mix(c, [.13, .105, .09], k * .92); }
  if (burnt || fire) { const k = fire ? fire(x, y, z, nx, ny, nz) : burnt * smooth(-.2, .25, nz + a * .9 + .15) * smooth(4.6, 1.4, y + a * 1.8); const ash = smooth(.1, .5, b + ny * .35); c = mix(c, mix([.03, .031, .038], [.34, .38, .48], ash * .45), smooth(.2, .45, k)); }
  const k = (1 + b * .22) * lerp(1, .72, smooth(.1, -.8, ny)); return c.map(v => clamp(v * k, .04, 1.98));
};

/* ---------------------------------------------------------------- dressing a skeleton */
const LEVELS = [
  { sides: r => r > .17 ? 7 : r > .08 ? 5 : r > .045 ? 4 : 3, tol: r => r * .4 + .02, least: .009, fat: 1, more: 0, twig: 1, points: r => r > .16 ? 9 : r > .1 ? 7 : r > .055 ? 5 : r > .03 ? 4 : 3 },
  { sides: r => r > .17 ? 5 : r > .08 ? 4 : 3, tol: r => r * .8 + .05, least: .02, fat: 1.06, more: .008, twig: 2.1, points: r => r > .16 ? 5 : r > .09 ? 4 : r > .03 ? 3 : 2 },
  { sides: r => 3, tol: r => r * .8 + .16, least: .045, fat: 1.15, more: .02, twig: 4, points: r => r > .15 ? 4 : r > .08 ? 3 : 2 }
];
const scaled = k => LEVELS.map(V => ({ ...V, k, more: V.more * k, sides: r => V.sides(r / k), tol: r => V.tol(r / k) * k, least: V.least * k, points: r => V.points(r / k) }));
// Fine wood on thin limbs: { a, b, bend, r, w0, w1, forks }, in an order that thins out evenly.
function sprays(L, { seed, every = .26, size = [.25, .65], thin: slim = .045, angle = [.5, 1], rise = .25, r = .0095, forks = 1, ends = 3, sway = .16 }) {
  const rnd = rng(seed + 501), out = [];
  const one = (p, d, r0, w, big, on) => {
    const l = rnd.range(...size) * big, turn = rnd() * TAU, a = rnd.range(...angle), dir = norm(add(add(mul(d, cos(a)), around(d, turn), sin(a)), [0, rise, 0])), b = add(p, dir, l), knee = mul(add(ball(rnd), [0, -rise * .4, 0]), l * .14), rr = min(r * (.7 + l * .6), max(r0, .006)), t = { a: p, b, bend: knee, r: rr, w0: w, w1: clamp(w + l * sway, 0, .5), long: l, on, forks: [], key: rnd() / (.5 + l) };
    for (let k = 0; k < forks; k++) { const f = rnd.range(.35, .7), at = add(add(p, sub(b, p), f), knee, 1 - abs(f - .5) * 2), v = norm(add(add(dir, around(dir, turn + k * 2.6 + rnd()), .85), [0, rise * .6, 0])); t.forks.push([at, add(at, v, l * rnd.range(.3, .55)), rr * .72, lerp(w, t.w1, f)]); }
    out.push(t);
  };
  for (const [j, l] of L.entries()) {
    if (l.end !== 'break') { const n = l.pts.length, q = l.pts[n - 1]; if (q.r < .1 && !q.bole) { const d = norm(sub(q.p, l.pts[max(0, n - 2)].p)); for (let k = 0; k < ends; k++) one(add(q.p, d, -.02 - k * .05), d, q.r, q.w, k ? .8 : 1.1, j); } }
    for (let k = 1; k < l.pts.length; k++) { const q = l.pts[k], a = l.pts[k - 1]; if (q.r > slim || q.bole) continue; if (rnd() < dist(q.p, a.p) / every) { const f = rnd(); one(add(a.p, sub(q.p, a.p), f), norm(sub(q.p, a.p)), lerp(a.r, q.r, f), lerp(a.w, q.w, f), .85, j); } }
  }
  return out.sort((a, b) => a.key - b.key);
}
// The shape of one level: limbs by weight until their share is spent, then fine wood until the budget is full.
function dress(L, twigs, { lod, budget, share = .68, seed = 1, tint, shade = {}, extra, levels = LEVELS, layer = 'bone', hollow = [.5, .42, .36], h = 0, skip = null }) {
  const V = levels[lod], K = V.k || 1, rnd = rng(seed + lod * 7), m = blank(), wood = blank(), tri = () => (m.i.length + wood.i.length) / 3, s = new Shape(), drawn = new Map();
  if (extra) extra(s, lod); const spent = s.triangles, room = budget - spent;
  const order = L.map((l, j) => ({ l, j, v: l.long * Math.sqrt(l.pts[min(1, l.pts.length - 1)].r) * (l.end === 'break' ? lod === 2 ? .7 : 1.4 : 1) + (l.order === 0 ? 1e3 : 0) })).sort((a, b) => b.v - a.v);
  for (const { l, j } of order) {
    if (skip && skip(l, lod)) continue; if (l.up >= 0 && !drawn.has(l.up)) continue; if (tri() > room * share) break;
    let pts = l.pts, f = pts.findIndex(q => !q.bole); if (l.up >= 0) pts = settle(pts, drawn.get(l.up)); const whole = pts; let root = null;   // (root: the hidden ring where the tube comes out of the bole)
    // Far off the trunk is a prism (hull), and each limb is drawn whole from the trunk's shoulder.
    if (lod === 2 && h) { if (!l.order) { if (l.long < h + 1.1) { drawn.set(j, whole); continue; } pts = pts.slice(max(0, pts.findIndex(q => q.p[1] > h * .74))); } }
    else if (f < 0 && !(lod && pts.some((q, k) => k > 1 && q.r < .15 * K))) { drawn.set(j, whole); continue; }
    // Thinned out, the bole loses its slim ends first: there the tube starts deeper, where the wood is still stout.
    if (lod === 1 && f !== 0) { const e = pts.findIndex((q, k) => k > 1 && (q.r < .19 * K || (!l.order && h && l.long > h + .8 && q.p[1] > h * .85))); if (e > 0) f = f < 0 ? e : min(f, e); }
    if (f > 1 && !(lod === 2 && h)) { root = { ...pts[f - 1], p: mix(pts[f - 1].p, pts[f - 2].p, .4), r: pts[f - 1].r * .6 }; pts = pts.slice(f - 1); pts[0] = { ...pts[0], r: pts[0].r * 1.02 }; }
    if (l.end === 'tip') { const a = pts[pts.length - 1], b = pts[pts.length - 2]; pts = [...pts, { ...a, bole: false, p: add(a.p, norm(sub(a.p, b.p)), .1 + a.r * 5), r: a.r * .7, w: a.w + .03 }]; }
    pts = ease(pts, V.tol, V.points(pts[min(1, pts.length - 1)].r) + (lod ? 0 : l.long > 2.6 * K ? 2 : l.long > 1.3 * K ? 1 : 0)).map((q, k) => ({ ...q, r: max(q.r * V.fat + V.more, V.least), twist: k * .5 })); if (root) pts.unshift(root); drawn.set(j, f > 1 && !(lod === 2 && h) ? [...whole.slice(0, f - 1), ...pts.slice(1)] : pts);
    skin(m, wood, pts, { sides: V.sides, end: l.end === 'break' && lod < 2 ? 'break' : 'tip', rnd, grain: .4 });
  }
  let hung = 0;
  for (const t of twigs) {
    if (tri() >= room - 2) break; if (t.on !== undefined && !drawn.has(t.on)) continue; hung++; const c = [.86, .84, .82], r = max(t.r * V.twig, V.least * .8);
    const a0 = lod && t.on !== undefined ? nearest(drawn.get(t.on), t.a) : t.a, b0 = lod ? add(t.b, sub(a0, t.a), .7) : t.b;
    spike(m, a0, b0, r, t.w0, t.w1, c, lod || t.long < .4 ? null : t.bend, .9); if (!lod) for (const [a, b, q, w] of t.forks) spike(m, t.long < .4 ? add(a, t.bend, -(1 - abs(dist(a, t.a) / t.long - .5) * 2)) : a, b, q, w, t.w1, c, null, .9);
  }
  s.add(m, layer, { tint }); if (wood.i.length) s.add(wood, 'straw', { tint: hollow });
  if (process.env.TELL) console.log('  level', lod, 'limbs', drawn.size, 'of', L.length, 'twigs', hung, 'of', twigs.length, 'bole', spent, 'wood', tri());
  return shade === null ? s : s.shade({ rays: 40, reach: 1.5, dark: .22, bias: .04, ...shade });
}
// The third level's trunk: a prism that takes its outline from the finished sculpture, ring by ring.
function hull(mesh, { h, axis = [[0, 0, 0], [9, 0, 0]], sides = 6, rings = [0, .3, .65, 1], top = true, grain = .4, at = null, reach = 1.75 }) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.p, 3)); g.setIndex(mesh.i.slice()); const bvh = new BVH.MeshBVH(g), ray = new THREE.Ray();
  const m = blank(), pts = rings.map(f => { const y = f * h, [cx, cz] = at ? at(y) : along(axis, y); return Array.from({ length: sides + 1 }, (_, k) => { const a = (k + .5) / sides * TAU, o = [sin(a), 0, cos(a)]; let far = 0; for (const da of [-.3, 0, .3]) { ray.origin.set(cx + sin(a + da) * reach, max(.02, y), cz + cos(a + da) * reach); ray.direction.set(-sin(a + da), 0, -cos(a + da)); const q = bvh.raycastFirst(ray, THREE.DoubleSide); if (q && q.distance < reach) far = max(far, reach - q.distance); } return [cx + o[0] * (far * .96 || .15), y ? y : -.05, cz + o[2] * (far * .96 || .15)]; }); });
  pts.forEach((r, j) => r.forEach((p, k) => { const y = rings[j] * h, [cx, cz] = at ? at(y) : along(axis, y); vert(m, p, norm([p[0] - cx, 0, p[2] - cz]), k * .4, y * grain, [1, 1, 1], 0); }));
  for (let j = 0; j < pts.length - 1; j++) for (let k = 0; k < sides; k++) { const a = j * (sides + 1) + k, b = a + sides + 1; m.i.push(a, a + 1, b, a + 1, b + 1, b); }
  if (top) { const j = (pts.length - 1) * (sides + 1), [cx, cz] = at ? at(h) : along(axis, h), c = vert(m, [cx, h * 1.04, cz], [0, 1, 0], 0, 0, [.6, .6, .6], 0); for (let k = 0; k < sides; k++) m.i.push(j + k, j + k + 1, c); }
  return m;
}
// Where a rope can hang: the undersides of level limbs, clear of the trunk and of each other, nothing in the way below.
function hooks(L, { slim = .035, thick = .2, away = 1, low = 1.9, high = 5.5, gap = .9, body = 2, most = 6 } = {}) {
  const all = [], out = []; L.forEach(l => { for (let k = 1; k < l.pts.length - 1; k++) { const a = l.pts[k], b = l.pts[k + 1], d = norm(sub(b.p, a.p)), h = hypot(a.p[0], a.p[2]); if (a.r < slim || a.r > thick || h < away || abs(d[1]) > .62 || a.p[1] - a.r < low || a.p[1] > high) continue; all.push({ p: [a.p[0], a.p[1] - a.r * .7, a.p[2]], h }); } });
  const ok = all.filter(q => !L.some(l => l.pts.some(v => v.r > .04 && hypot(v.p[0] - q.p[0], v.p[2] - q.p[2]) < .3 + v.r && v.p[1] < q.p[1] - .15 && v.p[1] > q.p[1] - body))).sort((a, b) => b.h - a.h);
  for (const q of ok) if (out.length < most && out.every(o => hypot(o.p[0] - q.p[0], o.p[2] - q.p[2]) > gap)) out.push(q); return out.map(q => q.p.map(v => +v.toFixed(2)));
}

/* ---------------------------------------------------------------- a whole olive */
// o: wring()'s numbers, bole()'s in o.bole, arms with `air` (how many buds of light round their end) and `spread` (metres), and
// boughs: more limbs that spring from the nearest wood
function olive(o) {
  const arms = o.arms, strands = wring(o), clouds = [], cloud = a => { if (!a.air) return; const n = a.path.length, e = a.path[n - 1], d = norm(sub(e, a.path[n - 2])), s = a.spread || 1; clouds.push({ c: add(add(e, d, s * .55), [0, s * (a.lift ?? .15), 0]), r: [s * 1.05, s * .8, s * 1.05], n: a.air }); };
  [...arms, ...(o.boughs || [])].forEach(cloud);
  const N = weigh(grow({ seed: o.seed, guides: [...strands.map(s => s.guide), ...(o.boughs || []).map(b => ({ bare: .4, ...b }))], clouds, ...o.grow }), { seed: o.seed, breaks: 4, ...o.weigh });
  const B = bole(N, { seed: o.seed, strands, axis: o.axis, ...o.bole }), L = B.limbs, T = sprays(L, { seed: o.seed, ...o.twigs }), fine = B.mesh(o.count?.[0] || 1300, o.cell || .04, { error: .04 }), tint = woodTint({ seed: o.seed, field: B.field, ...o.tint }), plain = woodTint({ seed: o.seed, ...o.tint, core: null });
  if (process.env.TELL) { console.log('  hooks', JSON.stringify(hooks(L, o.hooks))); console.log('  feet at 0.9 m', strands.map(s => { const p = s.path.find(q => q[1] >= .85) || s.path[s.path.length - 1]; return `[${p[0].toFixed(2)}, ${p[2].toFixed(2)}, r ${p[3].toFixed(2)}]`; }).join(' ')); }
  return lods(lod => dress(L, T, { lod, h: o.h, budget: (o.budget || [2490, 595, 90])[lod], share: [...(o.share || [.72, .82]).slice(0, 2), .8][lod], seed: o.seed, tint: plain, shade: o.shade, extra: (s, k) => {
    if (k < 2) s.add(k ? B.mesh(o.count?.[1] || 250, (o.cell || .04) * 1.9, { error: .4 }) : fine, 'bone', { tint, glow: o.glow || 0 }); else for (const q of o.hull ? o.hull : [{}]) s.add(hull(fine, { h: o.h * .97, axis: o.axis, rings: [0, .3, 1], sides: 5, ...q }), 'bone', { tint: (...v) => mul(plain(...v), .8) });
    if (o.extra) o.extra(s, k, { B, L, N, tint, fine, strands }); torn(s, strands, k, o.seed, plain);
  } }));
}

// Where a strand broke off, the laths of wood that stood when it tore: thin, side by side, following its turn.
function torn(s, strands, lod, seed, tint) {
  const rnd = rng(seed + 60), m = blank(), n = [9, 4, 1][lod];
  for (const q of strands) {
    if (!q.stub) continue; const [x, y, z, r, a] = q.top, prev = q.path[q.path.length - 3] || q.path[0], d = norm(sub([x, y, z], prev.slice(0, 3))), side = [cos(a), 0, -sin(a)], out = [sin(a), 0, cos(a)];
    for (let k = 0; k < 9; k++) { const u = (k * 5 % 9 / 8 - .5) * 1.5 * r + rnd.range(-.04, .04), at = add(add(add([x, y, z], side, u), out, rnd.range(-.25, .5) * r), d, -r * .7), tall = r * (.75 + 1.5 * rnd() ** 2) * (1.3 - abs(u) / r * .6) + r * .6, b = add(add(at, d, tall), side, u * .15 + rnd.range(-.03, .03)), w = r * rnd.range(.15, .3) * [1, 1.6, 3.4][lod], c = mul([1, 1, 1], rnd.range(.7, 1.1)); if (k < n) spike(m, at, b, w, 0, 0, c, lod ? null : mul(out, rnd.range(-.02, .04)), 1.2); }
  }
  if (m.i.length) s.add(m, 'bone', { tint });
}
// How deep inside a hollow trunk: looking inward, nearer the axis than r, below y1.
const inside = (axis, r, y1 = 9, y0 = -1) => (x, y, z, nx, ny, nz) => { const c = along(axis, y), ax = x - c[0], az = z - c[1], h = hypot(ax, az); return y > y0 && y < y1 ? smooth(.1, -.45, (nx * ax + nz * az) / (h || 1)) * smooth(r * 1.25, r * .8, h) : 0; };
const passes = (...f) => (x, y, z) => { let d = 1e9; for (const g of f) d = min(d, g(x, y, z)); return d; };

const parts = {
  // The dancer: a hard twist at the waist, one arm thrown up, the other out.
  olive_a: () => olive({
    seed: 11, h: 1.9, n: 8, turn: 2.5, fat: 1.36, girth: [[-.2, .98], [.35, .78], [1, .55], [1.5, .6], [2, .72]], axis: [[0, 0, 0], [.8, .12, .02], [1.5, -.06, .04], [2.2, -.12, 0]],
    arms: [
      { path: [[.35, 2.2, .1, .28], [.95, 2.75, .25, .23], [1.75, 2.85, .05, .18], [2.5, 3.35, .3, .13], [3.1, 3.4, .75, .08]], air: 46, spread: 1.15 },
      { path: [[-.5, 2.25, .05, .3], [-.85, 3, -.15, .25], [-.6, 3.9, .1, .2], [-1.05, 4.75, -.1, .14], [-.8, 5.5, -.3, .08]], air: 50, spread: 1.15 },
      { path: [[-.1, 2.2, .45, .22], [.05, 2.75, 1, .17], [-.4, 3.2, 1.55, .12], [-.3, 3.9, 1.95, .07]], air: 36, spread: .95 },
      { path: [[.05, 2.25, -.45, .22], [.35, 3, -.85, .17], [.2, 3.7, -1.4, .12], [.7, 4.4, -1.65, .07]], air: 36, spread: 1 },
      { path: [[-.6, 2, -.2, .2], [-1.05, 2.25, -.35, .16], [-1.35, 2.7, -.5, .13]], cut: true }
    ],
    boughs: [{ path: [[-.65, 3.7, .1, .13], [-1.4, 4, .4, .1], [-2.1, 4.6, .3, .06]], air: 34, spread: .95 }, { path: [[1.7, 2.85, .05, .11], [1.9, 3.6, -.4, .09], [2.3, 4.3, -.5, .055]], air: 34, spread: .95 }],
    bole: { knots: [[-.45, 1.55, .35, .2]], holes: [S.ellipsoid([.12, .34, .4], [.1, 1.05, .5]), S.ellipsoid([.1, .16, .3], [-.25, 1.75, .5])] }
  }),
  // The gate: the heart has rotted out from front to back, and one walks through between its legs.
  olive_b: () => {
    const axis = [[0, 0, 0], [1.5, 0, 0], [2.8, .1, 0], [3.4, .15, 0]], way = S.blend(.2, S.ellipsoid([.56, 2.35, 3], [0, .1, 0]), S.ellipsoid([.3, .55, 2.6], [.1, 2.3, 0]));
    return olive({
      seed: 23, h: 2.8, n: 10, turn: .85, fat: 1.4, from: .31, skip: [0, 5], axis, girth: [[-.2, 1.42], [.4, 1.2], [1.4, 1.02], [2.2, .9], [2.9, .98]],
      arms: [
        { path: [[.85, 3.05, .1, .3], [1.6, 3.35, .3, .25], [2.3, 3.2, .15, .2], [3.1, 3.6, .4, .15], [3.8, 4.4, .3, .09]], air: 50, spread: 1.2 },
        { path: [[-.65, 3.1, .15, .3], [-1.3, 3.6, .4, .24], [-2.2, 3.7, .35, .19], [-2.8, 4.4, .6, .13], [-3.6, 4.6, .5, .08]], air: 50, spread: 1.2 },
        { path: [[.45, 3.2, -.55, .26], [.9, 4, -.9, .2], [.6, 4.9, -1.2, .14], [1.2, 5.6, -1.5, .08]], air: 44, spread: 1.15 },
        { path: [[-.3, 3.2, -.6, .24], [-.8, 4.1, -.9, .19], [-.6, 5, -1.3, .13], [-1.3, 5.8, -1.3, .07]], air: 44, spread: 1.15 },
        { path: [[.2, 3.2, .75, .22], [.5, 3.8, 1.3, .17], [.1, 4.4, 1.9, .12], [.5, 5.1, 2.2, .07]], air: 38, spread: 1 }
      ],
      bole: { spread: 1.5, holes: [way], knots: [[-1.05, 1.1, .35, .22], [1.0, 1.75, .3, .2]] }, tint: { core: (x, y, z, ...n) => smooth(.12, .02, way(x, y, z)) * smooth(1, .75, abs(z)) },
      hull: [{ sides: 4, h: 2.75, rings: [0, .5, 1], at: y => [lerp(-.98, -.55, smooth(1.2, 2.7, y)), 0], top: false, reach: .9 }, { sides: 4, h: 2.75, rings: [0, .5, 1], at: y => [lerp(.98, .6, smooth(1.2, 2.7, y)), 0], top: false, reach: .9 }]
    });
  },
  // The one the wind made: everything it has goes one way.
  olive_c: () => olive({
    seed: 37, h: 1.7, n: 8, turn: 1.7, fat: 1.36, girth: [[-.2, 1.02], [.35, .8], [1, .58], [1.8, .62]], axis: [[0, 0, 0], [.6, .12, 0], [1.2, .5, .05], [1.9, .95, .05]],
    arms: [
      { path: [[1.45, 1.95, .1, .32], [2.3, 2.25, .3, .27], [3.1, 2.15, .15, .22], [4, 2.6, .45, .16], [5, 2.55, .4, .09]], air: 50, spread: 1.15, lift: 0 },
      { path: [[1.05, 2.1, -.3, .28], [1.5, 2.9, -.6, .23], [2.4, 3.35, -.75, .18], [3.2, 3.9, -.6, .12], [4.2, 4.1, -.8, .07]], air: 50, spread: 1.15, lift: 0 },
      { path: [[.85, 2.1, .3, .26], [1, 2.85, .55, .21], [1.75, 3.6, .6, .16], [2.6, 4.3, .85, .11], [3.5, 4.6, .75, .06]], air: 46, spread: 1.1, lift: 0 },
      { path: [[.5, 1.85, -.15, .22], [.2, 2.4, -.35, .18], [.3, 2.95, -.4, .15]], cut: true },
      { path: [[1.2, 1.7, .5, .18], [1.7, 1.65, 1.1, .14], [2.4, 1.95, 1.5, .1], [3.2, 1.9, 1.75, .06]], air: 30, spread: .85, lift: 0 }
    ],
    grow: { pull: () => [.5, .02, 0] }, bole: { knots: [[.05, .75, .45, .22]], holes: [S.ellipsoid([.16, .42, .35], [.02, .75, .5])] }, twigs: { rise: .05, angle: [.3, .7] }
  }),
  // The chimney: a shell with the sky in it, black inside. One strand at the back still carries a limb. The door is toward +z.
  olive_d: () => {
    const axis = [[0, 0, 0], [2, .05, -.05], [3.6, .15, -.1]], room = S.blend(.25, S.ellipsoid([.6, 2.4, .6], [0, 1.1, -.02]), S.limb([.05, 2.2, -.05], [.15, 5, -.1], .5, .7)), door = S.blend(.2, S.ellipsoid([.45, 1.95, 1.3], [.04, .35, 1.1]), S.ellipsoid([.2, 1, 1], [.25, 2.2, 1]));
    return olive({
      seed: 52, h: 3.3, n: 11, turn: 1.15, fat: 1.42, from: 0, skip: [0], axis, girth: [[-.2, 1.38], [.4, 1.12], [1.4, .96], [2.6, .9], [3.4, 1]], stubs: { 1: 1.5, 2: 2.35, 3: 2.9, 8: 3.35, 9: 2.6, 10: 1.9 },
      arms: [
        { path: [[-.15, 3.6, -.95, .3], [-.5, 4.4, -1.05, .25], [-.1, 5.3, -.8, .2], [-.55, 6.2, -.9, .14], [-.2, 7, -.7, .08]], air: 80, spread: 1.3 },
        { path: [[-.8, 3.5, -.55, .24], [-1.6, 3.9, -.7, .19], [-2, 4.7, -.4, .14], [-2.8, 5.2, -.5, .07]], air: 44, spread: 1.05 },
        { path: [[.7, 3.5, -.6, .2], [1.25, 3.9, -.75, .17], [1.5, 4.5, -.7, .14]], cut: true }
      ],
      boughs: [{ path: [[-.3, 4.9, -.95, .13], [.6, 5.5, -1.1, .1], [1.3, 6.2, -.9, .06]], air: 40, spread: 1 }],
      bole: { spread: 1.5, holes: [room, door], blend: .13 }, count: [1500, 290], share: [.78, .84, .9], tint: { core: (x, y, z) => smooth(.14, .03, room(x, y, z)), burnt: 1 },
      hull: [{ sides: 6, h: 3, rings: [0, .3, 1] }]
    });
  },
  // The hand: a short palm, five fingers, every one of them bent.
  olive_e: () => olive({
    seed: 64, h: 1.45, n: 10, turn: 1.9, fat: 1.38, girth: [[-.2, 1.42], [.35, 1.14], [.9, .92], [1.5, 1.02]], axis: [[0, 0, 0], [1.5, 0, 0]],
    arms: [
      { path: [[1, 1.75, .1, .3], [1.75, 2.15, .3, .25], [2.05, 3, .15, .2], [1.75, 3.9, .3, .15], [2.1, 4.7, .05, .08]], air: 46, spread: 1.05 },
      { path: [[.35, 1.8, -.85, .28], [.7, 2.5, -1.4, .23], [.55, 3.4, -1.75, .19], [.95, 4.3, -1.6, .13], [.7, 5.1, -1.9, .07]], air: 46, spread: 1.05 },
      { path: [[-.6, 1.8, -.7, .3], [-1.05, 2.6, -1.1, .25], [-.8, 3.7, -1.05, .2], [-1.2, 4.7, -1.2, .14], [-.95, 5.6, -1, .08]], air: 50, spread: 1.1 },
      { path: [[-.95, 1.75, .25, .29], [-1.8, 2.05, .4, .24], [-2.3, 2.85, .55, .19], [-2.05, 3.7, .45, .14], [-2.5, 4.4, .7, .08]], air: 46, spread: 1.05 },
      { path: [[.1, 1.75, .95, .28], [.05, 2.1, 1.75, .23], [.35, 2.95, 2.1, .18], [.05, 3.75, 2, .13], [.3, 4.4, 2.3, .07]], air: 42, spread: 1 }
    ],
    bole: { spread: 1.7, knots: [[.75, .55, .85, .28], [-.8, 1.35, .6, .2], [.3, 1.55, .1, .4]], holes: [S.ellipsoid([.2, .42, .45], [-.3, .62, .95]), S.ellipsoid([.12, .2, .4], [.45, 1.15, .85])] }, cell: .045
  }),
  // The kneeler: it lay down on one elbow long ago and rose again from there. The fire went through on its south side.
  olive_f: () => olive({
    seed: 78, h: 1.6, n: 8, turn: 2.1, fat: 1.38, girth: [[-.2, 1.1], [.35, .86], [1, .62], [1.7, .68]], axis: [[0, .5, 0], [.8, .38, 0], [1.7, .1, 0]],
    arms: [
      { path: [[-.4, 1.95, .05, .33], [-1.15, 2.1, .2, .29], [-2, 1.5, .3, .26], [-2.75, .5, .2, .24], [-3.3, .22, .1, .23], [-3.9, .8, -.1, .19], [-4, 1.8, .1, .15], [-4.5, 2.6, -.1, .08]], air: 50, spread: 1.1 },
      { path: [[.45, 2, -.1, .3], [.95, 2.75, -.25, .25], [.75, 3.6, 0, .2], [1.35, 4.4, -.2, .14], [1.2, 5.1, -.3, .08]], air: 50, spread: 1.15 },
      { path: [[.4, 1.95, .35, .22], [1.1, 2.3, .8, .18], [1.9, 2.4, .7, .14], [2.5, 3.1, 1, .08]], air: 40, spread: 1 },
      { path: [[-.05, 2, -.4, .2], [-.3, 2.8, -.9, .16], [-.1, 3.5, -1.4, .11], [-.6, 4.2, -1.6, .06]], air: 40, spread: 1 }
    ],
    boughs: [{ path: [[-1.2, 2.05, .2, .15], [-1.5, 2.9, .1, .12], [-1.3, 3.7, .35, .06]], air: 36, spread: 1 }, { path: [[-3.4, .4, .1, .12], [-3.2, 1.2, .5, .1], [-3.5, 2, .8, .05]], air: 24, spread: .8 }],
    bole: { knots: [[.75, .6, .4, .24], [-3.2, .2, .1, .3]], holes: [S.ellipsoid([.17, .5, .45], [.5, .75, .6])] }, tint: { burnt: 1 }, count: [1450, 290], share: [.76, .84, .9], hull: [{ reach: 1.3 }]
  }),
  // Filler for the rows: a tree a man planted, and saw die.
  olive_young: () => olive({
    seed: 91, h: 1.15, n: 4, turn: 2.2, fat: 1.15, step: .22, girth: [[-.2, .27], [.3, .19], [1.2, .17]], axis: [[0, 0, 0], [.6, .06, 0], [1.2, -.02, .03]],
    arms: [
      { path: [[.1, 1.35, .05, .1], [.45, 1.85, .2, .075], [.6, 2.4, .1, .045]], air: 26, spread: .8 }, { path: [[-.12, 1.35, 0, .1], [-.5, 1.9, -.1, .075], [-.5, 2.5, -.3, .045]], air: 26, spread: .8 },
      { path: [[0, 1.35, -.1, .09], [.15, 1.95, -.5, .06], [.05, 2.6, -.7, .04]], air: 22, spread: .75 }, { path: [[0, 1.35, .14, .08], [-.15, 1.8, .55, .055], [-.05, 2.3, .85, .035]], air: 22, spread: .75 }
    ],
    weigh: { tip: .009, breaks: 2 }, bole: { r: .07, blend: .06, spread: 2.2 }, cell: .028, count: [330, 90], budget: [980, 300, 66], share: [.66, .8, .9], hooks: { slim: .02, away: .5 }, tint: { rags: .9 }
  }),
  // It went over in the night the water came: roots in the air with the clod still in their fist, the crown broken under it.
  olive_fallen: () => {
    const lay = { at: [-1.75, .92, 0], rot: [0, 0, -1.63] };
    return olive({
      seed: 103, h: 2.3, n: 8, turn: 2.3, fat: 1.38, girth: [[-.4, 1], [.35, .74], [1.1, .56], [1.9, .6], [2.4, .74]], axis: [[0, 0, 0], [1.2, -.05, .05], [2.4, .05, 0]],
      arms: [
        { path: [[-.3, 2.7, .3, .27], [-.85, 3.4, .5, .22], [-.7, 4.2, .9, .16], [-1.4, 4.9, 1, .09]], air: 44, spread: 1 }, { path: [[.3, 2.7, .1, .28], [.45, 3.5, .35, .23], [.3, 4.3, .2, .17], [.5, 5, .4, .1]], air: 40, spread: .9 },
        { path: [[-.05, 2.6, -.5, .24], [-.35, 3.2, -1.1, .19], [.1, 4, -1.5, .14], [-.2, 4.7, -2, .08]], air: 44, spread: 1 }, { path: [[-.55, 2.5, -.2, .2], [-1.2, 2.8, -.35, .16], [-1.55, 3.3, -.3, .13]], cut: true }
      ],
      bole: { spread: 2.1, drop: .5, bottom: -1, extra: [[[.2, .1, .3, .26], [.6, -.25, .7, .2], [1.1, -.35, .9, .1], [1.5, -.2, 1.2, .05]], [[-.3, .1, .2, .26], [-.9, -.3, .4, .19], [-1.4, -.5, .35, .1], [-1.9, -.4, .6, .05]], [[-.1, .1, -.3, .26], [-.35, -.3, -.8, .2], [-.8, -.45, -1.3, .11], [-1, -.7, -1.7, .05]], [[.2, .1, -.2, .24], [.55, -.35, -.6, .17], [.8, -.6, -1.1, .09], [1.1, -.5, -1.5, .05]], [[0, .1, 0, .4], [-.1, -.4, .1, .3], [-.3, -.85, .3, .14]]] },
      count: [1250, 230], budget: [2150, 520, 88], weigh: { breaks: 7 }, shade: null, hull: [{ rings: [0, .25, .7, 1], h: 2.4 }],
      extra: (s, k) => {                              // the clod, and the rootlets it still holds
        if (k === 2) { s.add(lathe([[0, -.85], [1.05, -.4], [.72, .12]], 6), 'bone', { tint: [1.05, .98, .92] }); return; }   // far off: the plate of roots, closed
        const clod = put(warp(lathe([[0, -.62], [.5, -.52], [.8, -.28], [.66, -.06], [.36, .02], [0, .04]], [11, 7, 5][k]), (x, y, z) => { const f = 1 + .3 * noise(x * 2.1, y * 2.1, z * 2.1, 5) + (k ? 0 : .12 * noise(x * 6, y * 6, z * 6, 6)); return [x * f, y * f, z * f]; }, 50), {}); s.add(clod, 'earth', { tint: (x, y, z, nx, ny) => mul(mix([1.15, 1.15, 1.2], [2, 1.98, 2], smooth(-.1, .4, fbm(x * 3, y * 3, z * 3, 8)) * .7), .9) });
        const m = blank(), rnd = rng(9); for (let j = 0; j < [34, 9, 0][k]; j++) { const t = rnd() * TAU, r = rnd.range(.4, 1.1), a = [sin(t) * r * .8, rnd.range(-.45, 0), cos(t) * r * .8], b = add(a, [sin(t) * rnd.range(.2, .7), rnd.range(-.5, -.05), cos(t) * rnd.range(.2, .7)]); spike(m, a, b, k ? .035 : .016, 0, .1, [1, 1, 1], k ? null : [rnd.range(-.1, .1), rnd.range(-.1, .1), rnd.range(-.1, .1)]); } s.add(m, 'bone', { tint: [.7, .62, .56] });
      }
    }).map(s => new Shape().join(s, lay).shade({ rays: 40, reach: 1.5, dark: .22, bias: .04 }));
  },
  // Sawn off by someone who needed the wood more than the oil.
  olive_stump: () => {
    const cut = (x, y, z) => .98 + x * .1 - z * .07 + noise(x * 3, 1, z * 3, 4) * .025 + .55 * smooth(.5, .7, x * .75 - z * .66) * (.7 + .45 * noise(x * 6, 2, z * 6, 9)), hole = S.ellipsoid([.36, 1.1, .3], [.02, 1, .06]);
    return olive({
      seed: 117, h: 1.5, n: 9, turn: 1.1, fat: 1.45, step: .2, girth: [[-.2, 1.2], [.35, .96], [1.1, .84], [1.6, .84]], axis: [[0, 0, 0], [1, .04, 0]], arms: [],
      bole: { spread: 1.7, blend: .14, flutes: .24, rough: .015, sawn: true, holes: [(x, y, z) => cut(x, y, z) - y, hole] },
      tint: { rags: .9, face: cut, core: (x, y, z) => smooth(.1, .02, hole(x, y, z)) }, count: [900, 230], budget: [1010, 270, 60], cell: .04, hull: [{ h: 1, rings: [0, .4, 1], sides: 8 }],
      extra: (s, k) => {                              // shoots that came from its foot, and died too; the saw's pale face with its rings
        const m = blank(), rnd = rng(4); for (let j = 0; j < [14, 6, 3][k]; j++) { const t = j * 2.4 + rnd(), a = [sin(t) * .9, .12, cos(t) * .9], l = rnd.range(.5, 1.3), b = add(a, [sin(t) * l * .3 + rnd.range(-.1, .1), l, cos(t) * l * .3 + rnd.range(-.1, .1)]); spike(m, a, b, [.013, .024, .05][k], 0, .22, [1, 1, 1], k ? null : [sin(t) * .06, -.03, cos(t) * .06]); } s.add(m, 'bone', { tint: [.9, .88, .92] });
      }
    });
  },
  // Struck, and still not out: black, and red in its cracks.
  olive_charred: () => {
    const axis = [[0, 0, 0], [1, .1, 0], [2.6, .3, .1]], room = S.blend(.2, S.ellipsoid([.34, 1.1, .8], [.1, 1, .55]), S.limb([.12, 1.6, .2], [.3, 3.4, .1], .28, .4)), lamp = [.1, .5, .3], hot = (x, y, z) => smooth(.12, .02, room(x, y, z)) * smooth(1.5, .1, dist([x, y, z], lamp));
    const tree = olive({
      seed: 131, h: 2.5, n: 8, turn: 2.2, fat: 1.38, axis, girth: [[-.2, 1.08], [.35, .84], [1.2, .64], [2, .58], [2.6, .66]], stubs: { 1: 2.2, 2: 1.8, 5: 2.9, 6: 2.4 },
      arms: [{ path: [[-.2, 2.8, -.3, .28], [-.75, 3.4, -.4, .22], [-.55, 4.2, -.2, .16], [-1, 4.9, -.35, .09]], air: 24, spread: .9 }, { path: [[.75, 2.7, .1, .26], [1.35, 3, .25, .2], [1.8, 3.6, .1, .15]], cut: true }, { path: [[.3, 2.8, -.35, .2], [.6, 3.5, -.7, .15], [.5, 4.1, -1, .1]], cut: true }],
      weigh: { breaks: 5 }, bole: { holes: [room], flutes: .42 }, count: [1200, 240], budget: [2150, 560, 90], share: [.88, .86, .92], tint: { fire: (x, y, z) => .8 + fbm(x * 2, y, z * 2, 3) * .25 - .5 * smooth(3.6, 4.8, y), rags: 0 }, glow: (x, y, z) => hot(x, y, z) * .5,
      extra: (s, lod, { fine }) => {                   // a crack runs up the grain, jogs, and closes; dull red at its edges, hottest low down
        const m = blank(), n = [15, 8, 3][lod], r2 = rng(140), steps = [7, 3, 2][lod], hit = onto(fine);
        for (let k = 0; k < n; k++) {
          let t = k / n * TAU * 3.3 + r2.range(-.3, .3), y = r2.range(.12, .7) + (k % 3 === 0 ? .7 : 0); const pts = [], wide = r2.range(.012, .024) * [1, 1.8, 3.2][lod], tall = r2.range(.4, .95);
          for (let j = 0; j <= steps; j++) { const [cx, cz] = along(axis, y), o = [sin(t), 0, cos(t)], p = hit([cx, y, cz], o); if (p && room(...p) > .08 && (!pts.length || dist(p, pts[pts.length - 1].p) < .42)) pts.push({ p: add(p, o, .012), o }); y += tall / steps * r2.range(.6, 1.4); t += .75 * tall / steps + r2.range(-.09, .09); }
          const rows = pts.length, wideAt = pts.map((q, j) => j === 0 || j === rows - 1 ? .06 : r2.range(.45, 1.5)), across = lod ? [-1, 1] : [-1, 0, 1], base = m.p.length / 3;
          pts.forEach((q, j) => { const side = [q.o[2], 0, -q.o[0]], fade = 1 - .5 * j / rows; for (const g of across) { const core = lod ? .6 : g === 0 ? 1 : 0; vert(m, add(add(q.p, side, g * wide * wideAt[j]), q.o, core * .004), q.o, g * wide, j * .1, [...mix([.8, .09, .02], [1.95, .5, .08], core), lerp(.2, .62, core) * fade], 0); } });
          for (let j = 0; j < rows - 1; j++) for (let g = 0; g < across.length - 1; g++) { const v = base + j * across.length + g, u = v + across.length; m.i.push(v, v + 1, u, v + 1, u + 1, u); }
        }
        s.add(m, 'straw');
        if (lod < 2) s.add(put(sheet((u, v) => { const a = u * TAU, r = v * .34; return [lamp[0] + sin(a) * r, .05 + (1 - v) * .1 + noise(u * 9, v * 5, 1, 3) * .04, lamp[2] + cos(a) * r]; }, [9, 5][lod], 2, { double: true }), {}), 'earth', { tint: (x, y, z) => mix([.5, .1, .04], [2, .6, .12], smooth(-.1, .4, noise(x * 14, 2, z * 14, 5))), glow: (x, y, z) => .3 + .35 * smooth(-.1, .4, noise(x * 14, 2, z * 14, 5)) });
      }
    });
    return tree;
  },
  fig_giant: () => fig(),

  /* ---------- what the keepers built ---------- */
  // Six metres of piled stones, 1 m high; the wall runs along x, its ends meet the next one's.
  orchard_wall: () => lods(l => drywall({ x0: -3.02, x1: 3.02, seed: 3, l, high: x => .96 + .07 * noise(x * 1.1, 1, 1, 3) * smooth(3, 2.2, abs(x)) - .16 * smooth(.5, .1, abs(x - 1.1)), ground: 5 })),
  // Its end: 2 m that joins a wall at -x and stops at +x in one great upright stone.
  orchard_wall_end: () => lods(l => drywall({ x0: -1.02, x1: .86, seed: 8, l, high: x => .96 - .05 * smooth(-.6, .4, x), ground: 4, more: s => s.add(stoneBlock(.5, 1.42, .66, 4, .07, l), 'stone', { at: [.98, -.06, 0], rot: [.03, .1, -.05], tint: LIME(4) }) })),
  // Its gap: 6 m, fallen in the middle. One steps over what is left there.
  orchard_wall_gap: () => lods(l => drywall({ x0: -3.02, x1: 3.02, seed: 12, l, high: x => { const d = abs(x + .1 + .25 * noise(x * 2, 3, 1, 5)); return .96 * smooth(.95, 2.1, d) ** .7 + .05; }, ground: 26, spill: 1.5 })),
  olive_press: () => lods(press),
  olive_baskets: () => lods(baskets),
  orchard_ladder: () => lods(ladder),
  orchard_shed: () => lods(hut),
  beehives_clay: () => lods(hives),
  ash_heap: () => lods(ashes),
  olive_roots: () => lods(roots),
  thorn_bush: () => lods(thorns),
  dead_reeds: () => lods(reeds),
  vine_trellis: () => lods(vine),

  /* ---------- cloth ---------- */
  hang_shroud: () => shroud(),
  hang_bells: () => lods(bells),
  hang_hand: () => hand(),
  line_shrouds_6: () => lods(line6),
  sheet_wall: () => lods(wallSheet),
  banner_wall: () => lods(l => banner(l, false)),
  banner_pole: () => lods(l => banner(l, true)),
  tent_pilgrim: () => lods(tent),
  tent_collapsed: () => lods(fallenTent),
  bedding_rolls: () => lods(bedding),
  canopy_poles: () => lods(canopy),
  veil_gate: () => lods(veil),
  cloth_bundles: () => lods(bundles),
  prayer_mat: () => lods(mat)
};


// Finds the skin of a mesh from outside: (centre, direction) -> the point, or null.
function onto(mesh) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(mesh.p, 3)); g.setIndex(mesh.i.slice());
  const bvh = new BVH.MeshBVH(g), ray = new THREE.Ray(); return (c, o) => { ray.origin.set(c[0] + o[0] * 2, c[1], c[2] + o[2] * 2); ray.direction.set(-o[0], 0, -o[2]); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h && h.distance < 2 ? [h.point.x, h.point.y, h.point.z] : null; };
}
// The sacred fig: a trunk that is thirty roots grown into one, limbs that run out level, and from them more roots let down to
// the ground, some thick as a man: one walks between them as through a hall. PILLARS: [x, z, radius], solid in its row.
export const PILLARS = [[3.4, 2.6, .3], [4.9, -1.2, .34], [2.6, -4.4, .28], [-2.9, -3.9, .33], [-5.2, -.7, .3], [-3.6, 3.7, .36], [.4, 5.6, .28], [6.9, 2.9, .24], [7.3, -3.4, .22], [-7.4, 2.8, .24], [-6.6, -4.6, .22], [-.4, -7.2, .25]];
function fig() {
  const seed = 211, axis = [[0, 0, 0], [3, .1, .1], [6, .2, 0]], h = 4.6;
  const arms = [
    { path: [[1.4, 5.1, .7, .62], [3.3, 6, 2.4, .5], [5.2, 5.9, 2.7, .4], [7, 6.6, 3, .28], [8.8, 7.4, 3.2, .14]], air: 60, spread: 2.2 }, { path: [[1.6, 5, -.5, .6], [3.4, 5.7, -1.1, .5], [5.1, 6.2, -1.4, .38], [7.3, 6.3, -3.3, .27], [8.9, 7.2, -4, .13]], air: 60, spread: 2.2 },
    { path: [[.7, 5.1, -1.5, .56], [2.4, 6.3, -4.2, .42], [2.8, 6.6, -6, .3], [3.9, 7.7, -7.4, .15]], air: 54, spread: 2 }, { path: [[-.7, 5.1, -1.4, .58], [-2.8, 5.9, -3.8, .46], [-4.6, 6.7, -4.3, .34], [-6.6, 6.4, -4.7, .25], [-8.2, 7.4, -5.6, .12]], air: 60, spread: 2.1 },
    { path: [[-1.4, 5, 0, .6], [-3.2, 6.1, -.4, .5], [-5.2, 5.9, -.6, .39], [-7.2, 6.8, -.2, .26], [-9, 7.4, -.8, .13]], air: 60, spread: 2.2 }, { path: [[-.9, 5, 1.2, .58], [-3.4, 5.8, 3.5, .45], [-5.4, 6.4, 3.3, .33], [-7.4, 6.2, 2.9, .24], [-9, 7, 4, .12]], air: 60, spread: 2.1 },
    { path: [[.2, 5.1, 1.6, .55], [.5, 6.2, 3.7, .44], [.4, 6, 5.5, .33], [.9, 7, 7.3, .2], [.5, 8, 8.8, .1]], air: 54, spread: 2 },
    { path: [[.5, 5.4, .2, .66], [1.1, 7.2, .5, .52], [.7, 9, .2, .38], [1.8, 10.6, .6, .24], [1.7, 12, .3, .12]], air: 80, spread: 2.4 }, { path: [[-.4, 5.4, -.2, .62], [-1.5, 7.1, -.6, .48], [-1.3, 8.9, -1, .35], [-2.7, 10.4, -.7, .22], [-2.8, 11.7, -1.1, .11]], air: 80, spread: 2.4 }
  ];
  const strands = wring({ seed, h, n: 15, turn: 1.1, fat: 1.75, girth: [[-.2, 2.7], [.8, 2.15], [2.2, 1.7], [3.6, 1.6], [5, 1.9]], axis, arms, step: .5, wild: .3, bareArm: .8 });
  const boughs = [
    [[2.6, 5.7, 1.7, .3], [2.9, 7.4, 2.6, .24], [4.2, 9, 2.7, .15], [4.4, 10.2, 3.4, .08]], [[-2.6, 5.8, 2.7, .3], [-2.9, 7.6, 3.4, .22], [-2.4, 9.2, 4.6, .13]], [[3.4, 5.7, -1.1, .3], [4, 7.4, -1.9, .22], [5.2, 8.9, -2, .12]],
    [[-3.2, 6.1, -.4, .3], [-4.3, 7.7, -1.1, .22], [-4.6, 9.3, -.6, .12]], [[.8, 6.9, 0, .32], [2.2, 8.6, -1.7, .24], [2.3, 10.2, -3, .13]], [[-1.4, 7.6, -.6, .3], [-1.6, 9, 1, .22], [-1.1, 10.8, 2.1, .12]], [[-2.4, 5.7, -3.3, .26], [-2, 7.5, -4.9, .18], [-2.6, 9, -5.8, .09]]
  ].map(path => ({ path, air: 50, spread: 1.9 }));
  // each pillar comes down from the limb above it, a little aslant, with a thinner one wound round it
  const up = [5.9, 6, 6.2, 5.9, 5.8, 5.8, 5.9, 6.4, 6.2, 6.1, 6.3, 6.5], rnd = rng(77), leans = [], drops = PILLARS.flatMap(([x, z, r], k) => {
    const lean = leans[k] = [rnd.range(-.5, .5), rnd.range(-.5, .5)], t0 = rnd() * TAU, turn = rnd.range(2.2, 4) * (k % 2 ? 1 : -1), many = k < 8 ? 3 : 2, open = k % 3 === 0 ? 2.4 : 1;
    return Array.from({ length: many }, (_, j) => { const q = r * [.72, .56, .44][j], own = t0 + j * TAU / many, path = [[1, 1.5, .7], [.86, .9, .85], [.7, .55 * open, .8], [.5, .8 * open, .95], [.3, .55, .85], [.12, .9, 1.15], [-.03, 2, 1.1]].map(([f, d, g]) => { const t = own + turn * (1 - f), a = q * d * (many > 1 ? 1 : .3) + (f === 1 ? .15 : 0); return [x + lean[0] * f * f + sin(t) * a, f * up[k], z + lean[1] * f * f + cos(t) * a, q * g]; }); return { path, bare: 99, cut: true, step: .55 }; });
  });
  const clouds = [], cloud = a => { const n = a.path.length, e = a.path[n - 1], d = norm(sub(e, a.path[n - 2])), s = a.spread; clouds.push({ c: add(add(e, d, s * .5), [0, s * .12, 0]), r: [s * 1.1, s * .75, s * 1.1], n: a.air }); }; [...arms, ...boughs].forEach(cloud);
  const N = weigh(grow({ seed, guides: [...strands.map(s => s.guide), ...boughs.map(b => ({ bare: .8, ...b })), ...drops], clouds, step: .5, near: 3.6, kill: .8, gnarl: .3, most: 2600 }), { seed, tip: .022, e: 1.75, breaks: 9, from: [.05, .2] });
  const B = bole(N, { seed, strands, axis, r: .3, upto: 7.4, spread: 1.9, flutes: .34, blend: .2, rough: .05, shoulder: 1.6 }), L = B.limbs, T = sprays(L, { seed, every: .5, size: [.5, 1.3], thin: .08, r: .018 }), fine = B.mesh(2700, .1, { error: .03 }), tint = woodTint({ seed, field: B.field, rags: .35, top: 14 }), plain = woodTint({ seed, rags: .3, top: 14 });
  if (process.env.TELL) console.log('  hooks', JSON.stringify(hooks(L, { slim: .08, thick: .5, away: 2.6, low: 3, high: 7, gap: 1.8, most: 14 })));
  return lods(lod => dress(L, T, { lod, h, skip: (l, k) => k === 2 && !l.order && hypot(l.pts[0].p[0], l.pts[0].p[2]) > 3.3, budget: [8600, 2250, 330][lod], share: [.74, .84, .93][lod], seed, tint: plain, levels: scaled(1.9).map((V, k) => k === 2 ? { ...V, points: r => r > .3 ? 4 : r > .12 ? 3 : 2 } : V), shade: { reach: 3, bias: .07 }, extra: (s, k) => {
    s.add(k < 2 ? k ? B.mesh(620, .1, { error: .06 }) : fine : hull(fine, { h: 4.8, axis, sides: 7, rings: [0, .12, .5, 1], reach: 3.6 }), 'bone', { tint: k < 2 ? tint : (...v) => mul(plain(...v), .75) });
    // Far off each pillar is one plain shaft: without them the tree is not itself.
    if (k === 2) PILLARS.forEach(([x, z, r], j) => s.add(tube([[x, -.05, z, r * 1.15], [x + leans[j][0], up[j] + .15, z + leans[j][1], r * 1.3]], 3, { cap: false }), 'bone', { tint: plain }));
    // what never reached the ground: beards of thin root under the limbs
    const m = blank(), r2 = rng(5), under = []; L.forEach(l => l.pts.forEach(q => { if (q.r > .1 && q.r < .42 && q.p[1] > 4.8 && q.p[1] < 9 && hypot(q.p[0], q.p[2]) > 2.4) under.push(q); }));
    for (let j = 0; j < [70, 26, 0][k]; j++) { const q = under[Math.floor(r2() * under.length)], a = add(q.p, [r2.range(-.6, .6) * q.r, -q.r * .5, r2.range(-.6, .6) * q.r]), l = r2.range(.7, 2.6); spike(m, a, add(a, [r2.range(-.12, .12), -l, r2.range(-.12, .12)]), [.02, .036][k], 0, .4 * l / 2.6, [1, 1, 1], k ? null : [r2.range(-.08, .08), 0, r2.range(-.08, .08)]); }
    if (m.i.length) s.add(m, 'bone', { tint: [.95, .9, .86] });
  } }));
}


/* ---------------------------------------------------------------- stone, wood and clay */
const flip = m => ({ ...m, i: m.i.map((_, k) => m.i[k - k % 3 + [0, 2, 1][k % 3]]), n: m.n.map(v => -v) });
const joined = list => { const o = blank(); for (const m of list) { const b = o.p.length / 3, n = m.p.length / 3; o.p.push(...m.p); o.n.push(...m.n); o.uv.push(...m.uv); o.c.push(...(m.c && m.c.length ? m.c : new Array(n).fill([1, 1, 1, 0]).flat())); o.w.push(...(m.w && m.w.length ? m.w : new Array(n).fill(0))); for (const v of m.i) o.i.push(v + b); } return o; };
const dyed = (m, c) => ({ ...m, c: Array.from({ length: m.p.length / 3 }, () => [...c, 0]).flat() });
// Field stone: warm grey limestone, ochre where water ran, salt on its tops and round its foot.
const LIME = (seed = 1, { salt = 1, k = 1 } = {}) => (x, y, z, nx, ny, nz) => {
  const a = fbm(x * 1.4, y * 1.4, z * 1.4, seed, 3), b = fbm(x * 6, y * 6, z * 6, seed + 5, 2); let c = mix([1.52, 1.5, 1.52], [1, 1, 1.05], smooth(-.15, .45, a));
  c = mix(c, [1, .86, .74], .5 * smooth(.12, .5, fbm(x * 2.5, y * 1.2, z * 2.5, seed + 9, 2))); c = mix(c, [1.95, 1.95, 2], salt * clamp(.75 * smooth(.6, .95, ny) * smooth(-.3, .2, b) + .6 * smooth(.32, .04, y + a * .2))); return mul(c, k * (1 + b * .3));
};
// One loose stone, foot at y = 0.
function stoneBlock(w, h, d, seed, bevel, l) {
  if (l === 2) return box(w * .95, h, d * .95); const m = l ? box(w, h, d) : split(box(w, h, d, bevel), max(w, h, d) * (w > .75 || h > .75 ? .62 : 1.2)), f = 1.6 / min(w, h, d);
  return warp(m, (x, y, z) => { const a = noise(x * f * .5, y * f * .5, z * f * .5, seed), b = noise(x * f * .5 + 9, y * f * .5, z * f * .5, seed + 1), c = noise(x * f * .5, y * f * .5 + 9, z * f * .5, seed + 2); return [x * (1 + a * .13), y * (1 + b * .1), z * (1 + c * .13)]; }, l ? 30 : 48);
}
// The face of a laid stone: a ring deep in the joint, a ring round its worn front, the front. at(u, v, d) puts it on its wall.
function facet(m, at, u0, u1, v0, v1, out, rnd, l, tone, wide = 1) {
  const n = l ? 4 : 6, cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, j = () => rnd.range(-.14, .14);
  // six corners: a block with two of its corners gone
  const cut = rnd() < .5, P = l ? [[-1, -1], [1, -1], [1, 1], [-1, 1]] : cut ? [[-1, -.9], [.6, -1], [1, -.45], [1, .95], [-.55, 1], [-1, .5]] : [[-.6, -1], [1, -.95], [1, .5], [.6, 1], [-1, .95], [-1, -.4]], q = P.map(([a, b]) => [a * (1 + j() * .5), b * (1 + j() * .5)]), tip = [j(), j()], base = [], front = [], o = out * rnd.range(.7, 1.25);
  const add1 = (u, v, d, c) => vert(m, at(u, v, d), [0, 0, 1], u * wide + d + cv * 3, v + d, mul([1, 1, 1], c), 0);
  if (!l) q.forEach(([a, b]) => base.push(add1(cu + a * hu, cv + b * hv, 0, tone * .42))); q.forEach(([a, b], k) => front.push(add1(cu + a * hu * (l ? .95 : .8), cv + b * hv * (l ? .94 : .76), o * (1 + j()), tone)));
  if (!l) for (let k = 0; k < n; k++) { const e = (k + 1) % n; m.i.push(base[k], base[e], front[e], base[k], front[e], front[k]); }
  for (let k = 2; k < n; k++) m.i.push(front[0], front[k - 1], front[k]);
}
// A wall of piled stones along x. high(x): its height there; ground: stones that rolled off it, spill: how far
function drywall({ x0, x1, seed, l, high, ground = 0, spill = .9, more }) {
  const rnd = rng(seed), s = new Shape(), m = blank(), hz = y => .37 - .08 * y;
  for (const side of [1, -1]) {
    const at = (u, v, d) => [side * u, v, side * (hz(v) - .1 + d)]; let y = 0;
    for (let row = 0; row < 5; row++) {
      const h = rnd.range(.215, .29), [a, b] = side > 0 ? [x0, x1] : [-x1, -x0]; let x = a + (row ? -rnd.range(0, .2) : 0);
      while (x < b - .02) { const w = rnd.range(.34, .72), u1 = b - x - w < .2 ? b : x + w, mid = (max(a, x) + u1) / 2, top = high(side * mid) - .1, up = min(y + h + rnd.range(-.02, .02), top); if (up - y > .08) facet(m, at, max(a, x) + .008, u1 - .008, y + .006 - (row ? 0 : .03), up - .006, .13, rnd, l, rnd.range(.74, 1.2)); x = u1; } y += h;
    }
  }
  const T = LIME(seed); if (l < 2) s.add(normals(m, 62), 'stone', { tint: T });
  // the dark heart between the stones, or, far off, the whole wall
  const steps = [20, 12, 6][l], in0 = l === 2 ? .02 : .1, core = blank(), rows = []; for (let k = 0; k <= steps; k++) { const x = lerp(x0, x1, k / steps), h = max(.02, high(x) - (l === 2 ? 0 : .09)); rows.push([[x, -.02, hz(0) - in0], [x, h, hz(h) - in0], [x, h, -hz(h) + in0], [x, -.02, -hz(0) + in0]]); }
  for (let k = 0; k < steps; k++) for (let j = 0; j < 3; j++) face(core, [rows[k][j], rows[k + 1][j], rows[k + 1][j + 1], rows[k][j + 1]]);
  face(core, [rows[0][0], rows[0][1], rows[0][2], rows[0][3]]); face(core, [rows[steps][3], rows[steps][2], rows[steps][1], rows[steps][0]]); s.add({ ...core, c: undefined, w: undefined }, 'stone', { tint: l === 2 ? (...q) => mul(T(...q), .86) : l ? [.6, .55, .5] : [.34, .31, .28] });
  // the cap: broad stones laid across, one here and there gone
  const caps = []; let x = x0 + .01; while (x < x1 - .05) { const w = min(rnd.range(.32, .68), x1 - x), h = high(x + w / 2), t = rnd.range(.12, .19), tone = rnd.range(.85, 1.2); if (h > .45 && rnd() > .07 && l < 2) caps.push(dyed(put(stoneBlock(w - .015, t, rnd.range(.6, .74), seed + x * 9, .035, l), { at: [x + w / 2, h - .11, rnd.range(-.03, .03)], rot: [rnd.range(-.05, .05), rnd.range(-.08, .08), rnd.range(-.06, .06)] }), [tone, tone, tone])); x += w; }
  for (let k = 0; k < ground * [1, .6, .25][l]; k++) { const w = rnd.range(.16, .46), u = (rnd() + rnd() - 1) * spill, side = rnd() < .5 ? -1 : 1, tone = rnd.range(.8, 1.15); caps.push(dyed(put(stoneBlock(w, w * rnd.range(.45, .75), w * rnd.range(.7, 1), seed + k * 3, .04, max(l, 1) === 1 && w > .3 && !l ? 0 : 1), { at: [clamp(u, x0 + .3, x1 - .3), -.04, spill > 1 ? (rnd() * 2 - 1) * 1.1 : side * rnd.range(.45, .85)], rot: [rnd.range(-.2, .2), rnd() * 6, rnd.range(-.2, .2)] }), [tone, tone, tone])); }
  if (caps.length) s.add(joined(caps), 'stone', { tint: LIME(seed + 2) }); if (more) more(s);
  return s.shade({ rays: 40, reach: .7, dark: .16 });
}
// The keepers' hut, as such huts are built where stone is all there is: no mortar, no beam, two drums and a cap, each ring of
// stones leaning on the one below until they meet. Door toward +z, 1.1 m clear, 2.1 m high; inside, room for four.
function hut(l) {
  const s = new Shape(), rnd = rng(41), m = blank(), R = y => y < 2.42 ? 2.6 - .1 * y : 1.98 - .12 * (y - 2.42), T = LIME(12), seg = [20, 14, 8][l], door = .29;
  const ring = (y0, y1, a0, a1, wide) => { let a = a0; const at = (u, v, d) => { const r = R((y0 + y1) / 2) - .12 + d - (v - (y0 + y1) / 2) * .1; return [sin(u) * r, v, cos(u) * r]; }; while (a < a1 - .01) { const w = rnd.range(...wide) / R(y0), b = a1 - a - w < .12 ? a1 : a + w; if (l < 2) facet(m, at, a + .004, b - .004, y0 + .006, y1 - .006, .15, rnd, l, rnd.range(.74, 1.18), 2.3); a = b; } };
  let y = -.04; const courses = [.36, .34, .36, .33, .36, .35, .36]; for (const h of courses) { const top = y + h; y < 2.05 ? ring(y, top, door, TAU - door, [.42, .86]) : ring(y, top, .14, TAU + .14, [.42, .86]); y = top; }
  for (const h of [.33, .32, .3]) { ring(y, y + h, rnd(), 0, [.4, .8]); const a = rnd(); ring(y, y + h, a, a + TAU, [.4, .78]); y += h; }
  if (l < 2) s.add(normals(m, 62), 'stone', { tint: T });
  const deep = l === 2 ? 0 : .12, dark = l === 2 ? (...q) => mul(T(...q), .95) : l ? [.62, .57, .51] : [.33, .3, .27], outer = p => p.map(([r, h]) => [r - deep, h]);
  s.add(lathe(outer([[2.6, -.04], [2.39, 2.1]]), seg, { from: door, sweep: TAU - 2 * door }), 'stone', { tint: dark }); s.add(lathe(outer([[2.39, 2.1], [2.36, 2.42], [1.96, 2.44], [1.86, 3.36]]), seg), 'stone', { tint: dark });
  // the ledge and the cap: flat stones, salt lying on them
  s.add(warp(lathe([[2.4, 2.38], [2.44, 2.46], [1.9, 2.52]], seg * (l ? 1 : 1.4) | 0), (x, yy, z) => [x * (1 + .012 * noise(x * 3, yy, z * 3, 6)), yy + .035 * noise(x * 3, 1, z * 3, 7), z * (1 + .012 * noise(x * 3, yy, z * 3, 6))], 30), 'stone', { tint: LIME(14) });
  s.add(warp(lathe([[1.8, 3.28], [1.92, 3.4], [1.86, 3.5], [1.3, 3.78], [.6, 3.98], [.5, 4.02], [.42, 4.2], [0, 4.24]], seg), (x, yy, z) => { const k = 1 + .05 * noise(x * 2.4, yy * 2, z * 2.4, 9); return [x * k, yy + .05 * noise(x * 2, 5, z * 2, 9), z * k]; }, 28), 'stone', { tint: LIME(15) });
  // jambs, and the great stone over the door
  const block = (w, h, d, at, seed, rot = [0, 0, 0]) => s.add(stoneBlock(w, h, d, seed, .05, l), 'stone', { at, rot, tint: LIME(seed) });
  for (const f of [-1, 1]) for (const [k, h] of (l === 2 ? [[0, 2.1]] : [[0, .72], [.72, .62], [1.34, .76]])) block(.5 + .06 * noise(k * 5, f, 1, 3), h - .01, 1.2, [f * .81, k - (k ? 0 : .03), 1.98], 20 + k * 7 + f, [0, f * .03, 0]);
  block(2.15, .36, 1.22, [0, 2.09, 1.98], 33, [0, .02, .012]);
  // inside: stones that lean in ring upon ring, sooted by a hundred winters; a hole at the top for the smoke
  const inner = p => flip(warp(lathe(p, l ? 9 : 14, { ...(p[0][1] < 1 ? { from: .47, sweep: TAU - .94 } : {}), hard: 20 }), (x, yy, z) => { const k = 1 + .035 * noise(x * 3, yy * 3, z * 3, 2); return [x * k, yy, z * k]; }, 24)), soot = (x, yy, z, ...q) => mix(mul(LIME(9)(x, yy, z, ...q), .8), [.2, .18, .17], smooth(1, 3, yy) * .85);
  if (l < 2) { s.add(inner([[1.58, -.03], [1.52, .7], [1.5, 1.4], [1.38, 2.12], [1.46, 2.24]]), 'stone', { tint: soot }); s.add(inner([[1.38, 2.12], [1.12, 2.5], [.95, 2.52], [.7, 2.9], [.52, 2.92], [.2, 3.2], [0, 3.2]]), 'stone', { tint: soot }); s.add(box(.7, .42, .4, .04), 'stone', { at: [-1, -.02, -.85], rot: [0, .85, 0], tint: LIME(6, { k: .8 }) }); }
  else s.add(put(box(1.1, 2.1, .1), { at: [0, 0, 1.9] }), 'stone', { tint: [.1, .09, .08] });
  // the way up to the roof, where figs were dried: slabs left standing out of the wall
  if (l < 2) for (let k = 0; k < 6; k++) { const a = 1.25 + k * .27, h = .42 + k * .36, r = R(h) + .16; s.add(stoneBlock(.42, .13, .66, 50 + k, .03, l), 'stone', { at: [sin(a) * r, h, cos(a) * r], rot: [.03, a, 0], tint: LIME(50 + k) }); }
  for (let k = 0; k < [7, 4, 0][l]; k++) { const a = rnd.range(.6, 5.6), w = rnd.range(.2, .42); s.add(stoneBlock(w, w * .6, w * .8, 70 + k, .04, 1), 'stone', { at: [sin(a) * rnd.range(2.75, 3), -.04, cos(a) * rnd.range(2.75, 3)], rot: [.1, a * 3, .1], tint: LIME(70 + k) }); }
  return s.shade({ rays: 44, reach: 1.4, dark: .13 });
}
// The mill and the press's last load: a wheel of stone leaning in its basin, its axle snapped, a pile of mats with a weight on it.
function press(l) {
  const s = new Shape(), seg = [22, 13, 8][l], T = LIME(21), oil = (x, y, z, ...n) => { const r = hypot(x + .35, z); return mix(T(x, y, z, ...n), [.42, .33, .24], .75 * smooth(.95, .8, r) * smooth(.45, .6, y) * smooth(-.4, .3, fbm(x * 3, y * 3, z * 3, 5, 2) + .15)); };
  const basin = lathe(l === 2 ? [[.98, -.03], [1.06, .72], [.88, .7], [.8, .52], [0, .5]] : [[1.02, -.03], [.98, .16], [.93, .22], [.95, .52], [1.06, .58], [1.07, .72], [1.03, .76], [.92, .75], [.84, .56], [.4, .5], [.3, .56], [.27, .72], [0, .73]], seg);
  s.add(warp(basin, (x, y, z) => { const a = Math.atan2(x, z), k = 1 + .014 * noise(x * 3, y * 3, z * 3, 3), chip = y > .5 && hypot(x, z) > .85 ? .16 * smooth(.45, .1, abs(a - 1.9)) + .07 * smooth(.2, .02, abs(a + 1)) : 0; return [x * k * (1 - chip * .4) - .35, y - chip, z * k * (1 - chip * .4)]; }, 34), 'stone', { tint: oil });
  // the wheel: a dressed rim, a square eye; it stands on its edge in the trough
  const wheel = lathe(l === 2 ? [[0, -.18], [.6, -.18], [.62, .18], [0, .18]] : [[0, -.1], [.12, -.1], [.13, -.19], [.56, -.19], [.62, -.14], [.63, .13], [.57, .19], [.13, .19], [.12, .1], [0, .1]], seg), W = { at: [-.32, 1.1, .62], rot: [0, .2, 1.36] };
  s.add(put(warp(wheel, (x, y, z) => { const a = Math.atan2(x, z), k = 1 + .02 * noise(x * 4, y * 4, z * 4, 8) - .1 * smooth(.35, .1, abs(a - .6)) * smooth(.4, .6, hypot(x, z)); return [x * k, y, z * k]; }, 34), {}), 'stone', { ...W, rot: [1.36, .35, 0], tint: (x, y, z, ...n) => mix(T(x, y, z, ...n), [.4, .32, .25], .6 * smooth(1, .6, y)) });
  const wood = woodTint({ seed: 5, rags: .3 }), pole = (a, b, r, k = 6) => { const o = blank(); skin(o, null, [0, .4, .75, 1].map(f => ({ p: add(mix(a, b, f), [0, -.03 * sin(f * PI), .02 * sin(f * 5)]), r: r * (1 - f * .2), w: 0 })), { sides: () => [k, 4, 3][l], end: 'break', rnd: rng(3), grain: .4 }); s.add(o, 'bone', { tint: wood }); };
  pole([-.3, 1.12, .2], [.72, .02, 1.42], .07);                    // the axle, slid out of the eye and down to the ground
  // round mats of rush that held the crushed olives, thirteen of them, squeezed flat; the weight has slid
  const pile = [], n = [9, 5, 1][l]; pile.push([0, 0]); for (let k = 0; k < n; k++) { const y0 = k / n * .74, h = .74 / n; pile.push([.36, y0 + h * .08], [.39, y0 + h * .5], [.36, y0 + h * .92]); } pile.push([0, .76]);
  s.add(warp(lathe(l === 2 ? [[.4, 0], [.37, .74], [0, .76]] : pile, [14, 9, 6][l], { hard: 25 }), (x, y, z) => [x * (1 + .05 * noise(1, y * 5, 1, 4)) + .05 * sin(y * 5) + 1.16, y - .03 * x * y, z * (1 + .05 * noise(1, y * 5, 3, 4)) + .035 * sin(y * 8 + 1) - .42], 25), 'straw', { tint: (x, y, z) => { const f = fbm(x * 5, y * 9, z * 5, 3, 2); return mul(mix([1.1, 1.08, 1.4], [.42, .36, .4], smooth(-.2, .5, f)), .55 + .6 * abs(sin(y * 38))); } });
  s.add(stoneBlock(.62, .3, .56, 61, .05, l), 'stone', { at: [1.2, .72, -.4], rot: [.05, .4, -.1], tint: LIME(61) });
  if (l < 2) { s.add(stoneBlock(.5, .34, .42, 62, .05, l), 'stone', { at: [.98, -.03, .5], rot: [0, 1.1, .05], tint: LIME(62) }); }
  return s.shade({ rays: 44, reach: .9, dark: .16 });
}
// A basket: woven, so its wall is a ripple of straw. h high, r wide at the rim.
function basket(r, h, l, { seed = 1, lid = false, full = false } = {}) {
  const seg = [14, 8, 5][l], rows = [6, 2, 1][l], m = blank(), rad = f => r * (.72 + .3 * Math.sqrt(f)) * (1 + .03 * sin(f * 9 + seed)), wall = (inward) => {
    const base = m.p.length / 3; for (let j = 0; j <= rows; j++) for (let k = 0; k <= seg; k++) { const f = j / rows, a = k / seg * TAU, q = rad(f) - (inward ? .018 : 0) + (l ? 0 : ((j + k % seg) % 2 ? 1 : -1) * .008), o = [sin(a), 0, cos(a)]; vert(m, [o[0] * q, f * h + (l ? 0 : .008 * sin(k * 2.7 + seed)), o[2] * q * .97], mul(o, inward ? -1 : 1), f * h * 1.4, a * r * .9, mul([1, 1, 1], inward ? .55 : 1), 0); }
    for (let j = 0; j < rows; j++) for (let k = 0; k < seg; k++) { const a = base + j * (seg + 1) + k, b = a + seg + 1; inward ? m.i.push(a, b, a + 1, a + 1, b, b + 1) : m.i.push(a, a + 1, b, a + 1, b + 1, b); }
  }; wall(false); if (l < 2 && !lid && !full) wall(true);
  const y = lid ? h * .97 : .03, c = vert(m, [0, y, 0], [0, 1, 0], 0, 0, mul([1, 1, 1], lid ? .9 : .3), 0), o = m.p.length / 3; for (let k = 0; k <= seg; k++) { const a = k / seg * TAU, q = rad(lid ? 1 : .05) - .01; vert(m, [sin(a) * q, y, cos(a) * q], [0, 1, 0], sin(a) * q, cos(a) * q, mul([1, 1, 1], lid ? .9 : .4), 0); } for (let k = 0; k < seg; k++) m.i.push(c, o + k, o + k + 1);
  const out = [normals(m, l ? 40 : 30)]; if (l < 2) { const pts = []; for (let k = 0; k <= seg; k++) { const a = k / seg * TAU; pts.push([sin(a) * rad(1), h, cos(a) * rad(1) * .97, .02]); } out.push(tube(pts, l ? 3 : 4, { cap: false })); }
  if (!l && !lid) for (const f of [-1, 1]) out.push(tube([[-.07, h, f * r, .013], [-.05, h + .07, f * r, .013], [.05, h + .07, f * r, .013], [.07, h, f * r, .013]], 3, { cap: false }));
  return joined(out);
}
const RUSH = (seed, k = 1) => (x, y, z) => { const f = fbm(x * 4, y * 4, z * 4, seed, 3); return mul(mix([1.5, 1.54, 1.98], [.85, .8, .94], smooth(-.15, .45, f)), k * (.72 + .5 * smooth(0, .4, y))); };
function baskets(l) {
  const s = new Shape(), B = (r, h, o, at) => s.add(basket(r, h, l, o), 'straw', { ...at, tint: RUSH(o.seed) });
  B(.34, .42, { seed: 1, full: true }, { at: [-.36, 0, .05] }); B(.33, .4, { seed: 2, full: true }, { at: [-.34, .2, .04], rot: [.05, 1, -.05] }); B(.33, .4, { seed: 3, full: true }, { at: [-.31, .41, .06], rot: [-.03, 2, -.11] }); B(.32, .4, { seed: 4 }, { at: [-.25, .62, .07], rot: [.02, 3, -.17] });
  B(.36, .4, { seed: 5 }, { at: [.42, 0, -.24], rot: [0, .7, 0] }); B(.33, .42, { seed: 6 }, { at: [.2, .3, .6], rot: [1.42, -.5, 0] });
  // the last picking, dried hard, spilled from the one that fell
  const rnd = rng(8), m = blank(); for (let k = 0; k < [30, 8, 0][l]; k++) { const a = rnd.range(-.6, .5), d = rnd.range(.1, .62) ** 1.2, p = [.02 - sin(a + .5) * d, .018, .78 + cos(a) * d * .7], r = rnd.range(.014, .021) * (l ? 1.6 : 1); spike(m, add(p, [0, -r, 0]), add(p, [r * .4, r * 1.6, 0]), r * 1.4, 0, 0); } if (m.i.length) s.add(m, 'bone', { tint: [.22, .19, .2] });
  return s.shade({ rays: 40, reach: .6, dark: .15 });
}
// A picker's ladder: broad at the foot, its rails drawn together at the top to go in among the boughs. It leans toward -z.
function ladder(l) {
  const s = new Shape(), m = blank(), rnd = rng(6), sides = () => [6, 4, 3][l], at = (f, x) => [x, 3.45 * f - .04, .62 - 1.2 * f - .05 * sin(f * PI)], half = f => lerp(.46, .09, f ** .9), rail = side => (l === 2 ? [0, 1] : [0, .25, .5, .75, 1]).map(f => ({ p: at(f, side * half(f) + .02 * sin(f * 6 + side)), r: lerp(.036, .024, f) * [1, 1.1, 1.5][l], w: 0 }));
  for (const f of [-1, 1]) skin(m, null, rail(f), { sides, rnd, end: 'open', grain: .4 });
  const wood = blank(); for (let k = 0; k < 9; k++) { const f = .1 + k * .098, gone = k === 5; if (gone && l || l === 2 && k % 2) continue; const a = at(f, -half(f)), b = at(f + rnd.range(-.006, .006), half(f)); if (k === 6 && !l) { skin(m, wood, [{ p: a, r: .02, w: 0 }, { p: add(mix(a, b, .5), [0, -.07, .02]), r: .017, w: 0 }], { sides, rnd, end: 'break', grain: .4 }); continue; } if (gone) { skin(m, wood, [{ p: b, r: .019, w: 0 }, { p: mix(b, a, .22), r: .016, w: 0 }], { sides, rnd, end: 'break', grain: .4 }); continue; } skin(m, null, [{ p: a, r: .02 * [1, 1.2, 1.8][l], w: 0 }, { p: b, r: .019 * [1, 1.2, 1.8][l], w: 0 }], { sides: () => l ? 3 : 5, rnd, end: 'open', grain: .4 }); }
  if (!l) { const bind = blank(); for (const [f, side] of [[.1, -1], [.1, 1], [.395, -1], [.786, 1]]) { const c = at(f, side * half(f)); skin(bind, null, Array.from({ length: 7 }, (_, j) => { const t = j / 6 * TAU * 1.6; return { p: add(c, [cos(t) * .043, (j - 3) * .012, sin(t) * .043]), r: .012, w: 0 }; }), { sides: () => 3, rnd, end: 'open' }); } s.add(bind, 'cloth', { tint: [1, .9, .75] }); }
  s.add(m, 'bone', { tint: woodTint({ seed: 33, rags: .25 }) }); if (wood.i.length) s.add(wood, 'straw', { tint: [.8, .75, .8] }); return s.shade({ rays: 24, reach: .4, dark: .4 });
}
// Clay hives lying in a bank of mud and straw, two rows of them, each with its lid and the small black hole the bees used.
function hives(l) {
  const s = new Shape(), rnd = rng(15), seg = [10, 7, 5][l], clay = k => (x, y, z, nx, ny, nz) => { const a = fbm(x * 2.4, y * 2.4, z * 2.4, 31, 3), b = fbm(x * 8, y * 8, z * 8, 32, 2); let c = mix([1.4, 1.16, .94], [1.6, 1.52, 1.42], smooth(-.2, .4, a)); c = mix(c, [1.95, 1.95, 2], .7 * smooth(.5, .95, ny) * smooth(-.3, .2, b)); return mul(c, k * (1 + b * .3)); };
  s.add(split(stoneBlock(2.95, .26, .98, 3, .05, l), l ? 9 : .6), 'stone', { tint: LIME(3), at: [0, -.03, 0] });
  // the bank: a mud wall whose top follows the pots
  const bank = sheet((u, v) => { const x = lerp(-1.36, 1.36, u), top = .98 + .05 * cos(u * TAU * 6) + .03 * noise(u * 9, 1, 1, 3), p = [[.33, .2], [.36, .6], [.33, top - .05], [.2, top], [-.3, top - .02], [-.4, .6], [-.42, .2]][Math.round(v * 6)]; return [x * (1 + .01 * noise(v * 5, u * 5, 1, 1)), p[1], p[0] + .025 * noise(x * 4, v * 6, 2, 5)]; }, [18, 8, 3][l], 6, { width: 2.7, height: 2, double: false });
  s.add(normals(bank, 50), 'plaster', { tint: (x, y, z, ...n) => mul(clay(1)(x, y, z, ...n), .62) }); for (const f of [-1, 1]) { const c = blank(); const q = [[.33, .2], [.36, .6], [.33, .95], [.2, 1], [-.3, .98], [-.4, .6], [-.42, .2]].map(([z, y]) => [f * 1.36, y, z]); face(c, f > 0 ? q : q.reverse()); s.add({ ...c, c: undefined, w: undefined }, 'plaster', { tint: clay(.55) }); }
  for (let row = 0; row < 2; row++) for (let k = 0; k < 6; k++) {
    const x = (k - 2.5 + (row ? .12 : -.1)) * .43 + rnd.range(-.012, .012), y = .43 + row * .385, r = .186 + rnd.range(-.008, .008), open = row * 6 + k === 3 || row * 6 + k === 10, z = .46 + rnd.range(-.02, .05), t = rnd.range(-.05, .05);
    const pot = lathe(l === 2 ? [[0, .2], [r, .2], [r, 0]] : open ? [[r, -.1], [r * 1.02, .1], [r * .98, .12], [r * .86, .11], [r * .84, -.1], [r * .8, -.36], [0, -.36]] : [[r, -.1], [r * 1.02, .1], [r * .93, .12], [r * .88, .085], [.034, .105], [0, .05]], seg);
    s.add(l === 2 ? put(flip(pot), {}) : pot, 'stone', { at: [x, y, z], rot: [PI / 2 + t, 0, t], scale: l === 2 ? [1, -1, 1] : 1, tint: (px, py, pz, ...n) => { const q = hypot(px - x, py - y), hole = open ? smooth(.4, .2, pz) : smooth(.045, .03, q); return mix(mul(clay(1)(px, py, pz, ...n), 1), [.05, .045, .04], hole); } });
    if (!l && open) s.add(put(cylinder0(r * .84, .03, 9), {}), 'stone', { at: [x + .1, .02 + row * .02, .72 + row * .1], rot: [.12 + row * .3, 0, .1], tint: clay(.95) });
  }
  return s.shade({ rays: 44, reach: .6, dark: .15 });
}
const cylinder0 = (r, h, seg) => lathe([[0, 0], [r, 0], [r, h], [0, h]], seg);
// Ash the wind heaped against nothing: soft, one long slope and one steep, a few black ends of branches in it.
function ashes(l) {
  const s = new Shape(), H = (x, z) => { const r = hypot(x / 1.25, z / .98) * (1 + .14 * noise(x * 1.4, 1, z * 1.4, 3)), lee = .2 * z; return max(-.04, .56 * smooth(1.04, .05, r) ** 1.15 * (1 + lee) + .022 * sin((z + .3 * noise(x, 1, z, 4)) * 15 + x * 2) * smooth(1, .55, r) * smooth(.1, .4, r) - .03); };
  const seg = [22, 12, 7][l], rings = [7, 4, 2][l]; s.add(normals(sheet((u, v) => { const a = -u * TAU, r = (v ** .85) * 1.08, x = sin(a) * r * 1.25, z = cos(a) * r * .98; return [x, H(x, z), z]; }, seg, rings, { width: 6, height: 1.2, double: false }), 80), 'stone', { tint: (x, y, z, nx, ny) => { const a = fbm(x * 2, y * 2, z * 2, 6, 3); return mul(mix([.62, .63, .68], [1.05, 1.05, 1.1], smooth(-.1, .5, a + y * .5)), .85 + .3 * smooth(0, .5, y)); } });
  const m = blank(), rnd = rng(4); for (let k = 0; k < [11, 5, 0][l]; k++) { const a = rnd() * TAU, d = rnd.range(.15, .8), x = sin(a) * d, z = cos(a) * d, y = H(x, z), t = rnd() * TAU, len0 = rnd.range(.2, .6); spike(m, [x, y - .08, z], [x + sin(t) * len0, y + len0 * rnd.range(.1, .6), z + cos(t) * len0], rnd.range(.012, .026) * (l ? 1.6 : 1), 0, 0, [1, 1, 1], l ? null : [.02, .03, -.02]); } if (m.i.length) s.add(m, 'bark', { tint: [.35, .34, .36] });
  return s.shade({ rays: 32, reach: .5, dark: .4 });
}
// Roots laid bare across the ground, as if something had tried to leave.
function roots(l) {
  const s = new Shape(), m = blank(), rnd = rng(19), tones = woodTint({ seed: 19, rags: .5 }), run = (p, dir, long, r, deep) => {
    const n = [8, 5, 3][l], pts = []; let d = dir, q = p; const curl = rnd.range(-.5, .5), hump = rnd.range(.3, .7), lift = rnd.range(.02, .16) * (deep ? .4 : 1); const at = [];
    for (let k = 0; k <= 10; k++) { const f = k / 10, rr = r * (1 - f * .82); at.push({ p: [q[0], rr * .35 + lift * smooth(.22, 0, abs(f - hump)) - smooth(.8, 1, f) * .09, q[1]], r: rr, w: 0 }); d += curl * .16 + rnd.range(-.24, .24); q = [q[0] + sin(d) * long / 10, q[1] + cos(d) * long / 10]; }
    for (let k = 0; k <= n; k++) pts.push(at[Math.round(k / n * 10)]); skin(m, null, pts.map(v => ({ ...v, r: v.r * [1, 1.05, 1.2][l] })), { sides: v => l ? 3 : v > .05 ? 6 : 4, rnd, grain: .4 });
    if (deep < 2 && (l < 2 || !deep)) for (let k = 0; k < (deep ? 1 : 2); k++) { const f = 2 + Math.floor(rnd() * 5); run([at[f].p[0], at[f].p[2]], dir + (k % 2 ? 1 : -1) * rnd.range(.4, 1), long * rnd.range(.35, .6), at[f].r * .72, (deep || 0) + 1); }
  };
  for (let k = 0; k < 5; k++) run([rnd.range(-.25, .25), rnd.range(-.2, .2)], k / 5 * TAU + rnd.range(-.3, .3) + .4, rnd.range(1.3, 2), rnd.range(.09, .16), 0);
  s.add(m, 'bone', { tint: tones }); return s.shade({ rays: 32, reach: .5, dark: .3 });
}
// A thorn bush the wind has rolled into itself: canes that bow over and go back into the tangle, thorns, salt on its crown.
function thorns(l) {
  const rnd = rng(17), m = blank(), s = new Shape(), n = [17, 11, 9][l], fat = [1, 1.6, 2.8][l], more = [0, .0015, .004][l];
  for (let k = 0; k < 17; k++) {
    const t = k * 2.39996 + rnd() * .6, bow = k % 5 < 4, out = bow ? rnd.range(.5, .78) : rnd.range(.2, .4), tall = bow ? rnd.range(.45, .95) : rnd.range(.9, 1.15), low = bow ? rnd.range(-.02, .34) : tall * .9, twist = rnd.range(-1.4, 1.4), root = [rnd.range(-.12, .12), -.03, rnd.range(-.12, .12)];
    const at = f => { const y = f < .55 ? sin(f / .55 * PI / 2) * tall : tall - (tall - low) * ((f - .55) / .45) ** 1.6, g = out * f ** 1.1 * (f > .8 ? 1 - (f - .8) * .8 : 1); return [root[0] + sin(t + twist * f * f) * g, max(-.02, y), root[2] + cos(t + twist * f * f) * g]; };
    const c = mix([.75, .7, .72], [1.25, 1.24, 1.36], rnd()), shoots = Array.from({ length: 7 }, () => [rnd(), rnd(), rnd(), rnd()]); if (k >= n) continue;
    const steps = [5, 3, 2][l], on = f => { const g = min(.9999, f) * steps, j = Math.floor(g); return mix(at(j / steps), at((j + 1) / steps), g - j); }; skin(m, null, Array.from({ length: steps + 1 }, (_, j) => { const f = j / steps; return { p: at(f), r: (.0125 * (1 - f * .8) + .0015) * fat + more, w: f * f * .22, c }; }), { sides: () => 3, rnd, grain: .5 });
    shoots.slice(0, [6, 2, 1][l]).forEach((q, j) => { const big = j < 2, f = big ? .32 + j * .26 + q[0] * .1 : .12 + q[0] * .8, a = on(f), g = norm(sub(on(min(1, f + .1)), a)), d = norm(add(add(g, around(g, q[1] * TAU), .9), [0, big ? .3 : 0, 0])), len0 = big ? .22 + q[3] * .28 : .06 + q[3] * .08, w = f * f * .22; spike(m, a, add(a, d, len0), (big ? .0072 : .0055) * fat + more, w, w + len0 * .3, c, big && !l ? [q[2] * .04 - .02, .035, q[0] * .04 - .02] : null); });
  }
  s.add(m, 'bone', { tint: (x, y, z) => { const f = fbm(x * 3, y * 3, z * 3, 4, 2), k = lerp(.45, 1.1, smooth(0, .6, y)) * (1 + f * .3); return mix([k * 1.1, k * 1.02, k * 1.04], SALT, .55 * smooth(.1, .4, f) * smooth(.3, .8, y)); } }); return s.shade({ rays: 32, reach: .7, dark: .28 });
}
// Dead reeds: every triangle is a blade or a stalk; most are broken, and salt has climbed a hand up each of them.
function reeds(l) {
  const wind = .9, rnd = rng(29), m = blank(), s = new Shape(), stalks = [14, 7, 3][l], blades = [24, 10, 5][l], fat = [1, 2, 4.2][l];
  for (let k = 0; k < 14; k++) {
    const t = k * 2.4 + rnd(), d = Math.sqrt(rnd()) * .42, tall = rnd.range(1.2, 1.85), lean = rnd.range(.04, .24), to = wind + rnd.range(-.8, .8), o = [sin(to), 0, cos(to)], a = [sin(t) * d, -.03, cos(t) * d], b = [a[0] + o[0] * lean, tall - .1, a[2] + o[2] * lean], c = mix([.95, .92, 1.1], [1.35, 1.3, 1.6], rnd()), snapped = rnd() < .4; if (k >= stalks) continue;
    if (snapped && !l) { const e = mix(a, b, .62), f = add(add(e, o, .42), [0, -rnd.range(.15, .5), 0]); spike(m, a, add(e, norm(sub(b, a)), .05), .008, 0, .4, c); spike(m, e, f, .0065, .4, .6, c); continue; }
    spike(m, a, b, .0068 * fat, 0, .65, c, null, 1.1); if (l === 2) continue; const h = .24 + (k % 3) * .07, foot = mix(a, b, 1 - .12 / tall), u = norm(sub(b, a)), mid = add(add(foot, u, h * .4), o, .012), tip = add(add(foot, u, h * .92), o, h * .42); spike(m, mid, foot, .0145 * (l ? 1.5 : 1), .65, .62, [.95, .84, .86]); spike(m, mid, tip, .0145 * (l ? 1.5 : 1), .65, .75, [.95, .84, .86]);
  }
  for (let k = 0; k < 24; k++) {
    const t = k * 2.4 + 1 + rnd(), d = Math.sqrt(rnd()) * .42, tall = rnd.range(.5, 1.35), out = rnd.range(.14, .42), snapped = rnd() < .55, to = lerp(t, wind, .3), o = [sin(to), 0, cos(to)], a = [sin(t) * d, -.03, cos(t) * d], e = add(add(a, o, out * .35), [0, tall, 0]), b = snapped ? add(add(e, o, out * .8), [0, -tall * rnd.range(.25, .7), 0]) : add(add(e, o, out * .9), [0, tall * rnd.range(.02, .25), 0]), c = mix([.85, .82, .95], [1.4, 1.36, 1.6], rnd()), w = .0115 * fat, turn = to + PI / 2 + rnd.range(-.9, .9), side = [sin(turn), 0, cos(turn)]; if (k >= blades) continue;
    const n = norm(cross(sub(e, a), side)); for (const f of [0, 1]) { const nn = norm(add(mul(n, f ? -1 : 1), [0, .45, 0])), v = [vert(m, add(a, side, -w), nn, 0, 0, c, 0), vert(m, add(a, side, w), nn, w * 2, 0, c, 0), vert(m, add(e, side, w * .85), nn, w * 2, tall, c, .4), vert(m, add(e, side, -w * .85), nn, 0, tall, c, .4), vert(m, b, nn, w, tall + .4, mul(c, 1.1), .7)]; for (const [x, y, z] of l < 2 ? [[0, 2, 1], [0, 3, 2], [3, 4, 2]] : [[0, 4, 1]]) f ? m.i.push(v[x], v[z], v[y]) : m.i.push(v[x], v[y], v[z]); }
  }
  s.add(m, 'straw', { tint: (x, y, z) => mix(mul([1, 1, 1], lerp(.5, 1.1, smooth(0, .9, y))), [1.9, 1.9, 2], .6 * smooth(.3, .1, y + .12 * noise(x * 9, 1, z * 9, 3))) }); return s.shade({ rays: 24, reach: .5, dark: .45 });
}
// A dead vine: two trunks like wrung rope that climbed to a pole lying in the forks of two posts, and what still hangs from it.
function vine(l) {
  const s = new Shape(), m = blank(), rnd = rng(23), sides = r => r > .05 ? [6, 4, 3][l] : r > .025 ? [5, 3, 3][l] : 3, bar = x => [x, 2.02 - .1 * cos(x / 1.9 * PI / 2) - .04 * sin(x * 2.3), .03 * sin(x * 1.7)];
  for (const f of [-1, 1]) { const lean = f * .06, foot = [f * 1.52, -.05, .02], top = [f * 1.52 + lean, 1.86, f * .03]; skin(m, null, (l ? [0, 1] : [0, .5, 1]).map(k => ({ p: add(mix(foot, top, k), [0, 0, .03 * sin(k * 5)]), r: lerp(.062, .05, k) * (l ? 1.1 : 1), w: 0 })), { sides, rnd, end: 'open', grain: .4 }); for (const g of l === 2 ? [] : [-1, 1]) spike(m, add(top, [0, -.05, 0]), add(top, [.02, .27, g * .13]), .036, 0, 0); }
  skin(m, null, (l === 2 ? [-1.88, 1.88] : l ? [-1.88, 0, 1.88] : [-1.88, -1, 0, 1, 1.88]).map(x => ({ p: add(bar(x), [0, .02, 0]), r: .042 * [1, 1.15, 1.5][l], w: 0 })), { sides, rnd, end: 'tip', grain: .4 });
  const climb = (x0, z0, to, seed, r0) => {
    const pts = [], n = [22, 11, 5][l]; for (let k = 0; k <= n; k++) { const f = k / n; let p; if (f < .5) { const g = f * 2, a = g * 5.5 + seed; p = [x0 + (sin(a) * .13 + .08 * noise(g * 4, 1, 1, seed)) * smooth(0, .3, g) * (1 - g * .4), lerp(-.06, 1.9, g), z0 * (1 - g) + cos(a) * .11 * smooth(0, .3, g)]; } else { const g = f * 2 - 1, x = lerp(x0, to, g), a = g * 13 + seed; p = add(bar(x), [0, .02 + sin(a) * .075 - .03, cos(a) * .085]); } pts.push({ p, r: r0 * (1 - f * .72) * (1 + .22 * noise(f * 14, 3, 1, seed)) * [1, 1.1, 1.3][l], w: 0 }); }
    skin(m, null, pts, { sides, rnd, end: 'tip', grain: .4 }); return pts;
  };
  const all = [...climb(-1.02, .22, 1.7, 2, .085), ...climb(1.1, -.18, -1.6, 5, .075), ...climb(-1.12, .1, -1.8, 9, .045)].filter(q => q.p[1] > 1.6);
  for (let k = 0; k < 44; k++) { const q = all[Math.floor(rnd() * all.length)], down = rnd() < .7, a = q.p, d = [rnd.range(-.5, .5), down ? -rnd.range(.35, 1.25) : rnd.range(.15, .5), rnd.range(-.42, .42)], b = add(a, d), bend = [rnd.range(-.1, .1), down ? .16 : 0, d[2] * .5], curl = rnd() < .5; if (k < [44, 20, 9][l]) { spike(m, a, b, .0105 * [1, 1.8, 3.4][l], .02, down ? .4 : .12, mul([1, 1, 1], rnd.range(.7, 1.1)), l === 2 ? null : bend); if (!l && curl) spike(m, b, add(b, [rnd.range(-.12, .12), rnd.range(-.02, .14), rnd.range(-.12, .12)]), .005, .4, .45, [.9, .9, .9], [.03, -.05, .02]); } }
  s.add(m, 'bone', { tint: woodTint({ seed: 27, rags: .9, top: 5 }) }); return s.shade({ rays: 28, reach: .5, dark: .35 });
}

/* ---------------------------------------------------------------- cloth */
// Undyed linen that has been under the sea: ivory, foxed, tide rings where it dried, its hems white and stiff with salt.
const linen = ({ seed = 1, base = [1.6, 1.63, 1.96], stain = .6, salt = null } = {}) => (x, y, z, nx, ny, nz) => {
  const a = fbm(x * 1.2, y * .7, z * 1.2, seed, 3), b = fbm(x * 6, y * 3, z * 6, seed + 3, 2); let c = mix(base, mul(base, .74), smooth(.05, .5, a)); c = mix(c, [1.14, 1.02, .98], stain * .6 * smooth(.02, .45, fbm(x * 2.1, y * 1.1, z * 2.1, seed + 7, 3))); c = mix(c, [.92, .76, .66], stain * .6 * smooth(.035, .005, abs(a - .16)));
  c = mix(c, [1.98, 1.98, 1.99], .55 * smooth(.6, .95, ny) * smooth(-.2, .2, b)); if (salt) c = mix(c, [1.98, 1.98, 1.99], clamp(salt(x, y, z) * (.85 + b * .7))); return mul(c, 1 + b * .22);
};
// Madder red, sun-bleached: where the threads show through it is hardly pink.
const RED = (seed = 1) => (x, y, z) => { const a = fbm(x * 2.2, y * 1.3, z * 2.2, seed, 3), b = fbm(x * 9, y * 4, z * 9, seed + 2, 2); return mul(mix([1.02, .14, .11], [1.5, .84, .78], .9 * smooth(.06, .5, a + b * .4)), 1 + b * .3); };
const ROPE = [1.15, .98, .8];
// A sheet seen from both sides, with the normals of its own folds.
// fn(u, v) -> [x, y, z, fold]: fold -1 .. 1 says how far the cloth comes forward (+z) there; what lies back is painted darker.
const drape = (fn, nu, nv, w, h, both = true) => {
  const f = [], m = sheet((u, v) => { const p = fn(u, v); f.push(p[3] ?? 9); return p.slice(0, 3); }, nu, nv, { width: w, height: h, double: false }), c = []; f.forEach(k => c.push(k, 0, 0, 0)); m.c = c;
  const o = normals(m, 88), side = (n, q) => { const l = []; for (let v = 0; v < n.length / 3; v++) { const k = o.c[v * 4]; l.push(...(k > 5 ? [1, 1, 1, 0] : [...mul([1, 1, 1], lerp(.5, 1.1, clamp(.5 + .5 * k * (n[v * 3 + 2] * q < 0 ? -1 : 1)))), 0])); } return l; };
  const front = { ...o, c: side(o.n, 1) }; return both ? joined([front, (() => { const b = flip(o); return { ...b, c: side(b.n, 1) }; })()]) : front;
};
// A hanging fold: round in front, a crease behind; t counts folds.
const pleat = t => 2 * abs(sin(PI * t)) ** .8 - 1;
// Points on the sheet as it is really cut into triangles, so that what is sewn on lies on it everywhere.
const flat = (P, nu, nv) => { const g = Array.from({ length: nv + 1 }, (_, j) => Array.from({ length: nu + 1 }, (_, i) => P(i / nu, j / nv))); return (u, v) => { const x = clamp(u) * nu, y = clamp(v) * nv, i = min(nu - 1, Math.floor(x)), j = min(nv - 1, Math.floor(y)), s = x - i, t = y - j, a = g[j][i], b = g[j][i + 1], c = g[j + 1][i], d = g[j + 1][i + 1]; return a.map((_, k) => s + t <= 1 ? a[k] + s * (b[k] - a[k]) + t * (c[k] - a[k]) : d[k] + (1 - s) * (c[k] - d[k]) + (1 - t) * (b[k] - d[k])); }; };
// Threads and rags along a torn hem: f(t) -> a point of it. dir: the way it runs, to lay the rags along
function fringe(s, f, l, { rnd, lo = .08, hi = .3, wide = [.03, .1], every = .1, long = 1, tint, sway = .3 }) {
  const m = blank(); let t = rnd() * .05; while (t < .97) { const w = rnd.range(...wide) / long * (l ? 1.8 : 1), a = f(t), b = f(min(1, t + w)), d = rnd.range(lo, hi) * (rnd() < .15 ? 1.6 : 1), drift = [rnd.range(-.05, .05), 0, rnd.range(-.05, .05)], up = [0, .012, 0], side = norm(sub(b, a)), n = norm(cross(side, [0, 1, 0])), k1 = rnd.range(0, .4), k2 = rnd.range(.6, 1), at = (k, f, dy) => add(add(mix(a, b, k), drift, f * f), [0, -d * dy, 0]), pts = [add(a, up), add(b, up), at(.06, .5, rnd.range(.4, .55)), at(.94, .5, rnd.range(.4, .6)), at(k1, 1, rnd.range(.8, 1)), at(k2, 1, rnd.range(.7, 1))];
    for (const q of [1, -1]) { const v = pts.map((p, k) => vert(m, p.slice(0, 3), mul(n, q), k % 2 * w * long, -p[1], [.95, .95, .95], sway * (k < 2 ? .55 : k < 4 ? .8 : 1))); for (const [x, y, z] of [[0, 2, 1], [1, 2, 3], [2, 4, 3], [3, 4, 5]]) q > 0 ? m.i.push(v[x], v[y], v[z]) : m.i.push(v[x], v[z], v[y]); }
    t += w + (rnd() < .6 ? 0 : rnd() * every / long); }
  s.add(m, 'cloth', { tint });
}
// Something flat sewn onto a sheet P(u, v): triangles in metres from (u0, v0), y up; it follows the folds, `off` in front of them.
function sewn(P, W, H, u0, v0, tris, off) {
  const m = blank(), e = .02; for (const t of tris) { const id = t.map(([x, y]) => { const u = u0 + x / W, v = v0 - y / H, p = P(u, v), n = mul(norm(cross(sub(P(u + e, v), P(u - e, v)), sub(P(u, v - e), P(u, v + e)))), off < 0 ? -1 : 1), k = lerp(.55, 1.08, clamp(.5 + .5 * (p[3] || 0) * (off < 0 ? -1 : 1))); return vert(m, add(p, n, abs(off)), n, x, y, [k, k, k], 0); }); const [a, b, c] = t, turn = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 0; m.i.push(...(turn === off > 0 ? id : [id[0], id[2], id[1]])); } return m;
}
// The sun of Helion as triangles: a disc and bent rays, some of them worn off.
const sunTris = (r, l, rays = 16) => { const t = [], n = [24, 12, 8][l], P = (a, q) => [sin(a) * q, cos(a) * q]; for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU; t.push([P(a, 0), P(a, r * .55), P(b, r * .55)], [P(a, r * .55), P(a, r), P(b, r)], [P(a, r * .55), P(b, r), P(b, r * .55)]); } if (l < 2) for (let k = 0; k < rays; k++) { if (k % 7 === 5) continue; const a = (k + .5) / rays * TAU, w = PI / rays * .62, long = r * (k % 2 ? 1.36 : 1.62), h = r * 1.1; t.push([P(a - w, h), P(a + w * .4, (h + long) / 2), P(a + w, h)], [P(a - w, h), P(a - w * .3, (h + long) / 2), P(a + w * .4, (h + long) / 2)], [P(a - w * .3, (h + long) / 2), P(a + w * .3, long), P(a + w * .4, (h + long) / 2)]); } return t; };
const cord = (s, pts, r, l, o = {}) => s.add(tube(pts.map(p => [...p.slice(0, 3), r * [1, 1.5, 2.6][l]]), 3, { cap: false }), 'cloth', { tint: ROPE, ...o });
const halfTris = (r, l) => { const n = l ? 6 : 12, P = (a, q) => [cos(a) * q, -sin(a) * q], t = []; for (let k = 0; k < n; k++) { const a = k / n * PI, b = (k + 1) / n * PI; t.push([[0, 0], P(a, r * .5), P(b, r * .5)], [P(a, r * .5), P(a, r), P(b, r)], [P(a, r * .5), P(b, r), P(b, r * .5)]); } return t; };
// Shrouds over a line between two houses 6 m apart (x -3 .. 3); the line is tied at 4.25 m, their hems hang over the heads.
function line6(l) {
  const s = new Shape(), bar = x => 4.25 - .42 * (1 - (x / 3.05) ** 2) - .03 * sin(x * 4); cord(s, (l === 2 ? [-3.05, 0, 3.05] : l ? [-3.05, -1.5, 0, 1.5, 3.05] : [-3.05, -2.3, -1.5, -.75, 0, .75, 1.5, 2.3, 3.05]).map(x => [x, bar(x), 0]), .014, l);
  [[-2.2, 1.15, 1.95, .8, 1], [-.92, .95, 2.35, 1.25, 2], [.12, .5, 2.05, 1.2, 3], [1.02, 1.05, 1.6, .7, 4], [2.25, .92, 2.2, .95, 5]].forEach(([x, w, front, back, id]) => {
    const L = front + back, tight = id === 3 ? 2.6 : 1, nu = [10, 6, 2][l], nv = [10, 6, 3][l], top = Math.round(nv * back / L) / nv, P = (u, v) => { const q = v < top ? (v / top - 1) * back : (v - top) / (1 - top) * front, d = abs(q), k = u - .5, len0 = q > 0 ? front : back, f = d / len0, px = x + k * w * (1 - .12 * sin(f * PI) + .06 * f) + .05 * noise(f * 2, id, 1, 3) * f, ph = pleat(2.6 * u + id * .3 + .5 * noise(f * 1.8, id, 2, 5)), fold = (.016 + .1 * f ** .7) * tight * (ph + .3 * sin(TAU * (4.7 * u + id))), y = bar(px) + .016 - max(0, d - .02) - .09 * f * noise(u * 3, id, 4, 6) - .1 * f * k * k * 4; return [px, y, clamp(q * 2, -.022, .022) + fold * .9 + .06 * f * sin(id * 2.3 + f * 2) * (q > 0 ? 1 : .8), ph * smooth(0, .25, f)]; };
    const sway = (px, y) => clamp((bar(px) - y) / 2.4) ** 1.3 * .6; s.add(drape(P, nu, nv, w, L), 'cloth', { tint: linen({ seed: id * 7, salt: (px, y, pz) => .8 * smooth(.35, 0, y - (bar(px) - (pz >= 0 ? front : back))) }), sway });
    if (!l) for (const v of [0, 1]) s.add(tube(Array.from({ length: nu + 1 }, (_, j) => [...P(j / nu, v).slice(0, 3), .013]), 3, { cap: false }), 'cloth', { tint: [1.95, 1.95, 1.97], sway });
  });
  return s.shade({ rays: 36, reach: .6, dark: .34, ground: false });
}
// One sheet, 2 x 4 m, nailed to a wall by three pegs (the wall is at z = 0, behind it); its foot lies in folds on the ground.
function wallSheet(l) {
  const s = new Shape(), W = 2, H = 4.02, pins = [0, .41, .72, 1], peg = u => { let k = 0; while (k < 2 && u > pins[k + 1]) k++; const t = (u - pins[k]) / (pins[k + 1] - pins[k]); return [t, pins[k + 1] - pins[k], k]; };
  const P = (u, v) => {
    const [t, wide, k] = peg(u), swag = 4 * t * (1 - t), drop = wide * .62 * swag, q = v * (H + .42), y0 = H - drop * (1 - .55 * v), y = y0 - q, down = q / H, near = 1 - swag, bow = pleat(q * 1.5 - swag * .95 + k * .4), pipe = pleat(3.4 * u + .12 + .5 * noise(down * 2.4, u * 2, 1, 4)), ha = .1 * swag * Math.exp(-down * 1.9) * smooth(0, .06, down), hb = (.03 + .1 * down) * smooth(.1, .6, down) + .08 * near ** 3 * smooth(0, .1, down);
    const over = max(0, .1 - y), z = .04 + ha * (1 + bow) + hb * (1 + pipe) + over * 1.1, fold = (ha * bow + hb * pipe) / (ha + hb + .012);
    return [(u - .5) * W * (1 - .05 * sin(down * PI)) + .02 * noise(u * 5, v * 6, 1, 8), y > .1 ? y : .012 + .055 * (1 + sin(u * 23 + over * 9)) * smooth(0, .2, over) * (1 - .5 * smooth(.25, .5, over)) + max(0, .1 - over * .9), max(.03, z), over > .05 ? 9 : fold];
  };
  const nu = [14, 8, 4][l], nv = [22, 11, 4][l]; s.add(drape(P, nu, nv, W, H + .4), 'cloth', { tint: linen({ seed: 13, stain: .9, salt: (x, y) => .9 * smooth(.5, .05, y + .2 * noise(x * 4, 1, 1, 3)) }), sway: (x, y, z) => .12 * smooth(3.9, 1.5, y) * smooth(.05, .8, y) });
  if (l < 2) for (const u of pins) s.add(cylinder0(.018, .13, 5), 'verdigris', { at: [(u - .5) * W, H - .02, .01], rot: [PI / 2 - .25, 0, 0] });
  return s.shade({ rays: 36, reach: .6, dark: .32 });
}
// Five metres of linen with the faded sun, the only red in the city. On a wall: the wall is at z = 0, its rod hangs from two
// hooks. On a pole: one long ash wand bent over at its top like a crook; the cloth is laced to it.
function banner(l, pole) {
  const s = new Shape(), W = pole ? 1.05 : 1.35, H = pole ? 4.9 : 4.6, top = 5.25, rnd = rng(9);
  const wand = [[-.62, -.1, 0], [-.6, 2, .03], [-.57, 4, .02], [-.5, 5.25, 0], [-.26, 5.85, 0], [.16, 6.02, 0], [.62, 5.84, 0]], edge = u => pole ? 5.62 + .34 * sin(u * PI * .62) : top;
  const P = (u, v) => { const loose = pole ? smooth(.05, .5, u) : 1, k = u - .5, y = edge(clamp(u)) - v * H - .05 * loose * sin(v * 5) * k, A = (.012 + .062 * v ** .8) * loose, hem = v > .8 ? .9 * (v - .8) * (abs(k) * 1.6 - .5 + .7 * noise(u * 5, 2, 1, 6)) : 0, ph = pleat(2.2 * u + .2 + .6 * noise(v * 2.4, 1, 1, 4)); return [k * W * (1 - .05 * sin(v * PI)) + (pole ? .07 * loose * sin(v * 6) * v : 0), y - hem, (pole ? .015 : .12) + A * (1.25 * ph + .3 * sin(TAU * (4.4 * u + v))) + .04 * loose * sin(v * 7 + u * 2.4) * v, ph * loose * smooth(0, .3, v)]; };
  const sway = (x, y) => clamp((top - y) / H) ** 1.4 * (pole ? .5 : .34) * (pole ? smooth(-.5, .1, x) : 1), nu = [12, 6, 2][l], nv = [20, 10, 4][l], F = flat(P, nu, nv), T = linen({ seed: 31, stain: .75, salt: (x, y) => .9 * smooth(1.05, .45, y + .18 * noise(x * 5, 1, 1, 5)) });
  s.add(drape(P, nu, nv, W, H), 'cloth', { tint: T, sway });
  // sewn on: the sun, under it three falling half discs, and a band along either edge
  const off = [.013, .024, .04][l], strip = u => { const o = [], n = [14, 7, 2][l]; for (let k = 0; k < n; k++) { if (k % 9 === 7 && !l) continue; const a = -k / n * H * .92, b = -(k + 1) / n * H * .92; o.push([[-.035, a], [-.035, b], [.035, b]], [[-.035, a], [.035, b], [.035, a]]); } return [u, .015, o]; };
  const signs = [[.5, .2, sunTris(W * .29, l)], ...(l < 2 ? [[.5, .47, halfTris(.2, l)], [.5, .57, halfTris(.15, l)], [.5, .65, halfTris(.1, l)]] : []), strip(.085), strip(.915)]; for (const [u, v, t] of signs) for (const o of pole ? [off, -off] : [off]) s.add(sewn(F, W, H, u, v, t, o), 'cloth', { tint: RED(5), sway }); if (l < 2) fringe(s, t => F(t, .995), l, { rnd: rng(14), lo: .12, hi: .5, wide: [.05, .16], long: W, tint: T, sway: pole ? .5 : .34 });
  const wood = woodTint({ seed: 44, rags: .1 }), m = blank();
  if (pole) {
    skin(m, null, (l === 2 ? [0, 2, 4, 6] : l ? [0, 1, 2, 3, 4, 5, 6] : [0, .5, 1, 1.5, 2, 2.5, 3, 3.5, 4, 4.5, 5, 5.5, 6]).map(k => { const a = Math.floor(k), b = min(6, a + 1); return { p: mix(wand[a], wand[b], k - a), r: lerp(.052, .022, k / 6) * [1, 1.15, 1.6][l], w: 0 }; }), { sides: () => [6, 4, 3][l], rnd, end: 'tip', grain: .4 }); s.add(m, 'bone', { tint: wood });
    if (!l) for (let k = 0; k < 9; k++) { const y = .95 + k * .54, x = lerp(-.61, -.5, smooth(0, 5.3, y)); s.add(tube([[x - .06, y, 0, .011], [x - .02, y + .02, .06, .011], [x + .1, y - .03, .02, .011], [x - .02, y - .02, -.06, .011], [x - .06, y, 0, .011]], 3, { cap: false }), 'cloth', { tint: ROPE }); }
    if (l < 2) for (const [x, z, w] of [[-.42, .16, .34], [-.84, .06, .3], [-.6, -.24, .32]]) s.add(stoneBlock(w, w * .7, w * .9, 80 + x * 9, .04, l), 'stone', { at: [x, -.05, z], rot: [.1, x * 9, .1], tint: LIME(8) });
  } else {
    skin(m, null, (l ? [-1, 1] : [-1, 0, 1]).map(k => ({ p: [k * .78, top + .02 - .02 * (1 - k * k), .12], r: .03 * [1, 1.1, 1.6][l], w: 0 })), { sides: () => [6, 4, 3][l], rnd, end: 'break', grain: .4 }); s.add(m, 'bone', { tint: wood });
    if (l < 2) for (const f of [-1, 1]) s.add(tube([[f * .56, top + .1, -.02, .014], [f * .56, top + .09, .1, .014], [f * .56, top - .03, .16, .014], [f * .56, top - .01, .2, .008]], 4), 'verdigris');
    if (!l) for (let k = 0; k < 7; k++) { const x = (k - 3) * .195; s.add(tube([[x, top - .05, .1, .009], [x - .01, top + .06, .09, .009], [x + .01, top + .06, .15, .009], [x, top - .05, .14, .009]], 3, { cap: false }), 'cloth', { tint: ROPE }); }
  }
  return s.shade({ rays: 36, reach: .6, dark: .36, ground: !!pole });
}
// A pilgrims' tent, round, 4 m across: a pole in the middle, ten stakes, a low wall and a roof that sags between them. Its
// door is toward +z, 1.4 m wide, held up by two thin poles, its flaps tied back.
const DOOR = .36;
function tent(l) {
  const s = new Shape(), R = 2, rnd = rng(3), n = 9, post = k => DOOR + k / n * (TAU - 2 * DOOR), seat = a => { a = ((a % TAU) + TAU) % TAU; if (a < DOOR || a > TAU - DOOR) return [((a + DOOR) % TAU) / (2 * DOOR), -1]; const q = (a - DOOR) / (TAU - 2 * DOOR) * n; return [q % 1, Math.floor(q)]; };
  const tall = [1.76, 1.3, 1.12, 1.2, 1.05, 1.16, 1.1, 1.2, 1.28, 1.72], eave = a => { const [t, k] = seat(a), swag = 4 * t * (1 - t); return k < 0 ? lerp(1.72, 1.76, t) - .07 * swag : lerp(tall[k], tall[k + 1], t) - .13 * swag; }, slack = a => { const [t] = seat(a); return 4 * t * (1 - t); };
  const roof = (u, v) => { const a = u * TAU, sw = slack(a), r = lerp(.05, R + .1 - .1 * sw, v), y = lerp(2.72, eave(a), v ** .72) - (.05 + .13 * sw) * sin(v * PI) + .03 * noise(a * 3, v * 4, 1, 4); return [sin(a) * r + .05 * (1 - v), y, cos(a) * r]; };
  const hem = (u, v) => { const a = u * TAU, sw = slack(a), r = R + .1 - .1 * sw + v * .07, d = (.2 + .05 * sin(a * 31)) * v; return [sin(a) * r, eave(a) - d, cos(a) * r + .0]; };
  const wall = (u, v) => { const a = DOOR + u * (TAU - 2 * DOOR), sw = slack(a), r = R - .06 * sw * sin(v * PI) + .16 * v + .05 * v * sin(a * 17 + noise(a * 2, v * 3, 1, 2) * 2) * smooth(0, .4, sw + .2), y = lerp(eave(a) + .02, -.02, v); return [sin(a) * r, max(-.02, y), cos(a) * r]; };
  const gore = a => .86 + .28 * noise(Math.floor(seat(a)[1]) * 3.7, 1, 1, 9), base = linen({ seed: 51, stain: .8, salt: (x, y) => .9 * smooth(.4, .05, y + .1 * noise(x * 4, 1, 1, 3)) }), T = (x, y, z, ...q) => mul(base(x, y, z, ...q), gore(Math.atan2(x, z)));
  const sway = (x, y, z) => { const a = Math.atan2(x, z), r = hypot(x, z); return .1 * slack(a) * smooth(.4, 1.6, r) * smooth(.05, .8, y); };
  s.add(drape(roof, [38, 20, 10][l], [6, 3, 2][l], 9, 2.4), 'cloth', { tint: T, sway }); s.add(drape(wall, [36, 18, 9][l], [4, 2, 1][l], 11, 1.4), 'cloth', { tint: T, sway }); if (l < 2) s.add(drape(hem, [38, 20][l], 1, 12, .2), 'cloth', { tint: (...q) => mul(T(...q), .9), sway: (x, y, z) => .16 });
  if (l < 2) for (const f of [-1, 1]) {               // the flaps: gathered to the door's poles and tied there at the height of a hand
    const flap = (u, v) => { const pinch = 1 - .72 * Math.exp(-(((v - .52) / .2) ** 2)), a = f * (DOOR + (u * .24 * pinch)), r = R + .1 + .13 * sin(u * PI * 2.5) * pinch + .06 * v; return [sin(a) * r, lerp(1.7, .02, v), cos(a) * r]; }; s.add(drape(flap, [7, 4][l], [8, 4][l], .6, 1.7), 'cloth', { tint: T, sway: (x, y) => .12 * smooth(0, .3, abs(y - .85)) * smooth(1.7, 1.3, y) });
    // (the cord lies close round it: ends that stick out sideways would make a cross of it)
    if (!l) for (const y of [.8, .835]) cord(s, Array.from({ length: 8 }, (_, k) => { const t = k / 7 * TAU, a = f * (DOOR + .036 + .05 * sin(t)), r = R + .14 + .13 * cos(t); return [sin(a) * r, y + .012 * sin(t * 2), cos(a) * r]; }), .014, l);
  }
  const m = blank(), sides = () => [5, 4, 3][l], stick = (a, b, r) => skin(m, null, [{ p: a, r: r * [1, 1.15, 1.6][l], w: 0 }, { p: mix(a, b, .5), r: r * .95 * [1, 1.15, 1.6][l], w: 0 }, { p: b, r: r * .8, w: 0 }], { sides, rnd, end: 'tip', grain: .4 });
  stick([.02, -.05, -.02], [.05, 2.86, 0], .05); for (const f of [-1, 1]) stick([f * .74, -.05, 1.94], [f * .72, 1.8, 1.9], .034); s.add(m, 'bone', { tint: woodTint({ seed: 52, rags: .1 }) });
  if (l < 2) for (let k = 1; k < n; k++) { const a = post(k), d = [sin(a), 0, cos(a)], e = eave(a), p = add([0, 0, 0], d, 2.62); if (l && k % 2) continue; cord(s, [add(mul(d, R + .08), [0, e, 0]), add(p, [0, .1, 0])], .01, l); const q = blank(); spike(q, add(p, d, .03), add(add(p, d, -.03), [0, .2, 0]), .026); s.add(q, 'bone', { tint: [.9, .85, .85] }); }
  return s.shade({ rays: 40, reach: 1.6, dark: .22 });
}
// The same tent after the wave went through: its pole snapped, the linen lying over what was inside.
function fallenTent(l) {
  const s = new Shape(), props = [[-.55, 1.28, .1, 1.35], [.75, .52, -.35, .9], [.35, .4, .85, .85], [-1.15, .34, -.8, .8]], O = [-.55, .1];
  const H = (x, z) => { let y = 0; for (const [px, h, pz, r] of props) { const d = hypot(x - px, z - pz) / r, v = h * (d < .06 ? 1 : max(0, 1 - d * .95) ** 1.35 + .1 * max(0, 1 - d * .6)); y = Math.log(Math.exp(y * 9) + Math.exp(v * 9)) / 9; } return y - .077 * 1; };
  const outline = a => (1.95 + .3 * noise(sin(a) * 1.7, cos(a) * 1.7, 1, 5)) * (1 + .1 * cos(2 * a)), P = (u, v) => { const a = -u * TAU, r = v ** .9 * outline(a), x = O[0] * (1 - v * .8) + sin(a) * r, z = O[1] * (1 - v) + cos(a) * r * .85, fold = .055 * sin(a * 9 + noise(a * 1.5, v * 3, 1, 3) * 3) * smooth(.06, .35, v) * smooth(1.05, .7, v) + .035 * sin(a * 17 + v * 7) * smooth(.3, .8, v); return [x, v > .99 ? -.02 : max(.02, H(x, z) + fold + .03), z]; };
  s.add(drape(P, [38, 18, 9][l], [10, 6, 3][l], 9, 2.2, false), 'cloth', { tint: linen({ seed: 61, stain: 1, base: [1.45, 1.4, 1.42], salt: (x, y, z) => .85 * smooth(.16, .03, y) }), sway: 0 });
  const m = blank(), rnd = rng(4), stick = (a, b, r, end = 'break') => skin(m, null, [{ p: a, r, w: 0 }, { p: add(mix(a, b, .5), [0, .02, 0]), r, w: 0 }, { p: b, r: r * .9, w: 0 }].map(q => ({ ...q, r: q.r * [1, 1.15, 1.6][l] })), { sides: () => [5, 4, 3][l], rnd, end, grain: .4 });
  stick([-.5, .4, .12], [-.7, 1.72, .02], .05); stick([.2, .1, 1.35], [1.75, .06, 1.62], .045); if (l < 2) stick([1.5, .02, -1.2], [2, .38, -.55], .032, 'tip'); s.add(m, 'bone', { tint: woodTint({ seed: 62, rags: .1 }) });
  if (l < 2) { cord(s, [[-1.6, .1, .9], [-2, .05, 1.3], [-1.85, .035, 1.7], [-1.4, .035, 1.9]], .012, l); }
  return s.shade({ rays: 40, reach: .9, dark: .24 });
}
// Bedding as pilgrims leave it: three rolls corded together, and one that was slept in last.
function bedding(l) {
  const s = new Shape(), seg = [11, 7, 5][l], roll = (r, long, at, rot, seed) => {
    const end = l === 2 ? [[0, 0]] : l ? [[0, .02], [r * .5, .03], [r * .9, 0]] : [[0, .05], [r * .16, .03], [r * .2, .012], [r * .42, .035], [r * .47, .012], [r * .68, .03], [r * .73, .006], [r * .95, .012]], profile = [...end, [r, .04], ...(l ? [] : [[r * 1.03, long * .2], [r * .93, long * .28], [r * 1.02, long * .5], [r * .93, long * .73], [r * 1.03, long * .8]]), [r, long - .04], ...end.slice().reverse().map(([q, y]) => [q, long - y])];
    s.add(put(warp(lathe(profile, seg, { hard: 50 }), (x, y, z) => { const k = 1 + .07 * noise(x * 6, y * 3, z * 6, seed) + .03 * sin(Math.atan2(x, z) * 5 + y * 3); return [x * k * 1.06, y - long / 2, z * k * .94]; }, 55), { rot: [0, 0, PI / 2] }), 'cloth', { at, rot, tint: linen({ seed: seed * 5, base: [[1.55, 1.48, 1.5], [1.2, 1.16, 1.24], [1.42, 1.28, 1.16]][seed % 3], stain: .9 }) });
    if (!l) for (const f of [-.235, .22]) { const pts = []; for (let k = 0; k <= 9; k++) { const a = k / 9 * TAU; pts.push([f * long, sin(a) * r * .97, cos(a) * r * 1.05, .012]); } s.add(put(tube(pts, 3, { cap: false }), {}), 'cloth', { at, rot, tint: ROPE }); }
  };
  roll(.175, .98, [-.02, .165, -.24], [0, .05, 0], 1); roll(.165, .92, [.05, .155, .11], [0, -.09, 0], 2); roll(.16, .95, [0, .43, -.07], [0, .16, .02], 3);
  // the slept-in one: a mat, half rolled up, a dent where someone lay
  s.add(drape((u, v) => { const x = (u - .5) * .74, z = lerp(.42, 1.62, v), w = .02 * noise(u * 5, v * 5, 1, 3); return [x + .05 * sin(v * 3) + .3, .045 + w - .02 * sin(u * PI) * sin(v * PI) - (u === 0 || u === 1 || v === 1 ? .05 : 0), z]; }, [6, 3, 1][l], [8, 4, 1][l], .74, 1.2, false), 'cloth', { tint: linen({ seed: 71, base: [1.35, 1.24, 1.16], stain: 1 }) }); roll(.11, .74, [.34, .1, .42], [0, .06, 0], 4);
  return s.shade({ rays: 40, reach: .5, dark: .2 });
}
// A cloth on four leaning poles against a sun that no longer moves: 4 x 3.2 m, its belly full of blown salt.
function canopy(l) {
  const s = new Shape(), C = [[-1.85, 2.95, -1.45], [1.8, 2.62, -1.5], [1.88, 2.88, 1.42], [-1.8, 2.7, 1.5]], foot = [[-2, -.05, -1.62], [2.02, -.05, -1.5], [1.86, -.05, 1.68], [-2.05, -.05, 1.55]];
  const P = (u, v) => { const a = mix(C[0], C[1], u), b = mix(C[3], C[2], u), p = mix(a, b, v), eu = 4 * u * (1 - u), ev = 4 * v * (1 - v), pull = [.16 * (.5 - u) * 2 * ev, 0, .16 * (.5 - v) * 2 * eu], rim = eu * (1 - ev) + ev * (1 - eu); return [p[0] + pull[0], p[1] - .5 * eu * ev - .16 * rim + .035 * sin((u + v) * 11) * (1 - eu * ev) * smooth(.05, .3, eu + ev) + .03 * noise(u * 5, v * 5, 1, 4), p[2] + pull[2]]; };
  const T = linen({ seed: 81, stain: .9, salt: (x, y, z) => .8 * smooth(1.3, .2, hypot(x, z)) }), n = [13, 7, 3][l], nv = [11, 6, 2][l], top = drape(P, n, nv, 3.7, 3); s.add(top, 'cloth', { tint: (x, y, z, nx, ny, nz) => { const c = T(x, y, z, nx, abs(ny), nz); return ny < 0 ? mul(mix(c, [1.2, 1.05, .9], .5), .8) : c; }, sway: (x, y, z) => .12 * smooth(.2, 1, 1 - max(abs(x) / 1.9, abs(z) / 1.5)) });
  // a ragged fringe along its edges, longer where it tore
  if (l < 2) { const F = flat(P, n, nv), rnd = rng(5); for (const [f, long] of [[t => F(t, 1), 3.7], [t => F(1 - t, 0), 3.7], [t => F(0, t), 3], [t => F(1, 1 - t), 3]]) fringe(s, f, l, { rnd, lo: .05, hi: .3, wide: [.04, .2], long, every: .3, tint: T, sway: .22 }); }
  const m = blank(), rnd = rng(7); foot.forEach((a, k) => { const b = add(C[k], norm(sub(C[k], a)), .22); skin(m, null, (l === 2 ? [0, 1] : [0, .35, .7, 1]).map(f => ({ p: add(mix(a, b, f), [.04 * sin(f * 4 + k), 0, .04 * sin(f * 3 + k * 2)]), r: lerp(.055, .036, f) * [1, 1.15, 1.6][l], w: 0 })), { sides: () => [6, 4, 3][l], rnd, end: l === 2 ? 'tip' : 'break', grain: .4 }); }); s.add(m, 'bone', { tint: woodTint({ seed: 82, rags: .2 }) });
  // (the cord lies close to the pole: a wide knot would look like a crossbar)
  if (!l) C.forEach((c, k) => { const a = foot[k], long = dist(c, a), d = norm(sub(c, a)), f = long / (long + .22), o = [.04 * sin(f * 4 + k), 0, .04 * sin(f * 3 + k * 2)]; for (const q of [-.04, .03]) { const pts = [];    for (let j = 0; j <= 6; j++) { const t = j / 6 * TAU; pts.push([...add(add(add(c, o), d, q), [cos(t) * .043, .012 * sin(t), sin(t) * .043]), .009]); } s.add(tube(pts, 3, { cap: false }), 'cloth', { tint: ROPE }); } });
  return s.shade({ rays: 40, reach: 1.2, dark: .3 });
}
// The veil of a gate: 9 m of linen in two halves, hung from its top (the origin), torn at the foot, parted just enough.
function veil(l) {
  const s = new Shape(), W = 1.95; for (const f of [-1, 1]) {
    const L = u => 8.05 + .3 * noise(u * 7, f, 1, 3) - (u > .3 && u < .42 && f > 0 ? 1.1 : 0) - (u > .62 && u < .7 && f < 0 ? .7 : 0), P = (u, v) => { const len0 = L(u), y = v * len0, open = f * (-.12 + .52 * smooth(3.5, 8.6, y)), outer = f * (1.78 + .1 * sin(y * .5)), x = lerp(open, outer, u), A = .06 + .13 * smooth(0, 7, y), ph = pleat(4.3 * u + .55 * noise(y * .3, f, 2, 5) + (f > 0 ? .4 : 0)); return [x + .05 * sin(y * .6 + f) + .05 * noise(u * 5, y * .4, 3, 2), -y, f * .04 + A * ph * (1 + .4 * noise(u * 5, y * .3, 1, 6)) + .1 * smooth(0, 8, y) * sin(y * .55 + f), ph]; };
    s.add(drape(P, [18, 9, 4][l], [13, 7, 3][l], W * 1.3, 8.8), 'cloth', { tint: linen({ seed: 91 + f, stain: .7, salt: (x, y) => .9 * smooth(-7.3, -8.5, y + .3 * noise(x * 4, 1, 1, 4)) }), sway: (x, y) => .85 * smooth(0, 9, -y) ** 1.4 });
    if (l < 2) fringe(s, flat(P, [18, 9][l], [13, 7][l]) && (t => P(t, 1)), l, { rnd: rng(20 + f), lo: .15, hi: .9, wide: [.05, .2], long: W, tint: [1.9, 1.88, 1.95], sway: .9 });
  }
  if (l < 2) for (let k = 0; k < 9; k++) s.add(tube(Array.from({ length: l ? 5 : 7 }, (_, j) => { const a = j / (l ? 4 : 6) * TAU; return [(k - 4) * .43, .03 + cos(a) * .05, sin(a) * .06, .012]; }), 3, { cap: false }), 'verdigris');
  return s.shade({ rays: 36, reach: .8, dark: .32, ground: false });
}
// What they carried: three bundles knotted from a single cloth each, and a long one, corded.
function bundles(l) {
  const s = new Shape(), one = (r, at, turn, seed, base) => {
    const prof = l === 2 ? [[0, 0], [1, .05], [1.05, .55], [.25, 1.2], [0, 1.25]] : [[0, 0], [.72, .02], [1, .3], [1.04, .62], [.82, .98], [.4, 1.22], [.2, 1.32], [.27, 1.42], [.2, 1.52], [0, 1.52]], T = linen({ seed, base, stain: .9 });
    s.add(warp(lathe(prof.map(([a, b]) => [a * r, b * r]), [14, 9, 5][l], { hard: 70 }), (x, y, z) => { const a = Math.atan2(x, z), f = y / r, k = 1 + .1 * noise(x / r * 1.6, f * 1.6, z / r * 1.6, seed) + .09 * sin(a * 7 + f * 1.4) * smooth(.35, 1.2, f); return [x * k * 1.05, y + .05 * r * sin(a * 2 + seed) * smooth(.3, 1, f), z * k * .95]; }, 75), 'cloth', { at, rot: [0, turn, 0], tint: T });
    if (l < 2) for (let k = 0; k < 4; k++) { const a = turn + k * PI / 2 + .3, o = [sin(a), 0, cos(a)], q = [cos(a), 0, -sin(a)]; s.add(drape((u, v) => { const w = .24 * r * sin(min(1, v * 1.25) * PI * .92 + .12) + .02, d = v * r * (.75 + .25 * (k % 2)); return add(add(add(at, [0, r * (1.42 + .3 * sin(v * 2.6) - .34 * v * v), 0]), o, d + .06 * r), q, (u - .5) * 2 * w); }, 2, l ? 2 : 4, .3, .4), 'cloth', { tint: T }); }
  };
  one(.36, [-.42, 0, .02], .4, 3, [1.6, 1.52, 1.54]); one(.29, [.18, 0, .36], 1.3, 4, [1.18, 1.14, 1.22]); one(.24, [-.02, 0, -.38], 2.2, 5, [1.45, 1.28, 1.14]);
  const T = linen({ seed: 9, stain: 1 }), long = lathe(l === 2 ? [[0, 0], [.19, .1], [.17, 1], [0, 1.1]] : [[0, 0], [.09, .02], [.17, .12], [.13, .24], [.2, .38], [.21, .52], [.15, .6], [.19, .74], [.17, .9], [.1, .98], [.13, 1.08], [0, 1.12]], [12, 8, 5][l]);
  s.add(put(warp(long, (x, y, z) => { const k = 1 + .1 * noise(x * 6, y * 4, z * 6, 7); return [x * k, y - .56, z * k * .85]; }, 70), { rot: [PI / 2, 0, 0] }), 'cloth', { at: [.58, .16, -.18], rot: [0, .25, 0], tint: T });
  return s.shade({ rays: 40, reach: .5, dark: .2 });
}
// A mat to kneel on: .85 x 1.5 m, its half sun toward -z, where the sun is; worn through where the knees were.
function mat(l) {
  const s = new Shape(), W = .85, H = 1.5, nu = [8, 5, 2][l], nv = [15, 8, 3][l], P = (u, v) => { const x = (u - .5) * W, z = (v - .5) * H, fold = smooth(1.62, 1.86, u + v), w = .012 * noise(u * 4, v * 6, 1, 3) + .01 * sin(v * 13 + u * 2) * smooth(.3, .7, v); return [x - fold * .16 * (u + v - 1.62) * 2.2, .022 + max(0, w) + fold * .05 * sin((u + v - 1.62) * 9), z - fold * .1 * (u + v - 1.62) * 2.2]; };
  const T = linen({ seed: 77, base: [1.35, 1.3, 1.3], stain: .7 });
  s.add(flip(drape(P, nu, nv, W, H, false)), 'cloth', { tint: (x, y, z, ...n) => { const c = T(x, y, z, ...n), band = abs(z) > .58 && abs(z) < .67 || abs(z) > .7 && abs(z) < .72, knee = smooth(.2, .06, min(hypot(x - .15, z - .2), hypot(x + .15, z - .2))); return mix(mix(c, [.62, .6, .7], band ? .8 : 0), [.8, .66, .5], knee * .7); } });
  if (l < 2) { const rise = halfTris(.24, l).map(t => t.map(([x, y]) => [x, -y])), F = flat(P, nu, nv), up = m => ({ ...m, n: m.n.map((v, k) => k % 3 === 1 ? 1 : 0) }); s.add(up(sewn(F, W, H, .5, .34, rise, .007)), 'cloth', { tint: (x, y, z) => mul([1.15, .82, .42], 1 + .5 * fbm(x * 9, 1, z * 9, 4, 2)) }); }
  const m = blank(), rnd = rng(3); for (const e of [0, 1]) for (let k = 0; k < [22, 9, 0][l]; k++) { const p = P((k + .5) / [22, 9, 1][l], e); if (e && k > [22, 9, 1][l] * .62) continue; spike(m, add(p, [0, -.008, 0]), add(p, [rnd.range(-.02, .02), -.014, (e ? 1 : -1) * rnd.range(.05, .09)]), l ? .014 : .0065); } if (m.i.length) s.add(m, 'cloth', { tint: [1.6, 1.52, 1.45] });
  return s.shade({ rays: 24, reach: .2, dark: .5 });
}

/* ---------------------------------------------------------------- what hangs (origin where it is tied; everything below y = 0) */
// A body-long bundle: linen wound round and round, corded, the cloth's end gathered into the rope.
function shroud() {
  const rnd = rng(7), spine = y => [.03 * sin(y * 2.1), .035 * sin(y * 1.6 + 1)], girth = [[-2.62, .05], [-2.52, .12], [-2.3, .13], [-1.95, .135], [-1.6, .185], [-1.25, .2], [-.98, .235], [-.76, .19], [-.62, .125], [-.48, .145], [-.36, .1], [-.24, .045], [-.1, .055], [0, .03]], deep = [[-2.62, .1], [-2.45, .17], [-2.25, .13], [-1.6, .16], [-1.1, .165], [-.75, .14], [-.5, .14], [-.24, .045], [0, .03]], cords = [-.27, -.66, -1.22, -1.78, -2.24];
  const f = (x, y, z) => { const [cx, cz] = spine(y), [a] = along(girth, y), [b] = along(deep, y), px = x - cx, pz = z - cz, k = hypot(px / a, pz / b), l0 = hypot(px, pz), t = Math.atan2(px, pz); let d = l0 > 1e-4 ? (1 - 1 / (k || 1e-6)) * l0 : -min(a, b); const wind = (y * 5.2 + .1 * sin(t) + .16 * t / PI + noise(t, y * 2, 1, 3) * .16) % 1, lap = wind < 0 ? wind + 1 : wind; d -= .016 * (lap - .4) * smooth(-.25, -.45, y); d += .012 * abs(sin(t * 4 + y * 3)) * smooth(-.7, -.25, y); for (const c of cords) d += .022 * smooth(.055, .0, abs(y - c - .03 * sin(t + c * 9))); return max(d * .8, y - .0, -2.62 - y); };
  const T = linen({ seed: 17, stain: 1, base: [1.55, 1.48, 1.5], salt: (x, y) => .55 * smooth(-2.05, -2.5, y) }), sway = (x, y) => .42 * smooth(0, -2.5, y) ** 1.2, raw = welded(carve(f, [-.36, -2.68, -.3], [.36, .02, .3], .022));
  return lods(l => {
    const s = new Shape(); if (l < 2) s.add(boxUV(thin(raw, [1000, 260][l], l ? .08 : .03)), 'cloth', { tint: T, sway }); else s.add(put(lathe([[0, 0], [.09, .15], [.13, .7], [.2, 1.6], [.13, 2.05], [.04, 2.4], [0, 2.62]], 5), { at: [0, -2.62, 0], scale: [1.05, 1, .85] }), 'cloth', { tint: T, sway });
    if (l < 2) for (const c of cords) { const [cx, cz] = spine(c), [a] = along(girth, c), [b] = along(deep, c), pts = []; for (let k = 0; k <= [9, 6][l]; k++) { const t = k / [9, 6][l] * TAU, y = c + .03 * sin(t + c * 9); pts.push([cx + sin(t) * (a * .92), y, cz + cos(t) * (b * .92), l ? .015 : .0125]); } s.add(tube(pts, 3, { cap: false }), 'cloth', { tint: mul(ROPE, .75), sway }); }
    if (!l) for (const [t, y, long] of [[.6, -.68, .5], [3.6, -1.8, .42], [2, -2.26, .3]]) { const [a] = along(girth, y), [b] = along(deep, y); s.add(drape((u, v) => [sin(t) * (a + .01 + .05 * v) + cos(t) * (u - .5) * .07, y - v * long, cos(t) * (b + .01 + .05 * v) - sin(t) * (u - .5) * .07 + .02 * sin(v * 6)], 1, 4, .07, long), 'cloth', { tint: T, sway: (x, yy) => sway(x, yy) + .2 * smooth(0, .5, y - yy) }); }
    return s.shade({ rays: 40, reach: .35, dark: .32, ground: false });
  });
}
// A limb-long bundle, no more than that: linen round something that ends in a hand.
function hand() {
  const parts0 = [S.limb([0, -.3, 0], [.012, -.62, .01], .062, .05), S.limb([.012, -.62, .01], [.01, -.74, .015], .047, .056), S.limb([-.022, -.76, .02], [-.034, -.93, .036], .026, .017), S.limb([.004, -.77, .02], [.004, -.965, .05], .027, .018), S.limb([.032, -.76, .018], [.042, -.93, .045], .025, .016), S.limb([.05, -.7, .02], [.094, -.82, .06], .023, .015)], body = S.blend(.028, ...parts0), tie = S.limb([0, -.02, 0], [0, -.31, 0], .022, .05);
  const f = (x, y, z) => { const t = Math.atan2(x, z); let d = min(body(x, y, z), tie(x, y, z)); const w = ((y * 15 + .5 * sin(t) + .3 * noise(t, y * 4, 1, 3)) % 1 + 1) % 1; d -= .007 * (w - .4) * smooth(-.24, -.34, y); d += .006 * abs(sin(t * 4)) * smooth(-.36, -.28, y); d += .009 * smooth(.02, 0, abs(y + .3)) + .008 * smooth(.02, 0, abs(y + .635)); return max(d * .85, y); };
  const T = linen({ seed: 27, stain: 1.1, base: [1.5, 1.42, 1.44] }), sway = (x, y) => .3 * smooth(0, -.9, y), raw = welded(carve(f, [-.13, -1.02, -.12], [.15, .01, .13], .0105));
  return lods(l => {
    const s = new Shape(); if (l < 2) s.add(boxUV(thin(raw, [640, 170][l], l ? .1 : .04)), 'cloth', { tint: T, sway }); else s.add(put(lathe([[0, 0], [.05, .1], [.065, .3], [.06, .62], [.02, .9], [0, .98]], 4), { at: [0, -.98, 0] }), 'cloth', { tint: T, sway });
    if (l < 2) for (const [y, r] of [[-.3, .055], [-.635, .05]]) s.add(tube(Array.from({ length: 7 }, (_, k) => { const t = k / 6 * TAU; return [sin(t) * r, y + .006 * sin(t), cos(t) * r + .006, .007]; }), 3, { cap: false }), 'cloth', { tint: mul(ROPE, .75), sway });
    if (!l) s.add(drape((u, v) => [.05 + .03 * v + (u - .5) * .045, -.64 - v * .4, -.03 - .05 * v + .015 * sin(v * 7)], 1, 4, .05, .4), 'cloth', { tint: T, sway: (x, y) => .25 + .25 * smooth(-.64, -1, y) });
    return s.shade({ rays: 40, reach: .2, dark: .34, ground: false });
  });
}
// A string of small bronze suns, a bell between every two; there is always a little wind here.
function bells(l) {
  const s = new Shape(), rnd = rng(12), L = 1.75, sway = (x, y) => .5 * smooth(0, -L, y) ** 1.2, m = blank(); skin(m, null, (l ? [0, 1] : [0, .5, 1]).map(f => ({ p: [.012 * sin(f * 9), -f * L, 0], r: .007 * [1, 1.7, 3][l], w: 0 })), { sides: () => 3, rnd, end: 'tip' }); s.add(m, 'cloth', { tint: ROPE, sway });
  const green = k => (x, y, z, nx, ny) => { const f = noise(x * 40, y * 40, z * 40, 3); return mul(mix([1, 1, 1], [1.7, 1.5, 1.15], smooth(.1, .6, f)), k); };
  for (let k = 0; k < 6; k++) {
    const y = -.28 - k * .275, r = [.135, .1, .12, .09, .15, .105][k], a = rnd.range(-1.2, 1.2), tilt = rnd.range(-.12, .12), n = l ? 6 : 8, at = [.012 * sin(-y / L * 9), y, 0];
    if (l === 2) { const q = blank(); face(q, [[-r, 0, 0], [0, -r, 0], [r, 0, 0], [0, r, 0]]); face(q, [[-r, 0, 0], [0, r, 0], [r, 0, 0], [0, -r, 0]]); s.add({ ...q, c: undefined, w: undefined }, 'verdigris', { at, rot: [0, a, 0], sway: sway(0, y) }); continue; }
    const star = []; for (let j = 0; j < n * 2; j++) { const t = (j + .5) / (n * 2) * TAU, q = j % 2 ? r : r * .62; star.push([sin(-t) * q, cos(t) * q]); } s.add(extrude(star, .012), 'verdigris', { at, rot: [0, a, tilt], tint: green(1.05), sway });
    if (!l) s.add(put(lathe([[0, .022], [r * .3, .018], [r * .42, .004]], 8), { rot: [PI / 2, 0, 0] }), 'verdigris', { at, rot: [0, a, tilt], tint: green(1.4), sway });
    if (k < 5) s.add(warp(lathe(l ? [[0, .06], [.02, .045], [.034, 0]].reverse() : [[.036, 0], [.027, .012], [.022, .04], [.012, .058], [0, .062]], l ? 5 : 8), (...p) => p.slice(0, 3), 60), 'verdigris', { at: [at[0], y - .165, 0], tint: green(1.2), sway });
  }
  return s.shade({ rays: 20, reach: .12, dark: .5, ground: false });
}

await build(parts);
