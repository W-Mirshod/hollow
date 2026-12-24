// The Hollow: the shapes of the Broods, where the Hollow Mother's creatures grow: egg sacs, membranes on ribs, combs of
// cells, cords, shed skins. Rows and land: public/abyss/broods.js.
//
//   node scripts/abyss/build/broods.mjs [part ...]
//
// How a sac is made: a fine skin (some twenty thousand corners) pushed out by veins and by what lies pressed against it from
// inside; what lies inside is painted on it as a shadow (strokes, below), for the skin is thinnest where light comes through.
// Then it is thinned with an eye on its colours (less), so that the triangles gather along the shadows' edges.
// What grows here is grown: a folded limb, a hand too large, a row of teeth. Nothing curled, nothing small.
import { MeshoptSimplifier } from '../../plain/tools.mjs';
import { Shape, S, lathe, tube, put, carve, compact, normals, rng, noise, fbm, clamp, lerp, smooth, build } from '../kit.mjs';

const PI = Math.PI, TAU = PI * 2, hyp = Math.hypot;
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const unit = a => { const l = hyp(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* ---------------------------------------------------------------- colours (multipliers on the surfaces) */
// (the hide's own colour is an orange brown; these pull it toward mauve, grey rose, ochre, bruise and wax. They are pale: the
// cold light from above must be enough to read them by)
const MAUVE = [1.5, 1.42, 2], ROSE = [1.92, 1.78, 2], OCHRE = [1.95, 1.9, 1.42], BRUISE = [.66, .6, 1.3], WAX = [2, 2, 1.85], DEEP = [.24, .17, .3];
const AMBER = [1.6, 1.5, .5], SHADOW = [.16, .1, .1];      // rotten light behind the skin, and what stands before it
const LIFE = .035;                                         // what living skin gives of itself: too little to see, enough to keep it warm in the dark
const BONE = [1.36, 1.14, 1.02];
// Living skin at a point: bruised at the foot, mauve, then rose, waxy where it is stretched. up: 0 at its foot, 1 at its top.
function skinTint(x, y, z, up, seed, s = 1) {
  const n = fbm(x / s * 1.7, y / s * 1.3, z / s * 1.7, seed, 3), f = noise(x / s * 6, y / s * 6, z / s * 6, seed + 9);
  let c = mix(MAUVE, ROSE, smooth(.15, .7, up + n * .35)); c = mix(c, OCHRE, smooth(.05, .5, n + up * .2) * .7); c = mix(c, BRUISE, smooth(.1, .55, -n + f * .12) * .75);
  c = mix(c, DEEP, smooth(.2, 0, up + n * .06) * .7); return mul(c, 1 + f * .1);
}
const boneTint = (seed, s = 1, foot = .6) => (x, y, z) => { const n = fbm(x / s, y / s, z / s, seed, 3); let c = mix(BONE, [1.06, .76, .6], smooth(-.1, .6, n) * .7); c = mix(c, [.42, .26, .25], smooth(foot, 0, y + n * foot * .6) * .85); return mul(c, 1 + noise(x * 9 / s, y * 3 / s, z * 9 / s, seed + 4) * .1); };

/* ---------------------------------------------------------------- fine skins */
// A skin over a grid: at(u, v) -> [x, y, z]. round: u runs all the way round (0 and 1 meet). push(p, n, u, v) -> metres it is
// swollen by, paint(p, n, u, v) -> [r, g, b, glow], keep(p, u, v) -> a hole where negative; w, h: metres of texture along u
// and v. mark(p, u, v): what push and paint both need of a place, worked out once before it swells (their last argument).
function skin(at, nu, nv, { round = false, mark, push, paint, keep, w = 3, h = 3, flip = false } = {}) {
  const R = nu + 1, N = R * (nv + 1), P = new Float64Array(N * 3), Q = new Float64Array(N * 3), m = { p: [], n: [], uv: [], i: [], c: [] }, id = (i, j) => (j * R + i) * 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.set(at(round && i === nu ? 0 : i / nu, j / nv), id(i, j));
  const face = () => {
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = id(i ? i - 1 : round ? nu - 1 : 0, j), b = id(i < nu ? i + 1 : round ? 1 : nu, j), c = id(i, Math.max(0, j - 1)), d = id(i, Math.min(nv, j + 1)), ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[d] - P[c], vy = P[d + 1] - P[c + 1], vz = P[d + 2] - P[c + 2], o = id(i, j), f = flip ? -1 : 1;
      let n = [(uy * vz - uz * vy) * f, (uz * vx - ux * vz) * f, (ux * vy - uy * vx) * f]; n = unit(n); Q[o] = n[0]; Q[o + 1] = n[1]; Q[o + 2] = n[2];
    }
    // (where a round skin closes in one point, that point looks the way its last ring does on the whole)
    if (round) for (const [j, e] of [[0, 1], [nv, nv - 1]]) { const a = id(0, j), b = id(nu >> 1, j); if (hyp(P[a] - P[b], P[a + 1] - P[b + 1], P[a + 2] - P[b + 2]) > 1e-6) continue; const n = [0, 0, 0]; for (let i = 0; i < nu; i++) for (let k = 0; k < 3; k++) n[k] += Q[id(i, e) + k]; const m = unit(n); for (let i = 0; i <= nu; i++) for (let k = 0; k < 3; k++) Q[id(i, j) + k] = m[k]; }
  };
  face();
  const p = o => [P[o], P[o + 1], P[o + 2]], q = o => [Q[o], Q[o + 1], Q[o + 2]], F = [];
  if (mark) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) F.push(mark(p(id(i, j)), i / nu, j / nv));
  if (push) { const D = new Float64Array(N); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const o = id(i, j); D[o / 3] = push(p(o), q(o), i / nu, j / nv, F[o / 3]); } for (let o = 0; o < N; o++) { const s = round && o % R === nu ? D[o - nu] : D[o]; for (let k = 0; k < 3; k++) P[o * 3 + k] += Q[o * 3 + k] * s; } face(); }
  const open = keep ? new Float64Array(N) : null; if (keep) for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) open[id(i, j) / 3] = keep(p(id(i, j)), i / nu, j / nv);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const o = id(i, j); m.p.push(...p(o)); m.n.push(...q(o)); m.uv.push(i / nu * w, j / nv * h); m.c.push(...(paint ? paint(p(o), q(o), i / nu, j / nv, F[o / 3]) : [1, 1, 1, 0])); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * R + i, b = a + 1, c = a + R, d = c + 1; for (const t of [[a, b, c], [b, d, c]]) { if (open && t.some(v => open[v] < 0)) continue; m.i.push(...(flip ? [t[0], t[2], t[1]] : t)); } }
  return keep ? compact(m) : m;
}
// Fewer triangles, keeping form and paint: `count` to aim for. ink: how much the paint weighs against the form.
function less(m, count, ink = .5) {
  if (m.i.length / 3 <= count) return m;
  const n = m.p.length / 3, A = new Float32Array(n * 7); for (let v = 0; v < n; v++) { for (let k = 0; k < 3; k++) { A[v * 7 + k] = m.n[v * 3 + k]; A[v * 7 + 3 + k] = m.c ? m.c[v * 4 + k] : 0; } A[v * 7 + 6] = m.c ? m.c[v * 4 + 3] : 0; }
  const I = Uint32Array.from(m.i), p = Float32Array.from(m.p); let [idx] = MeshoptSimplifier.simplifyWithAttributes(I, p, 3, A, 7, [.3, .3, .3, ink, ink, ink, ink], null, count * 3, 1, []);
  if (idx.length > count * 5) [idx] = MeshoptSimplifier.simplifySloppy(I, p, 3, null, count * 3, 1);
  return compact({ ...m, i: Array.from(idx) });
}
const flipped = (m, fn) => { const o = { ...m, n: m.n.map(v => -v), i: m.i.slice(), c: m.c ? m.c.slice() : new Array(m.p.length / 3).fill([1, 1, 1, 0]).flat() }; for (let t = 0; t < o.i.length; t += 3) [o.i[t + 1], o.i[t + 2]] = [o.i[t + 2], o.i[t + 1]]; if (fn) for (let v = 0; v < o.p.length / 3; v++) { const c = fn(o.c.slice(v * 4, v * 4 + 4), o.p.slice(v * 3, v * 3 + 3)); for (let k = 0; k < 4; k++) o.c[v * 4 + k] = c[k]; } return o; };
// Moves a finished piece and hands it back with its paint.
const moved = (m, o) => ({ ...put(m, o), c: m.c });

// Gathers fine pieces and gives the three levels: add(mesh, layer, [n0, n1, n2], options of Shape.add; a count of 0 leaves it out).
class Work {
  constructor() { this.list = []; }
  add(m, layer, n, o) { this.list.push([m, layer, n, o]); return this; }
  // twice(m, ...): a thin skin seen from both sides, the inner one painted by `inner`
  twice(m, layer, n, o, inner = c => [c[0] * .62, c[1] * .55, c[2] * .6, c[3]], under = layer) { this.list.push([m, layer, n, o, inner, under]); return this; }
  done({ reach = 1.4, dark = .3 } = {}) {
    return [0, 1, 2].map(l => {
      const s = new Shape();
      for (const [m, layer, n, o, inner, under] of this.list) { if (!n[l]) continue; const q = typeof m === 'function' ? m(l) : less(m, n[l], o?.ink); s.add(q, layer, o); if (inner) s.add(flipped(q, inner), under, o); }
      return s.shade({ rays: l ? 24 : 40, reach, dark });
    });
  }
}

// Points on a smooth curve through `pts`, n to a span.
function curve(pts, n = 8) { const out = []; for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < n; s++) { const t = s / n, P = k => pts[clamp(k, 0, pts.length - 1)], a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2); out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); } out.push(pts[pts.length - 1].slice()); return out; }
// A cord, a stalk, a finger: a skin round a line of points. r(angle, share of the way, metres along) -> radius; paint as in skin,
// with the metres along as its last argument.
function hose(line, nu, nv, { r, paint, push, w = 1.5, h, closed = false }) {
  const N = line.length, len = [0]; for (let k = 1; k < N; k++) len.push(len[k - 1] + hyp(...line[k].map((v, j) => v - line[k - 1][j]))); const all = len[N - 1], F = []; let side = null, k = 1;
  for (let j = 0; j <= nv; j++) {
    const s = j / nv * all; while (k < N - 1 && len[k] < s) k++; const t = (s - len[k - 1]) / (len[k] - len[k - 1] || 1), a = line[k - 1], b = line[k], p = a.map((v, q) => lerp(v, b[q], t)), d = unit(b.map((v, q) => v - a[q]));
    if (!side) side = unit(Math.abs(d[1]) < .9 ? [d[2], 0, -d[0]] : [1, -d[0], 0]); side = unit(side.map((v, q) => v - d[q] * (side[0] * d[0] + side[1] * d[1] + side[2] * d[2])));
    F.push({ p, s, a: side, b: [d[1] * side[2] - d[2] * side[1], d[2] * side[0] - d[0] * side[2], d[0] * side[1] - d[1] * side[0]] });
  }
  if (closed) { const A = F[0], Z = F[nv], c = A.a.reduce((q, v, j) => q + v * Z.a[j], 0), e = A.a.reduce((q, v, j) => q + v * Z.b[j], 0), off = Math.atan2(e, c); F.forEach((f, j) => { f.turn = off * j / nv; }); }     // (a ring's end must meet its beginning)
  return skin((u, v) => { const f = F[Math.round(v * nv)], t = u * TAU, g = t + (f.turn || 0), q = r(t, v, f.s), c = Math.cos(g) * q, e = Math.sin(g) * q; return [0, 1, 2].map(j => f.p[j] + f.a[j] * c + f.b[j] * e); }, nu, nv, { round: true, w, h: h || all, push, paint: paint && ((p, n, u, v) => paint(p, n, u, v, v * all)) });
}
// Folds like a brain's: 0 in the creases, 1 on the lobes; s: how wide one is, metres.
const brain = (x, y, z, s, seed) => { const q = noise(x / s * .5, y / s * .5, z / s * .5, seed + 1) * 1.6; return Math.min(1, Math.abs(noise(x / s + q, y / s + q * .7, z / s - q, seed)) * 3.4) ** .6; };

/* ---------------------------------------------------------------- what presses from inside */
// A stroke: a chain of points [turn round the sac in degrees, height, radius] with ink (how dark), soft (metres over which its
// edge fades: near the skin sharp, deeper in blurred) and press (metres the skin is pushed out by it). With `lift` it takes shadow
// away instead: the holes of a skull.
// The surface it lies on is given by on(deg, y) -> [x, y, z]; strokes() returns f(x, y, z) -> [shadow 0..1, metres pushed].
function strokes(list, on) {
  const seg = [];
  for (const { pts, ink = .95, soft = .025, press = .02, lift } of list) for (let k = 1; k < pts.length; k++) { const a = pts[k - 1], b = pts[k], n = Math.max(1, Math.ceil(hyp((a[0] - b[0]) / 14, (a[1] - b[1]) / .16))); for (let s = 0; s < n; s++) { const e = t => { const q = a.map((v, j) => lerp(v, b[j], t)); return [...on(q[0], q[1]), q[2]]; }; seg.push([e(s / n), e((s + 1) / n), ink, soft, press, lift]); } }
  return (x, y, z) => {
    let dark = 0, out = 0, hole = 1;
    for (const [a, b, ink, soft, press, lift] of seg) {
      const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy + (z - a[2]) * dz) / (dx * dx + dy * dy + dz * dz || 1)), r = lerp(a[3], b[3], t), d = hyp(x - a[0] - dx * t, y - a[1] - dy * t, z - a[2] - dz * t);
      if (d > r * 2.2 + soft) continue; if (lift) { hole = Math.min(hole, 1 - ink * smooth(r + soft * .5, r - soft * .5, d)); continue; } dark = Math.max(dark, ink * smooth(r + soft * .5, r - soft * .5, d)); out = Math.max(out, press * (1 - clamp(d / (r * 2.2)) ** 2) ** 2);
    }
    return [dark * hole, out];
  };
}
// A hand too large, laid flat against the skin: palm at (deg, y), four fingers and a thumb of `size` metres overall. turn: degrees
// its fingers lean from upright; per: degrees a metre at that height; hand: 1 or -1.
function hand(deg, y, size, { turn = 0, per = 100, side = 1, ink = .96, spread = 1, soft = .02, press = .03, curl = 0 } = {}) {
  const a0 = turn * PI / 180, P = (u, v, r) => [deg + (u * Math.cos(a0) + v * Math.sin(a0)) * size * per, y + (v * Math.cos(a0) - u * Math.sin(a0)) * size, r * size], out = [], o = { ink, soft, press };
  out.push({ pts: [P(-.07 * side, -.02, .085), P(.0, .1, .1), P(.09 * side, -.02, .075)], ...o }, { pts: [P(.0, .0, .09), P(.0, -.14, .06)], ...o });
  [[-.13, .15, -.26, .62], [-.045, .19, -.08, .78], [.045, .18, .09, .74], [.125, .13, .25, .56]].forEach(([u, v, e, l], k) => {
    const tip = v + l * (1 - curl * .3), bend = (k % 2 ? 1 : -1) * .015, E = e * spread; u *= side;
    out.push({ pts: [P(u, v - .06, .042), P(lerp(u, E * side, .42) + bend, lerp(v, tip, .42), .036), P(lerp(u, E * side, .46) + bend, lerp(v, tip, .47), .046), P(lerp(u, E * side, .76) - bend, lerp(v, tip, .76), .03), P(E * side, tip - .05, .03), P(E * side * 1.03, tip, .012)], ...o });
  });
  out.push({ pts: [P(.1 * side, -.06, .05), P(.27 * side, .08, .042), P(.36 * side, .26, .034), P(.4 * side, .38, .012)], ...o });
  return out;
}
// A limb folded on itself: from its root to a knob of a joint and back along itself to a long foot. `size`: how long each half is.
function limb(deg, y, size, { turn = 0, per = 100, ink = .93, soft = .045, press = .04, open = .5 } = {}) {
  const at = (x, v) => { const a = turn * PI / 180, u = x * Math.cos(a) + v * Math.sin(a), w = v * Math.cos(a) - x * Math.sin(a); return [deg + u * size * per, y + w * size]; }, P = (x, v, r) => [...at(x, v), r * size], K = [Math.sin(open), Math.cos(open)], o = { ink, soft, press }, F = [K[0] * 2 - .06, .1];
  return [{ pts: [P(0, 0, .17), P(K[0] * .35, K[1] * .35, .19), P(K[0] * .85, K[1] * .85, .1), P(K[0], K[1], .13), P(K[0] * 1.1, K[1] * .93, .11)], ...o }, { pts: [P(K[0] * 1.08, K[1] * .95, .1), P(K[0] * 1.35, K[1] * .62, .1), P(K[0] * 1.8, K[1] * .22, .055), P(...F, .075)], ...o },
    ...[[.3, -.2], [.42, -.06], [.4, .1]].map(([x, v]) => ({ pts: [P(...F, .05), P(F[0] + x * .55, F[1] + v * .4, .04), P(F[0] + x, F[1] + v, .012)], ...o, soft: soft * .6 }))];
}
// Two rows of long teeth shut on one another: jaws at (deg, y), `wide` metres across, bent like a smile by `bow`.
function teeth(deg, y, wide, { n = 9, long = .13, per = 100, bow = .1, tilt = 0, ink = .95, press = .02 } = {}) {
  const out = [], at = (u, v) => { const x = (u - .5) * wide, b = bow * (4 * (u - .5) ** 2) * wide; return [deg + x * per, y + b + v + x * tilt]; }, jaw = s => ({ pts: Array.from({ length: 7 }, (_, k) => [...at(k / 6, s * (long * .95 + .03)), .045 + .025 * Math.sin(k / 6 * PI)]), ink, soft: .04, press });
  out.push(jaw(1), jaw(-1));
  for (let k = 0; k < n; k++) { const u = (k + .5) / n, l = long * (.75 + .5 * Math.abs(Math.sin(k * 2.4))), w = wide / n * .36; out.push({ pts: [[...at(u, long), w], [...at(u + .004, long * .3), w * .75], [...at(u + .01, long - l * 1.5), .003]], ink, soft: .012, press: .006 }); const q = u + .5 / n; if (k < n - 1) out.push({ pts: [[...at(q, -long), w], [...at(q, -long * .3), w * .75], [...at(q - .008, -long + l * 1.45), .003]], ink, soft: .012, press: .006 }); }
  return out;
}

/* ---------------------------------------------------------------- eggs */
// Veins that climb from the foot, wander and fork: chains on the surface on(deg, y).
function veins(R, n, h, { r = .016, from = .02, to = .82, wander = 26, fork = .5 } = {}) {
  const out = [];
  const grow = (deg, y, top, w, q) => { const pts = [[deg, y, w]]; let d = deg, k = 0; while (y < top && w > .003) { y += h * R.range(.07, .12); d += R.range(-wander, wander) * .7; w *= .86; pts.push([d, y, w]); if (q < 2 && k++ > 0 && R() < fork) grow(d + R.range(-6, 6), y, Math.min(top, y + h * R.range(.2, .45)), w * .75, q + 1); } out.push({ pts, ink: .9, soft: w + .006, press: .014 }); };
  for (let k = 0; k < n; k++) grow((k + R.range(-.3, .3)) / n * 360, from * h, h * R.range(.55, to), r * R.range(.7, 1.2), 0); return out;
}
// The outline of a sac, [radius, height] as shares: broad and low, a neck, folded lips, the slit's bottom.
const SAC = [[.8, 0], [.93, .07], [1, .2], [1, .34], [.93, .48], [.8, .62], [.62, .75], [.46, .85], [.38, .915], [.36, .965], [.28, 1], [.15, .975], [.0, .93]];
const DROP = [[0, 0], [.42, .012], [.74, .06], [.94, .15], [1, .27], [.96, .4], [.84, .53], [.66, .65], [.48, .76], [.33, .86], [.22, .94], [.15, 1]];   // one that hangs by its neck
const along = (list, t) => { const f = clamp(t) * (list.length - 1), i = Math.min(list.length - 2, f | 0), g = f - i, P = k => list[clamp(k, 0, list.length - 1)]; return [0, 1].map(k => { const a = P(i - 1)[k], b = P(i)[k], c = P(i + 1)[k], d = P(i + 2)[k]; return .5 * (2 * b + (c - a) * g + (2 * a - 5 * b + 4 * c - d) * g * g + (3 * b - a - 3 * c + d) * g * g * g); }); };
// One sac standing at the origin: r, h metres. inside: strokes(per) for what lies in it; light: 0..1 how much comes through;
// lean [x, z]; lips: how many folds its mouth is drawn into (never four); feet: how far its roots spread.
function sac({ r = .43, h = 1.3, seed = 1, lean = [0, 0], lips = 5, feet = .22, light = 0, inside, vein = 8, nu = 150, nv = 130, squash = 1, glowAt = .42, big = 1, drop = false } = {}) {
  const SHAPE = drop ? DROP : SAC;
  const R = rng(seed), roots = [3, 5, 8].map(k => [k, R() * TAU, R.range(.5, 1)]);
  const base = (a, t) => {
    const [pr, py] = along(SHAPE, t), y = py * h, foot = drop ? 0 : smooth(.16, 0, t), top = smooth(.72, .93, t) * (drop ? .5 : 1), root = roots.reduce((s, [k, p, w]) => s + Math.cos(a * k + p) * w, 0) / 2;
    let q = pr * r * (1 + noise(Math.cos(a) * 1.4, y / h * 2.2, Math.sin(a) * 1.4, seed + 3) * .09); q += r * feet * foot * (.45 + root * .75);
    const fold = Math.abs(Math.cos(a * lips / 2 + .6 + seed)) ** .7; q *= 1 - top * (1 - fold) * .34; const yy = y - top * (1 - fold) * h * .035 + (t > .72 ? Math.cos(a + seed) * top * h * .018 : 0);
    const k = clamp(drop ? 1 - y / h : y / h) ** 1.6; return [Math.sin(a) * q + lean[0] * k, Math.max(0, yy), Math.cos(a) * q * squash + lean[1] * k];
  };
  // (strokes name a height; the outline is a curve, so t is looked up)
  const T = Array.from({ length: 101 }, (_, k) => along(SHAPE, k / 100)[1]), tOf = y => { const v = y / h; let k = 1; while (k < (drop ? 100 : 82) && T[k] < v) k++; return (k - 1 + clamp((v - T[k - 1]) / (T[k] - T[k - 1] || 1))) / 100; }, on = (deg, y) => base(deg * PI / 180, tOf(y));
  const V = strokes(veins(R, vein, h, { r: .017 * big }), on), per = 57.3 / r, I = strokes(inside ? inside(per) : [], on), reps = Math.max(1, Math.round(r * TAU / 1.5)) * 1.5;
  return skin((u, t) => base(u * TAU, t), nu, nv, {
    round: true, w: reps, h: h * 1.15,
    mark: p => [V(...p), I(...p)],
    push: (p, n, u, t, [v, d]) => v[1] + d[1] + (t > .02 && t < .97 ? fbm(p[0] * 5 / big, p[1] * 5 / big, p[2] * 5 / big, seed, 3) * .012 * big : 0),
    paint: (p, n, u, t, [[v], [d]]) => {
      const up = p[1] / h, a = u * TAU, fold = Math.abs(Math.cos(a * lips / 2 + .6 + seed)) ** .7, lip = drop ? 0 : smooth(.8, .95, t); let c = skinTint(p[0], p[1], p[2], drop ? .35 + up * .5 : up, seed, h);
      c = mix(c, WAX, smooth(.72, .92, t) * smooth(.2, .8, fold) * .8); c = mix(c, DEEP, lip * (1 - fold) * .9 + (drop ? 0 : smooth(.955, 1, t) * .8));
      if (!light) return [...mix(mix(c, mul(BRUISE, .7), v * .8), SHADOW, d * .6), LIFE * smooth(.1, .5, up)];
      const g = light * (drop ? 1 : smooth(.06, .3, up)) * smooth(.93, .6, up) * (.75 + .5 * noise(p[0] * 3, p[1] * 3, p[2] * 3, seed + 5)) * smooth(glowAt * 2.6, 0, Math.abs(up - glowAt));
      c = mix(c, AMBER, clamp(g / light) * .85); c = mix(c, mul(c, .42), v * .75); return [...mix(c, SHADOW, d), g * (1 - d * .55)];
    }
  });
}

/* ---------------------------------------------------------------- larger works */
// A mesh's normals made anew after its corners were moved by hand (its paint and corners stay as they are).
function again(m) {
  const n = new Array(m.p.length).fill(0), P = m.p, at = new Map(), key = Array.from({ length: P.length / 3 }, (_, v) => { const k = (P[v * 3] * 5e3 | 0) + ',' + (P[v * 3 + 1] * 5e3 | 0) + ',' + (P[v * 3 + 2] * 5e3 | 0); let j = at.get(k); if (j === undefined) at.set(k, j = v); return j; });
  for (let t = 0; t < m.i.length; t += 3) { const [a, b, c] = [m.i[t] * 3, m.i[t + 1] * 3, m.i[t + 2] * 3], ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], q = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]; for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[key[v / 3] * 3 + k] += q[k]; }
  return { ...m, n: key.flatMap(j => unit([n[j * 3], n[j * 3 + 1], n[j * 3 + 2]])) };
}

// A skin between two ribs. lit: it glows, and something stands behind it that is not there. great: three times as large, its
// hem high enough to walk under, and what lies in it fills it from edge to edge.
function membrane(lit, great = 0) {
  const w = new Work(), K = great ? 3 : 1, H = 4.7, seed = great ? 9 : lit ? 6 : 2, large = m => great ? { ...moved(m, { scale: K }), uv: m.uv.map(v => v * K * .6) } : m, R = rng(seed), bow = (t, s) => s * (2.05 + .62 * Math.sin(t * PI * .86 + .1) + (s > 0 ? .1 : -.05) * Math.sin(t * 5)), lean = (t, s) => (s > 0 ? .2 : -.16) * Math.sin(t * 2.4);
  for (const s of [-1, 1]) w.add(large(hose(curve(Array.from({ length: 9 }, (_, k) => { const t = k / 8 * (s > 0 ? 1.12 : 1.04); return [bow(t, s), -.25 + t * (H + .35), lean(t, s)]; }), 5), 12, 60, { r: (a, t) => lerp(.24, .03, t ** 1.7) * (.74 + .3 * Math.abs(Math.sin(a + .5))) * (1 + .35 * smooth(.1, 0, t)), w: 1.6, paint: p => [...boneTint(20 + s, 1.3, 1.2)(...p), 0] })), 'bone', great ? [420, 130, 30] : [260, 80, 20]);
  // hem and head hang free between their fastenings; it bellies a little
  const at = (u, v) => { const c = u * 2 - 1, foot = (great ? .85 : .12) + .5 * (1 - c * c) * (.6 + .4 * Math.abs(Math.sin(u * 9 + 1))), head = H - .1 - 1.25 * (1 - c ** 4) ** 1.4 * (.75 + .25 * Math.sin(u * 7)), y = lerp(lerp(great ? .85 : .12, foot, lit ? .4 : 1), head, v), t = clamp((y + .25) / (H + .35)); return [lerp(bow(t, -1), bow(t, 1), u), y, lerp(lean(t, -1), lean(t, 1), u) + .3 * (1 - c * c) * Math.sin(v * PI) * (lit ? -1 : 1) + noise(u * 3, v * 3, 1, seed) * .1 * (1 - c * c)]; };
  const cusp = (u, v) => .012 + .05 * Math.abs(Math.sin(v * PI * (lit ? 4 : 5) + .8)) ** .8, near = u => Math.min(u, 1 - u);
  const holes = lit ? [[.84, .86, .05, .06], [.13, .14, .05, .07]] : [[.3, .62, .1, .2], [.44, .38, .05, .11], [.76, .3, .08, .1], [.7, .74, .05, .06]];
  const hole = (p, u, v) => { let d = near(u) - cusp(u, v) * smooth(0, .02, near(u) + .001) * (near(u) < .07 ? 1 : 0) + .004; for (const [a, b, r, q] of holes) d = Math.min(d, (hyp((u - a) / r, (v - b) / q) - 1 + noise(u * 16, v * 13, 3, 5) * .55) * .1); return d; };
  // something tall: a long head held low between its shoulders, both hands flat against the skin
  const sx = .1, F = [];
  const body = (pts, o) => F.push({ pts, soft: .13, press: .02, ink: .93, ...o });
  if (great) {
    // a skull low on the left, turned to look along the skin; a back like a hill; an arm that comes round and lays its hand flat
    body([[-1.44, 2.9, .22], [-1.16, 3.12, .36], [-.68, 3.2, .38], [-.26, 2.98, .26]], { soft: .07 }); body([[-1.6, 2.86, .1], [-1.66, 2.56, .11], [-1.3, 2.6, .17], [-.86, 2.62, .16]], { soft: .05 }); body([[-.74, 2.62, .12], [-.92, 2.16, .12], [-1.3, 1.98, .1], [-1.62, 2.02, .07]], { soft: .05 });
    F.push(...teeth(-1.36, 2.28, .62, { per: 1, n: 7, long: .14, press: .02, bow: 0 }).slice(2), { pts: [[-1.42, 2.84, .13], [-1.32, 2.87, .12]], lift: true, soft: .05, ink: .85 }, { pts: [[-1.68, 2.66, .035], [-1.63, 2.74, .02]], lift: true, soft: .03, ink: .8 });
    body([[-.3, 2.7, .24], [.1, 2.7, .3], [.62, 2.98, .34], [1.2, 3.0, .36], [1.75, 2.6, .34], [2.2, 1.9, .3]], { soft: .16 });
    body([[1.3, 2.9, .24], [1.5, 2.2, .16], [1.46, 1.5, .17], [1.3, 1.3, .16], [.9, 1.42, .12], [.5, 1.6, .09]], { soft: .08, press: .05 }); F.push(...hand(.36, 1.64, 1.2, { per: 1, turn: -62, side: 1, soft: .025, press: .06 }));
  } else if (lit) {
    body([[sx + .3, 0, .13], [sx + .12, .75, .11], [sx + .22, 1.35, .15]]); body([[sx - .34, 0, .12], [sx - .5, .7, .1], [sx - .08, 1.36, .16]]);                      // legs, the knees apart
    body([[sx + .06, 1.3, .2], [sx - .06, 1.75, .17], [sx - .02, 2.2, .26], [sx + .04, 2.5, .3]]); body([[sx - .56, 2.62, .12], [sx, 2.66, .2], [sx + .6, 2.5, .13]]);
    body([[sx + .02, 2.72, .13], [sx - .14, 3.02, .14], [sx - .36, 3.16, .16], [sx - .62, 3.02, .11], [sx - .78, 2.84, .05]], { soft: .08 });                             // the long head, turned aside
    for (const [s, e, h, turn] of [[-1, [-1.3, 1.9], [-1.24, 2.72], -6], [1, [1.42, 1.98], [1.2, 2.66], 16]]) { body([[sx + s * .56, 2.56, .12], [sx + e[0], e[1], .085], [sx + h[0], h[1] - .1, .06]], { soft: .07, press: .05 }); for (const q of hand(0, 0, .92, { per: 1, turn, side: -s, soft: .02, press: .05 })) F.push({ ...q, pts: q.pts.map(([a, b, r]) => [sx + h[0] + a, h[1] + b, r * 1.05]) }); }
  }
  const on = (x, y) => { let v = clamp(y / 3.5), u = .5; for (let k = 0; k < 6; k++) { u = clamp(u + (x - at(u, v)[0]) / 5); v = clamp(v + (y - at(u, v)[1]) / 3.9); } return at(u, v); };
  const I = strokes(F, on), V = strokes(Array.from({ length: lit ? 7 : 11 }, (_, k) => { const s = k % 2 ? 1 : 0, pts = []; let u = s ? .985 : .015, v = R.range(.08, .9), r = .05; for (let j = 0; j < 9; j++) { pts.push([u, v, r]); u += (s ? -1 : 1) * R.range(.03, .075); v = clamp(v + R.range(-.06, .07), .02, .97); r *= .82; } return { pts, ink: .85, soft: .04, press: .03 }; }), at);
  w.twice(large(skin(at, 170, 150, { w: 4.5, h: 4.5, keep: hole, mark: p => [I(...p), V(...p)], push: (p, n, u, v, [i, q]) => i[1] + q[1] + fbm(p[0] * 2, p[1] * 2, 0, 3, 3) * .03, paint: (p, n, u, v, [i, q]) => {
    const edge = smooth(.09, 0, Math.min(near(u), v + .02, 1.02 - v)); let c = skinTint(p[0], p[1], p[2], .25 + v * .5, 33 + seed, 2.4); c = mix(c, WAX, edge * .5); c = mix(c, DEEP, q[0] * .75 + smooth(.03, 0, hole(p, u, v)) * .3);
    if (!lit) return [...c, LIFE]; const g = .42 * (great ? .8 * smooth(3.2, .9, hyp(p[0] * 1.1, (p[1] - 2.3) * 1.2)) : smooth(2.6, .5, hyp((p[0] - sx) * .95, (p[1] - 2.2) * .95))) * (1 - edge * .7) * (.85 + .4 * noise(p[0] * 1.6, p[1] * 1.6, 2, 7)); c = mix(c, AMBER, clamp(g / .42) * .85); c = mix(c, mul(c, .5), q[0] * .7); return [...mix(c, SHADOW, i[0]), g * (1 - .6 * i[0])];
  } })), 'hide', [great ? 1700 : lit ? 1350 : 760, lit ? 400 : 230, lit ? 180 : 64], { sway: x => .12 * smooth(2.4, .6, Math.abs(x / K)) }, c => lit ? c : [c[0] * .92, c[1] * .74, c[2] * .74, 0]);
  return w.done({ reach: 1.2 * K });
}

// A comb of six-sided cells as wasps build, each large enough for one of them: open, shut, broken out of. In a wall (its
// back is the cells' own round ends) or, with tower, all round a core.
//   shape(u, v) > 0 where cells stand; full: share of shut ones; lit: how many of those hold light
function comb({ seed, cols, rows, size, deep, full, lit, shape, tower }) {
  const R = rng(seed), w = new Work(), rowH = size * .866, r = size / Math.sqrt(3), bend = (u, v, s) => noise(u * .7, v * .7, s, seed) * .16, round = cols * size;
  const girth = v => (.62 + .42 * Math.sin(clamp((v - .4) / (rows * rowH)) * PI) ** .8);
  const map = tower
    ? (u, v, d) => { const a = u / round * TAU + v * .05, k = v / (rows * rowH), q = girth(v) * round / TAU * 1.08 + d * (.75 + .4 * Math.sin(k * PI)) + bend(Math.cos(a) * 2, v, 1) * .8; return [Math.sin(a) * q + Math.sin(v * .5) * .16, v + .35 + bend(Math.cos(a) * 2, v, 3) * .6, Math.cos(a) * q]; }
    : (u, v, d) => { const k = 1 + .02 * v; return [(u + bend(u, v, 1)) * k, v + bend(u, v, 2) * .8, deep / 2 + d + .22 * Math.cos(u * .8) - .1 * Math.sin(v * 1.1) + bend(u, v, 3) * 1.2]; };
  const cells = [], has = new Map();
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols + (tower ? 0 : 1); i++) { const u = tower ? (i + (j % 2) / 2) * size : (i - cols / 2 + (j % 2) / 2) * size, v = (j + .5) * rowH; if (!tower && shape(u, v) < .12) continue; const c = { u, v, i, j, kind: R() < full ? 'shut' : R() < .4 ? 'torn' : 'open', h: R() }; cells.push(c); has.set(i + ',' + j, c); }
  const shut = cells.filter(c => c.kind === 'shut'), face = tower ? shut : shut.filter(c => c.v > 1 && c.v < 4.4); for (let k = 0; k < lit && face.length; k++) face[Math.floor((k + .5) / lit * face.length)].lit = .42;
  // (the cell across each of the six edges; corners run from 30 degrees up)
  const beside = c => { const o = c.j % 2, I = i => tower ? (i + cols) % cols : i; return [[c.i + o, c.j + 1], [c.i + o - 1, c.j + 1], [c.i - 1, c.j], [c.i + o - 1, c.j - 1], [c.i + o, c.j - 1], [c.i + 1, c.j]].map(([i, j]) => has.has(I(i) + ',' + j)); };
  const corner = (c, k, s, d) => { const a = (30 + 60 * k) * PI / 180; return map(c.u + Math.cos(a) * r * s, c.v + Math.sin(a) * r * s, d); };
  const paper = (p, dark = 0) => { const n = fbm(p[0] * 1.1, p[1] * 2.2, p[2] * 1.1, seed + 3, 3), band = noise(p[0] * .8, p[1] * 7, p[2] * .8, seed + 4); let c = mix([1.9, 1.75, 1.35], MAUVE, smooth(-.1, .5, n)); c = mix(c, OCHRE, smooth(.1, .5, band) * .5); c = mix(c, BRUISE, smooth(1, .1, p[1] + n) * .8); return mix(c, [.22, .14, .16], dark); };
  // rings of a cell from its shared edge inward: [share of its width, depth, how dark]
  const RINGS = [[[1, 0, 0], [.95, .07, 0], [.84, .05, .1], [.8, -.2, .55], [.66, -deep * .86, .97]], [[1, 0, 0], [.88, .05, .05], [.76, -deep * .6, .92]], [[1, .02, .3]]];
  w.add(l => {
    const m = { p: [], n: [], uv: [], i: [], c: [] }, V = (p, t, uv) => { m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(...uv); m.c.push(...paper(p, t), LIFE * (1 - t)); return m.p.length / 3 - 1; };
    for (const c of cells) {
      const rings = RINGS[l].map(([s, d, t]) => Array.from({ length: 7 }, (_, k) => V(corner(c, k, s, d), t, [c.u + Math.cos(k * PI / 3 + .52) * r * s, c.v + Math.sin(k * PI / 3 + .52) * r * s + d])));
      for (let q = 1; q < rings.length; q++) for (let k = 0; k < 6; k++) { const [a, b, e, f] = [rings[q - 1][k], rings[q - 1][k + 1], rings[q][k], rings[q][k + 1]]; m.i.push(a, b, f, a, f, e); }
      const last = rings[rings.length - 1], lid = l === 2 && c.kind === 'shut', mid = V(map(c.u, c.v, lid ? .2 : l === 2 ? -.3 : -deep * .9), lid ? 0 : .98, [c.u, c.v]); if (lid && c.lit) m.c.splice(mid * 4, 4, ...AMBER, c.lit);     // (far off a cell is one dark or pale hollow)
      for (let k = 0; k < 6; k++) m.i.push(mid, last[k], last[k + 1]);
      // where it has no neighbour: its side; and at the wall's back its round end
      beside(c).forEach((full, k) => { if (full) return; const a = [corner(c, k, 1, 0), corner(c, k + 1, 1, 0), corner(c, k + 1, 1, -deep * .9), corner(c, k, 1, -deep * .9)].map((p, q) => V(p, q > 1 ? .35 : .05, [q % 3 ? r : 0, q > 1 ? -deep : 0])); m.i.push(a[0], a[3], a[2], a[0], a[2], a[1]); });
      if (!tower) { const back = [[1, -deep * .9, .45], [.72, -deep * 1.16, .05]].slice(0, l ? 1 : 2).map(([s, d, t]) => Array.from({ length: 7 }, (_, k) => V(corner(c, k, s, d), t, [c.u + Math.cos(k * PI / 3) * r * s, c.v + Math.sin(k * PI / 3) * r * s]))), end = V(map(c.u, c.v, -deep * 1.24), 0, [c.u, c.v]); if (back[1]) for (let k = 0; k < 6; k++) { const [a, b, e, f] = [back[0][k], back[0][k + 1], back[1][k], back[1][k + 1]]; m.i.push(a, f, b, a, e, f); } const o = back[back.length - 1]; for (let k = 0; k < 6; k++) m.i.push(end, o[k + 1], o[k]); }
    }
    return normals(m, 48);
  }, 'hide', [1, 1, 1]);
  // lids: domes of skin, some with light and a shape behind them; and what is left of broken ones
  for (const c of cells) {
    const on = (x, y, d = 0) => map(c.u + x, c.v + y, d), dome = (x, y) => { const q = Math.min(1, hyp(x, y) / (r * .86)); return .03 + .2 * (1 - q * q) ** .7; }, hex = a => { const b = ((a + PI / 6) % (PI / 3) + PI / 3) % (PI / 3) - PI / 6; return .866 / Math.cos(b); };
    if (c.kind === 'shut') {
      const inside = c.lit ? [hand(0, -.1, .62, { per: 1, turn: c.h * 360, soft: .02 }), teeth(0, 0, .62, { per: 1, n: 7, long: .1, tilt: c.h - .5 }), limb(-.26, -.2, .46, { per: 1, turn: c.h * 90 - 50, soft: .03, open: .45 })][Math.floor(c.h * 2.99)] : c.h < .5 ? [{ pts: [[-.3, -.2, .05], [.05, .22, .06], [.32, -.14, .05]], soft: .05, ink: .5, press: .05 }] : [];
      const I = strokes(inside, (x, y) => on(x, y, dome(x, y)));
      w.add(skin((u, v) => { const a = u * TAU, q = (1 - v) * r * hex(a) * .97, x = Math.sin(a) * q, y = Math.cos(a) * q; return on(x, y, dome(x, y)); }, c.lit ? 80 : 36, c.lit ? 40 : 14, { round: true, w: 1.5, h: .5, flip: true, mark: p => I(...p), push: (p, n, u, v, f) => f[1] * v ** .3 + noise(p[0] * 5, p[1] * 5, p[2] * 5, seed) * .015 * v, paint: (p, n, u, v, f) => {
        let k = mix(skinTint(p[0], p[1], p[2], .4 + c.h * .4, seed + 50, 1.4), WAX, smooth(.35, 0, v) * .5); const vein = smooth(.12, .02, Math.abs(noise(p[0] * 3, p[1] * 3, p[2] * 3, seed + 8))) * .4; k = mix(k, DEEP, vein); if (!c.lit) return [...mix(k, SHADOW, f[0] * .6), 0];
        const g = c.lit * smooth(0, .4, v); return [...mix(mix(k, AMBER, .85 * smooth(0, .4, v)), SHADOW, f[0]), g * (1 - .55 * f[0])];
      } }), 'hide', c.lit ? [150, 40, 10] : [30, 10, 0]);
    } else if (c.kind === 'torn') {
      const flaps = 3 + Math.floor(c.h * 3); for (let k = 0; k < flaps; k++) { const a = (k + c.h) / flaps * TAU, wide = TAU / flaps * (.32 + .2 * ((k * 7 + 3) % 5) / 5), far = .35 + .4 * ((k * 5 + 2) % 7) / 7, f = Math.cos(a) < -.2 ? 1 : .5, P = (o, q, d) => { const e = a + o, z = r * hex(e) * .9 * q; return on(Math.sin(e) * z, Math.cos(e) * z, d); };
        const A = P(-wide, 1, .04), B = P(wide, 1, .04), M1 = P(-wide * .6, 1 - far * .4, .13 * f), M2 = P(wide * .7, 1 - far * .5, .16 * f), T = P(wide * .1, 1 - far, .3 * f * (c.h > .5 ? 1 : -.4)), m = { p: [...A, ...B, ...M1, ...M2, ...T], n: new Array(15).fill(0), uv: [0, 0, .5, 0, .1, .2, .4, .2, .2, .4], i: [0, 2, 1, 1, 2, 3, 2, 4, 3], c: [A, B, M1, M2, T].flatMap((p, q) => [...mix(OCHRE, q > 3 ? BRUISE : WAX, .5), 0]) };
        w.twice(() => again(m), 'hide', [1, 0, 0]); }
    }
  }
  // folds at its foot; for a tower the stalk it hangs and stands by
  if (tower) {
    const top = rows * rowH + .3, path = curve([[.02, -.3, 0], [0, .4, 0], [Math.sin(1) * .16, 1.4, 0]]); w.add(hose(path, 40, 24, { r: (a, t) => (1.35 - .85 * smooth(0, .8, t)) * (1 + .16 * Math.cos(a * 5 + 1) * (1 - t) + .08 * Math.cos(a * 11)), w: 6, paint: p => [...mix(skinTint(p[0], p[1], p[2], .1 + p[1] * .3, seed, 2), DEEP, .3), 0] }), 'hide', [220, 70, 20]);
    for (const [y0, y1, q0, q1, seedK] of [[top - 1.5, tower, 1.5, .16, 1], [top + .15, tower - .3, 1.12, .2, 2], [top + 1.0, tower - .2, .8, .18, 3]]) w.twice(skin((u, v) => { const a = u * TAU, t = Math.max(0, v), q = lerp(q0, q1, t ** .62) * (1 + .1 * Math.cos(a * 3 + seedK * 2) * (1 - t)), y = lerp(y0, y1, t) + (1 - t) ** 3 * (.3 * Math.sin(a * 4 + seedK) + .22 * Math.sin(a * 9 + seedK * 3)); return [Math.sin(a) * q + Math.sin(rows * rowH * .5) * .16 + .3 * t * t, y, Math.cos(a) * q]; }, 60, 30, { round: true, w: 6, h: 3, paint: (p, n, u, v) => [...mix(mix(paper(p), WAX, smooth(.2, 0, v) * .6), DEEP, smooth(.5, .1, Math.abs(Math.sin(p[1] * 6 + Math.sin(u * TAU * 3)))) * .35), 0] }), 'hide', [150, 44, seedK === 1 ? 44 : 0], {}, c => [c[0] * .4, c[1] * .4, c[2] * .4, 0]);
  } else {
    const wide = Math.max(...cells.filter(c => !c.j).map(c => Math.abs(c.u))) + size * .55, pts = Array.from({ length: 41 }, (_, k) => { const t = k / 40; return [lerp(-wide, wide, t), .06 + .1 * Math.sin(t * 17) + .05 * Math.sin(t * 31), deep / 2 + .1 + .22 * Math.cos(lerp(-wide, wide, t) * .8) + .13 * Math.sin(t * 23)]; });
    for (const s of [0, 1]) w.add(hose(pts.map(p => s ? [p[0], p[1], p[2] - deep * 1.05 - .06] : p), 14, 120, { r: (a, t, q) => .27 * (1 + .22 * Math.sin(q * 5.2 + s) + .1 * Math.sin(q * 11)) * (1 - .6 * Math.abs(t * 2 - 1) ** 5), w: 1.5, paint: p => [...mix(skinTint(p[0], p[1], p[2], .15 + p[1], seed + 6), DEEP, .25), 0] }), 'hide', [200, 60, 16]);
  }
  return w.done({ reach: .8, dark: .36 });
}

// The skin of a thing twice as tall as a man, empty: head sunk forward and mouth torn wide, arms that reach the ground, the
// back split from nape to loin and folded out where it climbed through. Below the hips the skin has slid down in rolls.
const INNER = c => [c[0] * .4, c[1] * .26, c[2] * .28, 0], shed = [];
function moultSkin(up) {
  if (shed[up]) return shed[up]; const L = S.limb, B = S.blend;
  const torso = B(.22, L([0, .95, -.05], [0, 1.6, -.16], .3, .27), L([0, 1.6, -.16], [.02, 2.35, -.16], .27, .36), L([.02, 2.35, -.16], [.03, 2.72, .02], .36, .24)), yoke = L([-.52, 2.62, -.02], [.56, 2.66, -.02], .15, .15);
  // (up: the head thrown back, its mouth to the vault)
  const mouth = up ? [.06, 3.24, .3] : [.13, 2.8, .74], head = up
    ? S.carve(.05, B(.1, L([.03, 2.72, .02], [.02, 3.04, .06], .16, .17), L([.02, 3.04, .06], [.08, 3.36, .16], .2, .12), L([.02, 3.0, .14], [.12, 3.14, .52], .1, .06)), S.ellipsoid([.11, .24, .12], mouth))
    : S.carve(.05, B(.1, L([.03, 2.72, .05], [.06, 2.98, .3], .15, .15), L([.06, 2.98, .3], [.1, 3.06, .62], .2, .13), L([.09, 2.84, .42], [.13, 2.5, .72], .1, .07)), S.ellipsoid([.1, .19, .2], mouth));
  const arm = (s, e, h) => B(.05, L([s * .54, 2.64, 0], e, .14, .085), L(e, h, .1, .05), S.sphere(.1, e));
  const fingers = (h, s) => S.union(...[[-.16, .34, .1, .5], [-.05, .4, .2, .56], [.07, .36, .22, .6], [.17, .26, .12, .5]].map(([x, z, k, d]) => S.union(L(h, [h[0] + x, h[1] + (up ? .16 : -.16), h[2] + z * (up ? .3 : .5)], .05, .034), up ? L([h[0] + x, h[1] + .16, h[2] + z * .3], [h[0] + x * 1.7 - s * k * .3, h[1] + d * .8, h[2] + z * .5 + k], .036, .014) : L([h[0] + x, h[1] - .16, h[2] + z * .5], [h[0] + x * 1.5, Math.max(.03, h[1] - d), h[2] + z * .7 + k * .2], .036, .014))));
  const [E1, H1, E2, H2] = up ? [[-1.02, 3.05, .12], [-.74, 3.9, .3], [1.0, 2.86, .2], [1.06, 3.62, .42]] : [[-.92, 1.62, .1], [-.78, .68, .5], [.98, 1.72, -.06], [.9, .74, .4]], legs = (x, y, z) => { const q = clamp(y / 1.15), a = Math.atan2(x, z + .02), rr = lerp(.74, .3, q ** .75) * (1 + .1 * Math.cos(a * 2 + .5) + .09 * Math.cos(a * 9 + y * 2) * (1 - q)) + .055 * Math.sin(y * 15 + Math.sin(a * 2) * 1.6 + a) * (1 - q * .4); return Math.max(hyp(x, (z + .02) * 1.12) - rr, y - 1.15) * .6; };
  const body = B(.1, B(.14, torso, legs), yoke, head, arm(-1, E1, H1), arm(1, E2, H2)), f0 = S.union(body, B(.03, S.sphere(.075, H1), fingers(H1, -1)), B(.03, S.sphere(.075, H2), fingers(H2, 1)));
  // dried folds: long ones down the trunk, rolls at waist and elbows
  const f = (x, y, z) => { const d = f0(x, y, z); if (d > .2 || d < -.2) return d; const t = smooth(.9, 1.3, y) * smooth(2.95, 2.5, y); return d - .022 * Math.sin(Math.atan2(x, z + .1) * 11 + y * 2.4 + noise(x * 3, y * 2, z * 3, 4) * 3) * t - .012 * noise(x * 4, y * 5, z * 4, 5) - .02 * Math.sin(y * 19 + x * 4 + z * 3) * smooth(.45, .25, Math.abs(y - 1.45)); };
  const m = carve(f, [-1.42, -.08, -.98], [1.5, up ? 4.5 : 3.36, 1.02], .042, 0, { floor: true }), split = (x, y, z) => { if (z > -.1 || y > 2.86 || y < .95) return 1; const k = Math.sin(clamp((y - .95) / 1.91) * PI) ** .7; return Math.abs(x - .02 - noise(1, y * 3, 2, 6) * .09) - (.03 + .17 * k) + noise(x * 9, y * 9, 1, 7) * .03; };
  const o = { ...m, p: m.p.slice(), c: [], i: [] };
  for (let t = 0; t < m.i.length; t += 3) if ([0, 1, 2].every(k => { const v = m.i[t + k] * 3; return split(m.p[v], m.p[v + 1], m.p[v + 2]) > 0; })) o.i.push(m.i[t], m.i[t + 1], m.i[t + 2]);
  for (let v = 0; v < m.p.length / 3; v++) {
    const [x, y, z] = m.p.slice(v * 3, v * 3 + 3), d = split(x, y, z), lip = smooth(.16, 0, d) * (z < 0 ? 1 : 0), n = fbm(x * 2, y * 2, z * 2, 8, 3); o.p[v * 3] += Math.sign(x) * lip * .07; o.p[v * 3 + 2] -= lip * .13;     // (its lips stand out)
    let c = mix(mix([2, 1.76, 1.56], [1.7, 1.34, 1.6], smooth(-.1, .5, n)), WAX, smooth(2.3, 3, y) * .5); c = mix(c, BRUISE, smooth(.7, .05, y + n * .4) * .85); c = mix(c, DEEP, smooth(.13, .02, hyp(x - mouth[0], (y - mouth[1]) * .6, (z - mouth[2]) * .7)) * .8); c = mix(c, WAX, lip * .6); o.c.push(...c, LIFE * smooth(.2, 1.2, y));
  }
  return shed[up] = again(compact(o));
}

const parts = {
  // The common egg: shut, dull, something in it.
  egg() { return new Work().add(sac({ seed: 11, r: .4, lean: [.03, .02], inside: per => [...hand(20, .5, .42, { per, turn: -14 }), ...hand(200, .55, .36, { per, turn: 20, side: -1 })] }), 'hide', [620, 190, 48]).done(); },
  // One of the few that hold light. Its shadow: fingers spread on the skin, a jaw behind.
  egg_lit() { return new Work().add(sac({ seed: 23, r: .42, h: 1.42, lean: [-.05, .02], lips: 3, light: .42, inside: per => [...hand(-8, .5, .5, { per, turn: 12, side: -1 }), ...limb(-100, .3, .42, { per, turn: 14 }), ...teeth(150, .66, .42, { per, n: 7, long: .09 })] }), 'hide', [840, 250, 60]).done(); },
  // Taller than a man: a full-grown thing folded in it, one arm before its face.
  egg_great() {
    const inside = per => [
      ...hand(26, 1.52, .84, { per, turn: -20, soft: .03, press: .05 }), { pts: [[32, 1.4, .1], [58, .82, .12], [52, .7, .13], [8, 1.02, .16], [-24, 1.36, .2]], soft: .1, ink: .93, press: .06 },
      ...teeth(-32, 1.86, .56, { per, n: 9, long: .13, tilt: .24 }), { pts: [[-62, 2.04, .1], [-24, 2.16, .14], [4, 2.02, .08]], soft: .12, ink: .8 },
      { pts: [[-70, .3, .1], [-46, 1.1, .12], [-84, .86, .13], [-110, .28, .1]], soft: .12, ink: .86, press: .05 },
      ...Array.from({ length: 8 }, (_, k) => ({ pts: [[168 + Math.sin(k * .5) * 10, .5 + k * .2, .085], [172 + Math.sin(k * .5) * 10, .56 + k * .2, .05]], soft: .06, ink: .9, press: .05 })), ...[1, -1].flatMap(s => Array.from({ length: 5 }, (_, k) => ({ pts: [[172, .82 + k * .2, .05], [172 + s * 14, .9 + k * .2, .045], [172 + s * 30, .86 + k * .2, .038], [172 + s * 46, .7 + k * .2 - k * .02, .03], [172 + s * 54, .5 + k * .21, .014]], soft: .055, ink: .84, press: .04 }))),
      ...hand(108, .92, .7, { per, turn: 150, side: -1, soft: .06, ink: .8 })
    ];
    return new Work().add(sac({ seed: 5, r: .84, h: 2.85, lean: [.12, -.05], lips: 5, light: .46, inside, vein: 11, big: 1.7, nu: 230, nv: 220, feet: .16 }), 'hide', [2300, 620, 120]).done({ reach: 2 });
  },
  // Its elder sister, gone dull: no light left in it, but the skin still shows who lies there.
  egg_tall() {
    const inside = per => [...hand(-10, 1.35, .8, { per, turn: 8, side: -1, press: .06 }), { pts: [[-12, 1.24, .09], [24, .7, .11], [40, 1.2, .13], [30, 2.0, .15]], soft: .08, press: .07 }, ...teeth(196, 2.0, .5, { per, n: 8, long: .12, press: .05 }), { pts: [[150, .4, .1], [172, 1.3, .12], [206, .7, .12], [220, .3, .09]], soft: .1, press: .07 }];
    return new Work().add(sac({ seed: 14, r: .72, h: 3.3, lean: [-.2, .14], lips: 3, inside, vein: 9, big: 1.7, nu: 190, nv: 220, feet: .24 }), 'hide', [1500, 420, 90]).done({ reach: 2 });
  },
  // Opened like a flower: five flaps rolled back, wet inside, strings of slime between them.
  egg_open() {
    const w = new Work(), R = rng(31), n = 5, H = .62, r = .42;
    const line = [[.84, 0], [.96, .1], [1, .3], [1, .55], [.94, .8], [.88, 1]];
    const cup = (t, a, inner) => { const [pr, py] = along(line, t), foot = smooth(.25, 0, t), q = (pr * r - (inner ? .04 : 0)) * (1 + noise(Math.cos(a) * 1.5, t * 1.4, Math.sin(a) * 1.5, 5) * .08) + foot * r * .2 * (.5 + .6 * Math.cos(a * 3 + 1) + .4 * Math.cos(a * 7)); return [Math.sin(a) * q, Math.max(0, py * H), Math.cos(a) * q]; };
    const V = strokes(veins(R, 9, 1.1, { r: .015, to: .7 }), (deg, y) => cup(clamp(y / H), deg * PI / 180));
    w.add(skin((u, v) => cup(v, u * TAU), 110, 40, { round: true, w: 3, h: .8, mark: p => V(...p), push: (p, m, u, v, f) => f[1] + fbm(p[0] * 5, p[1] * 5, p[2] * 5, 3, 3) * .012, paint: (p, m, u, v, f) => [...mix(skinTint(...p, .2 + p[1] * .75, 31), DEEP, f[0] * .7), LIFE] }), 'hide', [280, 90, 24]);
    w.add(skin((u, v) => cup(lerp(1, .2, v), u * TAU, true), 40, 14, { round: true, w: 4, h: .8, paint: (p, m, u, v) => [...mul(mix([1.1, .72, .66], DEEP, v * .9), 1 + noise(p[0] * 9, p[1] * 3, p[2] * 9, 3) * .25), 0] }), 'hide', [130, 44, 12]);
    w.add(lathe([[r * .95, .17], [r * .5, .2], [0, .21]], 14, { hard: 180 }), 'flow', [30, 16, 8], { tint: (x, y, z) => mul([.62, .5, .3], .8 + noise(x * 9, 1, z * 9, 2) * .5) });
    for (let k = 0; k < n; k++) {
      const a0 = k / n * TAU + R.range(-.1, .1), L = R.range(.66, .86), bend = R.range(1.7, 2.6), curl = R.range(.5, 1.3), wide = TAU / n * R.range(1.02, 1.12), twist = R.range(-.35, .35);
      // the middle line of a flap: out of the cup's rim, over, and its tip rolled under
      const mid = []; let y = H - .1, q = r * .9, g = .02; const step = (L + .1) / 24; for (let s = 0; s <= 24; s++) { mid.push([q, y, g]); const t = s / 24; g += (bend * .8 * smooth(.05, .4, t) + curl * 2.2 * smooth(.6, 1, t)) / 24 * 1.3; q += Math.sin(g) * step; y += Math.cos(g) * step; }
      const at = off => (u, v) => {
        const f = v * 24, i = Math.min(23, f | 0), m = mid[i].map((e, j) => lerp(e, mid[i + 1][j], f - i)), c = u * 2 - 1, taper = Math.sqrt(Math.max(0, 1 - smooth(.35, 1.04, v) ** 1.6)), ang = c * wide / 2, round = smooth(.45, .05, v), side = c * wide / 2 * r * 1.05 * taper * (1 + .16 * Math.sin(v * PI)), edge = off * (1 - c ** 6) * smooth(1, .85, v), cupped = c * c * .11 * (1 - round);
        const Q = lerp(m[0] - Math.cos(m[2]) * (edge + cupped), Math.cos(ang) * m[0] - edge, round), S2 = lerp(side + twist * v * v * .2, Math.sin(ang) * m[0], round), Y = m[1] + Math.sin(m[2]) * (edge + cupped) + noise(c * 2, v * 3, k, 8) * .04 * v;
        return [Math.sin(a0) * Q + Math.cos(a0) * S2, Math.max(.015 + Math.abs(off) * .1, Y), Math.cos(a0) * Q - Math.sin(a0) * S2];
      };
      const vein = (u, v) => smooth(.1, .02, Math.abs(Math.sin((u - .5) * (6 - v * 2) * PI) * .22 + noise(u * 4, v * 5, k, 4) * .1)) * (1 - v * .4);
      w.add(skin(at(0), 24, 34, { w: .8, h: .9, paint: (p, m, u, v) => [...mix(mix(skinTint(...p, .45 + v * .4, 31 + k), WAX, smooth(.7, 1, v) * .7), DEEP, vein(u, v) * .55), LIFE] }), 'hide', [84, 26, 8]);
      w.add(skin(at(.035), 24, 34, { w: 1.2, h: 1.2, flip: true, paint: (p, m, u, v) => [...mix(mix([1.3, .9, .86], [1.6, 1.3, .9], smooth(.6, 1, v)), [.4, .18, .24], vein(u, v) * .85 + smooth(.35, 0, v) * .6), LIFE] }), 'hide', [100, 28, 8]);
      if (k % 2 === 0) { const a1 = a0 + TAU / n * R.range(.7, 1.2), A = [Math.sin(a0) * .4, .82, Math.cos(a0) * .4], B = [Math.sin(a1) * .42, .74, Math.cos(a1) * .42], pts = Array.from({ length: 7 }, (_, s) => { const t = s / 6; return [lerp(A[0], B[0], t), lerp(A[1], B[1], t) - Math.sin(t * PI) * .26, lerp(A[2], B[2], t), .006 + .012 * Math.abs(t - .5) * 2]; }); w.add(tube(pts, 4), 'flow', [48, 14, 0], { tint: [1.5, 1.35, .95], sway: .15 }); }
    }
    return w.done();
  },
  // A clutch grown together: eight of all sizes out of one bed of folds, one of them holding light.
  egg_cluster() {
    const w = new Work(), R = rng(7);
    w.add(skin((u, v) => { const a = u * TAU, k = 1 - v, q = k ** .8; return [Math.sin(a) * 1.42 * q * (1 + .1 * Math.sin(a * 3 + 1)), .34 * (1 - k ** 3), Math.cos(a) * 1.22 * q * (1 + .1 * Math.sin(a * 4))]; }, 110, 44, { round: true, w: 6, h: 1.5, push: (p, n, u, v) => brain(p[0], p[1], p[2], .34, 3) * .1 * smooth(0, .2, v), paint: p => [...mix(mul(ROSE, .8), DEEP, clamp(1.1 - brain(p[0], p[1], p[2], .34, 3) * 1.2 + smooth(.12, 0, p[1]) * .6)), LIFE * .7] }), 'hide', [420, 130, 34]);
    [[-.42, -.05, .47, 1.62, 3], [.45, -.32, .43, 1.38, 5], [.32, .52, .38, 1.12, 3, .42], [-.98, .35, .32, .86, 5], [-.25, .82, .26, .66, 3], [1.02, .22, .3, .8, 5], [-.75, -.68, .32, .95, 3], [.95, -.72, .22, .6, 5]].forEach(([x, z, r, h, lips, light], k) => {
      const inside = per => light ? [...hand(18, .5, .46, { per, turn: -30 }), { pts: [[24, .42, .07], [60, .25, .08], [90, .6, .06]], soft: .06 }] : k < 3 ? hand(-20 + k * 50, .5 * h, .3 * h, { per, turn: k * 30 }) : [];
      w.add(moved(sac({ r, h, seed: 40 + k, lips, light, inside, lean: [x * .12, z * .14], nu: 90, nv: 84, vein: k < 3 ? 6 : 4 }), { at: [x, .08, z], rot: [z * .1, k * 1.3, -x * .1] }), 'hide', [k < 3 ? 330 : 190, k < 3 ? 100 : 60, 22]);
    });
    return w.done({ reach: 1.2 });
  },
  // What is left of one: torn curved shards in their own slime.
  egg_shells() {
    const w = new Work(), R = rng(17);
    [[0, 0, .1, .44, 0, 1.2], [.42, .3, 1.7, .36, .25, .9], [-.46, .22, 3.4, .33, -.3, .8], [-.2, -.42, 5, .3, .5, .7]].forEach(([x, z, yaw, r, tip, sweep], k) => {
      const at = (u, v) => { const a = (u - .5) * TAU * .5 * sweep, t = .04 + v * .8, q = r * Math.sin(Math.min(1.9, t * 2.2)) * (1 + noise(u * 3, v * 3, k, 5) * .12); return [Math.sin(a) * q, r * (.72 - Math.cos(t * 2.2) * .72), Math.cos(a) * q - r * .4]; };
      const m = moved(skin(at, 30, 22, { w: 1.5, h: .6, keep: (p, u, v) => Math.min(.92 - v + noise(u * 7, 1, k, 6) * .22, .5 - Math.abs(u - .5) + noise(v * 6, 2, k, 7) * .06), paint: (p, n, u, v) => [...mix(skinTint(...p, .35 + v * .6, 50 + k), WAX, smooth(.6, .95, v) * .6), 0] }), { at: [x, .0, z], rot: [tip * .4, yaw, tip] });
      w.twice(m, 'hide', [90, 28, 10], {}, c => [c[0] * 1.2, c[1] * .72, c[2] * .7, 0]);
    });
    w.add(lathe([[.78, 0], [.7, .018], [.3, .024], [0, .02]], 18, { hard: 180 }), 'flow', [80, 30, 10], { scale: [1, 1, .8], tint: (x, y, z) => mul([.8, .62, .38], .9 + noise(x * 5, 0, z * 5, 3) * .5) });
    return w.done({ reach: .6 });
  },

  /* ---------------------------------------------------------------- cords, folds, pillars */
  // Two strands wound into one, half sunk: both ends go into the ground, so that one may lie on after another.
  cord() {
    const path = curve([[-3.05, -.03, .02], [-2.6, .05, .1], [-1.7, .17, .3], [-.6, .16, .08], [.5, .2, -.3], [1.6, .15, -.24], [2.55, .06, .02], [3.05, -.03, 0]]);
    return new Work().add(hose(path, 40, 220, { r: (a, t, s) => .185 * (1 - .3 * Math.abs(t - .5)) * smooth(0, .05, Math.min(t, 1 - t) + .02) * (.62 + .44 * Math.abs(Math.cos(a - s * 2.6)) ** .7) * (1 + noise(s * 1.7, 1, 1, 6) * .16), w: 1.5, paint: (p, n, u, v, s) => { const c = Math.abs(Math.cos(u * TAU - s * 2.6)); return [...mix(mix(skinTint(p[0], p[1], p[2], .3 + p[1] * 1.4, 60), OCHRE, smooth(.6, 1, c) * .35), DEEP, smooth(.35, .0, c) * .9), LIFE * c]; } }), 'hide', [540, 170, 44]).done({ reach: .7 });
  },
  // Where cords meet: a knot of them drawn tight.
  cord_knot() {
    const w = new Work(), R = rng(9), knot = Array.from({ length: 100 }, (_, k) => { const t = k / 100 * TAU, q = .68 + .3 * Math.cos(5 * t); return [Math.cos(3 * t) * q * 1.12, .52 + .36 * Math.sin(5 * t) + .06 * Math.sin(t), Math.sin(3 * t) * q]; }); knot.push(knot[0]);
    const strand = seed => (p, n, u, v, s) => [...mix(mix(skinTint(p[0], p[1], p[2], .2 + p[1] * .7, seed), OCHRE, smooth(.2, .7, noise(s * 2, u * 6, 1, seed)) * .4), DEEP, smooth(.6, 1, Math.abs(Math.sin(u * TAU * 1.5 + s * 5))) * .3), LIFE];
    w.add(hose(knot, 18, 420, { closed: true, r: (a, t, s) => .185 * (1 + .1 * Math.sin(s * 7) + .16 * noise(s * 1.4, 2, 2, 4)), w: 1.5, paint: strand(70) }), 'hide', [1150, 330, 130]);
    [[.75, .4], [-.7, .55], [-.35, -.8], [.6, -.75]].forEach(([x, z], k) => { const l = hyp(x, z), ux = x / l, uz = z / l, b = R.range(-.4, .4); w.add(hose(curve([[ux * .3, .6, uz * .3], [ux * .8, .5, uz * .8], [ux * 1.15 - uz * b * .4, .16, uz * 1.15 + ux * b * .4], [ux * 1.42 - uz * b, -.12, uz * 1.42 + ux * b]]), 14, 50, { r: (a, t, s) => .17 * (1 - .25 * t) * (1 + .12 * Math.cos(a * 2 - s * 6)), w: 1.5, paint: strand(74 + k) }), 'hide', [120, 36, 12]); });
    return w.done({ reach: .9, dark: .22 });
  },
  // A low bed of flesh: thick folds that lie side by side along it, pressed together, sinking away at both ends.
  flesh_bank() {
    const fold = p => { const q = p[2] * 1.05 + .3 * Math.sin(p[0] * 1.15 + .5) + noise(p[0] * .55, 3, p[2] * .5, 12) * .75 + (p[0] > .3 ? .16 * (p[0] - .3) * Math.sign(p[2] + .2) : 0); return Math.abs(Math.sin(q * PI)) ** .5; };
    return new Work().add(skin((u, v) => { const a = u * TAU, k = 1 - v, e = 1 + .1 * Math.sin(a * 2 + .6) + .08 * Math.sin(a * 5) + .04 * Math.sin(a * 9); return [Math.sin(a) * 2.42 * k ** .6 * e, .98 * (1 - k ** 2.2) * (1 - .3 * Math.sin(a) * k), Math.cos(a) * 1.45 * k ** .6 * e]; }, 210, 110, {
      round: true, w: 12, h: 2, mark: fold, push: (p, n, u, v, f) => ((f - .55) * .42 + .2 * noise(p[0] * .9, p[1] * 1.3, p[2] * .9, 6)) * smooth(0, .12, v), paint: (p, n, u, v, f) => [...mix(mix(skinTint(p[0], p[1], p[2], .2 + p[1] * .6, 80, 2), WAX, smooth(.75, 1, f) * smooth(.2, .9, n[1]) * .3), DEEP, smooth(.6, .1, f) * .92), LIFE * smooth(.3, .8, f)]
    }), 'hide', [1000, 290, 60]).done({ reach: 1 });
  },
  // A pillar of folded flesh, wrung like a cloth; its crown opens in drooping lobes and lets cords hang.
  flesh_pillar() {
    const w = new Work(), R = rng(21), H = 10.6, line = [[1.7, 0], [1.22, .04], [.92, .12], [.78, .25], [.7, .42], [.7, .58], [.84, .72], [1.2, .85], [1.72, .95], [1.95, 1]];
    const strand = (a, y) => { const q = a * 2.5 + y * .62 + noise(Math.cos(a), y * .35, Math.sin(a), 4) * 1.5; return Math.abs(Math.cos(q)) ** .5; };
    const roll = p => Math.abs(Math.sin(p[1] * 2.3 + 1.3 * noise(p[0] * .8, p[1] * .5, p[2] * .8, 8) + .5 * Math.sin(Math.atan2(p[0], p[2]) * 2))) ** .5;
    w.add(skin((u, v) => { const t = Math.min(1, v / .93), over = Math.max(0, v - .93) / .07, [q, y] = along(line, t), a = u * TAU, droop = Math.abs(Math.sin(a * 2.5 + 1)); return [Math.sin(a) * (q + .3 * Math.sin(over * PI * .7)) + Math.sin(y * 3) * .3, y * H - over * (.25 + 1.0 * droop) + .3 * Math.sin(a * 3) * t ** 6, Math.cos(a) * (q + .3 * Math.sin(over * PI * .7)) + Math.cos(y * 4) * .22]; }, 170, 280, {
      round: true, w: 6, h: 11, mark: (p, u) => [strand(u * TAU, p[1]), roll(p)], push: (p, n, u, v, [f, g]) => { const [q] = along(line, Math.min(1, v / .93)), k = smooth(1, .85, v); return ((f - .72) * .42 + (g - .8) * .2) * Math.min(1.2, q) * k; },
      paint: (p, n, u, v, [f, g]) => [...mix(mix(skinTint(p[0], p[1], p[2], .12 + v * .7, 90, 2.4), WAX, smooth(.82, 1, v) * .4), DEEP, clamp(smooth(.7, .15, f) + smooth(.6, .15, g) * .6) * .92), LIFE * smooth(.3, .8, f)]
    }), 'hide', [2100, 580, 110]);
    for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + R(), q = R.range(1.2, 1.8), L = R.range(1.6, 4.6), y = 8.9 + q * .42, x = Math.sin(a) * q, z = Math.cos(a) * q; w.add(tube(Array.from({ length: 7 }, (_, s) => { const t = s / 6; return [x + Math.sin(t * 5 + k) * .1, y - t * L, z + Math.cos(t * 4 + k) * .1, lerp(.05, .012, t) + (s === 5 ? .045 : 0)]; }), 5), 'hide', [60, 24, 6], { tint: (px, py) => mix(MAUVE, OCHRE, (py - y + L) / L), sway: (px, py) => clamp((y - py) / 5) * .3 }); }
    return w.done({ reach: 1.6, dark: .25 });
  },

  /* ---------------------------------------------------------------- what hangs */
  // A sac grown onto a bent rib; it moves a little.
  sac_rib() {
    const w = new Work(), at = curve([[-1.15, -.2, .05], [-1.2, .9, 0], [-1.05, 2.1, -.05], [-.5, 3.3, 0], [.45, 4.25, .05], [1.35, 4.5, .1]]), n = at.length - 1;
    w.add(hose(at, 14, 60, { r: (a, t) => lerp(.21, .05, t ** 1.3) * (.72 + .34 * Math.abs(Math.sin(a))), w: 1.6, h: 6, paint: p => [...boneTint(4, 1.2, 1)(...p), 0] }), 'bone', [300, 90, 22]);
    const inside = per => [...hand(10, .95, .6, { per, turn: 24, soft: .03 }), { pts: [[4, .85, .08], [-10, .5, .1], [-22, .36, .1], [-40, .7, .12], [-52, 1.1, .13]], soft: .08 }, ...teeth(176, .92, .5, { per, n: 8, long: .1 }), ...limb(76, .42, .6, { per, turn: -8, open: .42 })];
    const sway = (x, y) => .3 * clamp((3.6 - y) / 2.2);
    w.add(moved(sac({ drop: true, seed: 61, r: .62, h: 2.1, light: .4, inside, big: 1.3, nu: 170, nv: 150, glowAt: .38 }), { at: [.42, 2.02, .1] }), 'hide', [1050, 300, 64], { sway });
    // skins that hold it to the rib
    for (const [t0, t1, a] of [[.66, .74, .3], [.78, .84, -.5], [.9, .97, .2]]) { const A = at[Math.round(t0 * n)], C = at[Math.round(t1 * n)], T = [.42 + a * .16, 3.72 - Math.abs(a) * .2, .1]; w.twice(skin((u, v) => { const p = [lerp(A[0], C[0], u), lerp(A[1], C[1], u), lerp(A[2], C[2], u)], q = [T[0] + (u - .5) * .3, T[1] + Math.sin(u * PI) * .08, T[2] + (u - .5) * .12], b = Math.sin(v * PI) * (1 - Math.abs(u - .5) * 1.4) * .12; return [lerp(p[0], q[0], v) + b, lerp(p[1], q[1], v), lerp(p[2], q[2], v) + b * .6]; }, 8, 10, { w: .8, h: .8, paint: (p, m, u, v) => [...mix(OCHRE, MAUVE, v), 0] }), 'hide', [44, 14, 5], { sway: (x, y) => sway(x, y) * .6 }); }
    return w.done({ reach: 1.2 });
  },
  // A stalk that grew out of the ground, bent over, and hangs its fruit like a street lamp.
  egg_crook() {
    const w = new Work(), at = curve([[-.95, -.25, 0], [-.98, .5, .02], [-.72, 1.9, -.1], [-.86, 3.3, .05], [-.35, 4.55, .06], [.55, 4.75, .02], [1.05, 4.15, 0]]);
    w.add(hose(at, 22, 150, { r: (a, t, s) => lerp(.3, .06, t ** .7) * (1 + .3 * smooth(.14, 0, t) * (1 + Math.cos(a * 5))) * (1 + .1 * Math.cos(a * 3 - s * 2) + .14 * Math.max(0, Math.sin(s * 4.4)) ** 6), w: 1.5, paint: (p, n, u, v, s) => [...mix(skinTint(p[0], p[1], p[2], .38 + v * .6, 95), DEEP, smooth(.3, 1, Math.cos(u * TAU * 3 - s * 2 + PI)) * .6), LIFE] }), 'hide', [560, 170, 40]);
    const sway = (x, y) => .28 * clamp((4.4 - y) / 2);
    w.add(moved(sac({ drop: true, seed: 71, r: .46, h: 1.55, light: .5, inside: per => [...hand(-14, .7, .5, { per, turn: -20, side: -1 }), { pts: [[-10, .62, .06], [14, .36, .08], [32, .3, .08], [52, .6, .1], [66, .95, .09]], soft: .07 }, ...hand(178, .6, .46, { per, turn: 30 })], nu: 140, nv: 120 }), { at: [1.05, 2.72, 0], rot: [0, .2, 0] }), 'hide', [780, 230, 52], { sway });
    w.add(moved(sac({ drop: true, seed: 72, r: .27, h: .95, vein: 5, nu: 70, nv: 64 }), { at: [.42, 3.78, .02], rot: [.08, 1, .1] }), 'hide', [220, 64, 16], { sway }).add(moved(sac({ drop: true, seed: 73, r: .2, h: .8, vein: 4, nu: 60, nv: 54 }), { at: [-.12, 3.98, .06], rot: [-.1, 2, -.08] }), 'hide', [160, 48, 14], { sway });
    return w.done({ reach: 1.4 });
  },
  // A thread out of the dark overhead with a bunch at its end (origin on the ground below it).
  egg_stalk() {
    const w = new Work(), H = 40, line = (y, l) => [Math.sin(y * .21) * .1 * (1 - y / H), y, Math.cos(y * .17) * .1 * (1 - y / H) - .1];
    const sway = (x, y) => .5 * (1 - y / H);
    for (const [n, seg, l] of [[26, 5, 0], [14, 4, 1], [7, 3, 2]]) w.add(() => tube(Array.from({ length: n }, (_, k) => { const t = k / (n - 1), y = 1.2 + t ** 1.4 * (H - 1.2); return [...line(y), lerp(.085, .012, t ** .5) * (1 + .3 * Math.sin(y * 3) * (l ? 0 : 1))]; }), seg), 'hide', [0, 1, 2].map(k => k === l ? 1 : 0), { sway, tint: (x, y) => mul(mix(ROSE, BRUISE, clamp(y / 14)), .85) });
    [[0, .0, .1, .4, 1.5, .44], [.36, 1.0, 2.1, .32, 1.15], [-.38, 1.35, 4, .34, 1.2], [.1, 2.2, 1.1, .3, 1.05, .36], [-.18, 2.9, 5.2, .24, .85], [.24, 3.5, .4, .2, .7]].forEach(([q, y, a, r, h, light], k) => {
      const x = Math.sin(a) * Math.abs(q) * 1.05, z = Math.cos(a) * Math.abs(q) * 1.05, top = [x, y + h, z], t = line(y + h + .35);
      w.add(moved(sac({ drop: true, seed: 100 + k, r, h, light, vein: 5, inside: per => light ? [...hand(k * 20, h * .45, h * .34, { per, turn: 160 }), { pts: [[k * 20, h * .55, .055], [26 + k * 20, h * .74, .07], [50 + k * 20, h * .5, .08], [74 + k * 20, h * .22, .07]], soft: .06 }] : [], nu: 80, nv: 74 }), { at: [x, y, z], rot: [0, k * 1.4, 0] }), 'hide', [light ? 330 : 170, light ? 100 : 50, 18], { sway });
      w.add(tube([[...t, .05], [lerp(t[0], x, .6), lerp(t[1], top[1], .5), lerp(t[2], z, .6), .035], [x, top[1] - .04, z, .045]], 5), 'hide', [24, 12, 0], { sway, tint: ROSE });
    });
    return w.done({ reach: 1 });
  },

  /* ---------------------------------------------------------------- skins stretched on ribs */
  // A tent one walks through: six ribs that lean together and pass one another at the ridge, a torn skin drawn over them.
  brood_tent() {
    const w = new Work(), R = rng(41), L = 3.1, W = 3.55, H = 5.05, Z = [-L, -.1, L];
    // the arch: half a turn from the left foot over the ridge to the right one
    const arch = (u, k = 1) => { const a = u * PI, c = Math.cos(a), q = Math.sin(a); return [-Math.sign(c) * Math.abs(c) ** .82 * W * k, q ** .78 * H * k]; };
    Z.forEach((z0, k) => { for (const side of [0, 1]) {
      const pts = Array.from({ length: 13 }, (_, j) => { const t = j / 12, u = t * .575, [x, y] = arch(u, 1.02), s = side ? -1 : 1; return [x * s, y - .25 * (1 - t) ** 4 + Math.max(0, t - .86) * 3.4, z0 + (side ? .16 : -.16) + Math.sin(t * 3 + k * 2 + side) * .14]; });
      w.add(hose(curve(pts, 4), 10, 52, { r: (a, t) => lerp(.2, .035, t ** 1.5) * (.74 + .3 * Math.abs(Math.sin(a + .4))) * (1 + .5 * smooth(.08, 0, t)), w: 1.6, paint: p => [...boneTint(7 + k * 2 + side, 1.4, 1.2)(...p), 0] }), 'bone', [150, 48, 22]);
    } });
    const torn = [[.2, .62, .1, .3], [.7, -.55, .12, .34], [.46, .5, .06, .22], [.86, .5, .05, .16]];
    const at = (u, v) => {
      const s = v * 2 - 1, z = s * (L + .35), near = Math.min(...Z.map(q => Math.abs(z - q))), sag = smooth(0, 1.5, near) ** .8, lip = Math.max(0, Math.abs(z) - L), [x, y] = arch(u, 1.0), up = Math.sin(u * PI);
      const k = 1 - .13 * sag * (1 - .35 * up) - lip * .1; return [x * k, Math.max(.0, y * k - .42 * sag * up ** 3 + .1 * noise(u * 6, v * 5, 1, 3) * up), z * (1 - .05 * up * Math.abs(s)) - Math.sign(s) * lip * (.4 + .7 * Math.abs(Math.sin(u * PI * 5)))];
    };
    const V = strokes(Array.from({ length: 9 }, () => { const u = R() < .5 ? R.range(.02, .1) : R.range(.9, .98), v = R.range(.08, .92), d = u < .5 ? 1 : -1, pts = []; for (let j = 0, q = u, o = v, r = .06; j < 9; j++) { pts.push([q, o, r]); q += d * R.range(.03, .07); o += R.range(-.06, .06); r *= .84; } return { pts, ink: .85, soft: .05, press: .03 }; }), (u, v) => at(clamp(u), clamp(v)));
    const hole = (p, u, v) => { let d = 1; for (const [a, b, ru, rv] of torn) d = Math.min(d, hyp((u - a) / ru, (v * 2 - 1 - b) / rv) - 1 + noise(u * 22, v * 14, 2, 5) * .5); return d; };
    w.twice(skin(at, 110, 84, { w: 12, h: 7.5, keep: hole, mark: p => V(...p), push: (p, n, u, v, f) => f[1], paint: (p, n, u, v, f) => { const near = Math.min(...Z.map(q => Math.abs(p[2] - q))), rim = smooth(.5, 0, hole(p, u, v)); let c = skinTint(p[0], p[1], p[2], .2 + p[1] / H * .7, 43, 2.6); c = mix(c, WAX, smooth(.4, .05, near) * .55); c = mix(c, DEEP, f[0] * .8 + rim * .35); return [...c, LIFE]; } }), 'hide', [900, 260, 90], { sway: (x, y, z) => .1 * smooth(0, .9, Math.min(...Z.map(q => Math.abs(z - q)))) * smooth(.5, 3, y) }, c => [c[0] * .95, c[1] * .74, c[2] * .72, 0]);
    // cords that hold its hem down
    for (const s of [-1, 1]) for (const z of [-2.2, -1.2, 1.1, 2.2]) w.add(tube([[s * 3.42, .5, z], [s * 3.62, .22, z + .06], [s * 3.9, -.05, z + .1]].map((p, j) => [...p, .075 - j * .01]), 5), 'hide', [20, 10, 0], { tint: BRUISE });
    return w.done({ reach: 1.6 });
  },
  // A skin hung between two ribs like a sail; torn.
  membrane_wall() { return membrane(0); },
  // The same, lit from behind by nothing, with the shadow of something tall that stands close against it. Go round: no one.
  membrane_shadow() { return membrane(1); },
  // A sail as high as a church between two great ribs, and in it, folded to fit, one of the largest.
  membrane_great() { return membrane(1, 1); },

  /* ---------------------------------------------------------------- combs of cells */
  nest_wall() { return comb({ seed: 3, cols: 6, rows: 6, size: 1, deep: .8, full: .55, lit: 3, shape: (u, v) => 1 - hyp(u / 3.3, Math.max(0, v - 1.2) / 3.9) ** 2.6 + noise(u * .8, v * .8, 2, 6) * .3 }); },
  nest_low() { return comb({ seed: 8, cols: 5, rows: 3, size: 1, deep: .7, full: .25, lit: 1, shape: (u, v) => 1 - (v + .3) / (2.5 - Math.abs(u + .5) * .55) + noise(u * 1.1, v, 4, 9) * .35 }); },
  // Cells all round a core, hung up on a stalk that leaves for the dark: a tower.
  nest_tower() { return comb({ seed: 5, cols: 8, rows: 8, size: 1.06, deep: .62, full: .5, lit: 6, tower: 10.8 }); },

  /* ---------------------------------------------------------------- pools and moults */
  // The rim of a birth pool, drawn into folds like lips; a great hand has come up out of it and holds on.
  birth_pool() {
    const w = new Work(), R = rng(51), gap = a => { const d = Math.abs(((a + 3 * PI) % TAU) - PI); return smooth(.32, .75, d); };   // it lies open toward the front
    const lobe = a => Math.abs(Math.sin(a * 11 + 1.6 * Math.sin(a * 3 + 1))) ** .5;
    w.add(skin((u, v) => { const a = u * TAU, g = gap(a), b = (v - .5) * PI * 1.24, k = lobe(a), th = lerp(.3, .58, g) * (1 + .2 * Math.sin(a * 2 + 2)), hi = lerp(.05, .66, g) * (1 + .22 * Math.sin(a * 3 + .5)) * lerp(.82, 1, k), q = 2.12 + Math.sin(b) * th * lerp(.9, 1.05, k); return [Math.sin(a) * q * 1.04, Math.max(-.05, Math.cos(b) * hi), Math.cos(a) * q * .98]; }, 260, 26, {
      round: true, w: 14, h: 2, flip: true, paint: (p, n, u, v) => { const k = lobe(u * TAU); return [...mix(mix(mix(skinTint(p[0], p[1], p[2], .3 + p[1], 97, 2), WAX, smooth(.4, .7, p[1]) * .5), DEEP, smooth(.8, .2, k) * .85), [.45, .2, .26], smooth(.45, .1, v) * .7), LIFE * k]; }
    }), 'hide', [1050, 300, 120]);
    // the arm: up out of the pool, over the rim, four fingers down its outer side
    const A = [-.5, .84], th = Math.atan2(A[0], -A[1]), dir = [Math.sin(th), -Math.cos(th)], side = [Math.cos(th), Math.sin(th)], P = (o, y, s, r) => [dir[0] * o + side[0] * s, y, dir[1] * o + side[1] * s, r];
    const old = (p, n, u, v) => [...mix(mix(WAX, OCHRE, .5 + .5 * noise(p[0] * 4, p[1] * 4, p[2] * 4, 3)), BRUISE, smooth(.3, .8, v) * .5 + smooth(.25, 0, p[1]) * .4), LIFE];
    const finger = (pts, n, r) => { const c = curve(pts, 6), k = pts.length - 1; w.add(hose(c.map(p => p.slice(0, 3)), 10, 36, { r: (a, t) => { const f = Math.min(c.length - 1.001, t * (c.length - 1)), i = f | 0, q = t * k, joint = 1 + .28 * Math.exp(-(((q - Math.round(q)) * 3.4) ** 2)) * (t > .05 && t < .95 ? 1 : 0); return Math.max(.004, lerp(c[i][3], c[i + 1][3], f - i) * joint); }, w: 1.5, paint: old }), 'hide', n); };
    finger([P(.2, -.3, .1, .15), P(.75, .35, .05, .13), P(1.25, .86, 0, .105), P(1.6, .92, 0, .12)], [130, 40, 12]);
    [[-.27, -.42, .02], [-.09, -.14, .1], [.09, .16, .08], [.25, .44, -.02]].forEach(([s0, s1, more]) => finger([P(1.45, .9, s0 * .4, .1), P(2.0, 1.0 + more * .4, s0, .075), P(2.52 + more, .96 + more, s1 * .85, .058), P(2.84 + more, .5, s1, .045), P(2.88 + more, .08, s1 * 1.05, .012)], [92, 30, 10]));
    finger([P(1.35, .85, .1, .09), P(1.6, .86, .5, .07), P(1.95, .82, .82, .055), P(2.2, .72, .96, .012)], [70, 22, 8]);
    return w.done({ reach: 1.1 });
  },
  // The shed skin of a tall thing. It stood up out of it, and the skin still stands.
  moult() {
    return new Work().twice(less(moultSkin(0), 5200), 'hide', [1500, 430, 230], {}, INNER).done({ reach: 1.2 });
  },
  // Another, its arms still up in the air as it left them.
  moult_up() { return new Work().twice(less(moultSkin(1), 5200), 'hide', [1500, 430, 230], {}, INNER).done({ reach: 1.2 }); },
  // One that has fallen in on itself.
  moult_fallen() {
    const m = moultSkin(0), q = { ...m, p: m.p.slice() };
    for (let v = 0; v < q.p.length / 3; v++) { const o = v * 3, x = m.p[o], y = m.p[o + 1], z = m.p[o + 2], f = noise(x * 2.6, y * 2.2, 1, 9); q.p[o] = (y - 1.6) * .92 + z * .2; q.p[o + 1] = .02 + Math.max(0, (z + .55) * .2 + .07 + f * .06 + .1 * Math.abs(Math.sin(y * 5 + x * 2)) * smooth(-.4, .4, z)); q.p[o + 2] = x * 1.12 + .3 * Math.sin(y * 1.3) + f * .1; }
    return new Work().twice(again(q), 'hide', [1000, 290, 60], {}, INNER).done({ reach: .7 });
  }
};
await build(parts);
