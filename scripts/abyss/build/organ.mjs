// The Hollow: the Organ Canyons. Basalt columns that turn, higher up, into organ pipes of bone and dull metal.
//
// Everything is grown from two things: column(), drums of cracked rock one on another, and pipe(), a column whose upper part
// goes round and has a mouth pressed flat into it, as a pipe maker does it: lower lip, dark slit, upper lip like a leaf.
// Each part is made three times, coarser each time (k 0..2), from the same list of columns, so no level is left to
// thinning. What nobody on the ground can ever see (backs, tops) is thrown away at the end by seen().
//
//   node scripts/abyss/build/organ.mjs [name ...]
import { Shape, rng, clamp, lerp, smooth, noise, fbm, normals, tube, lathe, box, put, sheet, compact, flame, build } from '../kit.mjs';
import { THREE, BVH } from '../../plain/tools.mjs';

const TAU = Math.PI * 2, PI = Math.PI;
const mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];

/* ---------------------------------------------------------------- colours */
// Colours are given as what the surface shall look like (linear), not as a multiplier: `tone` divides by the surface's own.
const MEAN = { rock: [.099, .101, .093], bone: [.473, .416, .313], iron: [.155, .112, .084], flow: [.19, .185, .165], wax: [.6, .5, .32], cloth: [.329, .297, .226] };
const tone = (layer, c) => c.map((v, k) => clamp(v / MEAN[layer][k], .02, 1.98));
const BASALT = [.095, .11, .114], DUST = [.185, .19, .178], DAMP = [.056, .066, .067], HOLE = [.012, .017, .02];
// (the dark and the light end of each kind of pipe; `rock` is a column with a mouth in it, not yet turned into anything)
const PIPE = { bone: [.3, .29, .25], iron: [.13, .145, .145], flow: [.22, .225, .205], rock: [.075, .087, .09] }, PALE = { bone: [.47, .46, .41], iron: [.23, .25, .25], flow: [.36, .36, .33], rock: [.17, .18, .172] };
const STAIN = { bone: [.1, .085, .064], iron: [.085, .066, .05], flow: [.12, .12, .1], rock: [.05, .06, .06] }, GILT = [.215, .155, .075];

/* ---------------------------------------------------------------- the loom: rings of points laced together */
// ring: { p: [[x, y, z] ...], f: [0..1 round it, rising], c: colour for each point }
class Loom {
  constructor(k) { this.k = k; this.m = new Map(); }
  of(layer) { let g = this.m.get(layer); if (!g) this.m.set(layer, g = { p: [], n: [], uv: [], c: [], i: [] }); return g; }
  v(layer, p, u, v, c, glow = 0) { const g = this.of(layer), t = tone(layer, c); g.p.push(...p); g.n.push(0, 1, 0); g.uv.push(u, v); g.c.push(...t, glow); return g.p.length / 3 - 1; }
  tri(layer, ...i) { this.of(layer).i.push(...i); }
  // The skin between two rings, the lower first. wide: metres of texture in one turn; at: its shift; skip: sides left open.
  // lip: the first two sides are a mouth's leaf, 1 the lower lip, -1 the upper; gilt: the leaf's own colour, [r, g, b].
  lace(layer, A, B, { wide = 2, at = 0, skip = [], lip = 0, gilt = null } = {}) {
    const n = A.p.length, m = B.p.length, up = (p, R) => (R.v ?? p[1] - (R.in || 0)) + at;   // (v: how far along, for what lies; in: how far inward, for a torn edge)
    if (n === m && !A.loose && !B.loose) {
      for (let s = 0; s < n; s++) {
        if (skip.includes(s)) continue; const t = (s + 1) % n, f0 = A.f[s] * wide, f1 = (A.f[t] + (t ? 0 : 1)) * wide;
        const corner = (R, q, f, c = R.c[q]) => this.v(layer, R.p[q], f + at, up(R.p[q], R), c), a = corner(A, s, f0), b = corner(A, t, f1), c = corner(B, s, f0), d = corner(B, t, f1);
        if (!lip || s > 1) { this.tri(layer, a, b, c, c, b, d); continue; }
        // (each side of a mouth is one triangle of the round pipe and one of the leaf)
        const low = lip > 0, flat = q => gilt || times(q, .8), A1 = (q, f) => corner(A, q, f, flat(A.c[q])), B1 = (q, f) => corner(B, q, f, flat(B.c[q]));
        if (low) s ? this.tri(layer, a, b, d, A1(s, f0), B1(t, f1), B1(s, f0)) : this.tri(layer, a, b, c, B1(s, f0), A1(t, f1), B1(t, f1));
        else s ? this.tri(layer, c, b, d, A1(s, f0), A1(t, f1), B1(s, f0)) : this.tri(layer, a, d, c, A1(s, f0), A1(t, f1), B1(t, f1));
      }
      return;
    }
    let j0 = 0, best = 9; for (let j = 0; j < m; j++) { const d = Math.abs(((B.f[j] - A.f[0]) % 1 + 1.5) % 1 - .5); if (d < best) { best = d; j0 = j; } }
    const near = ((B.f[j0] - A.f[0]) % 1 + 1.5) % 1 - .5, fa = i => A.f[i % n] + (i >= n ? 1 : 0), fb = j => A.f[0] + near + ((B.f[(j0 + j) % m] - B.f[j0]) % 1 + 1) % 1 + (j >= m ? 1 : 0);
    const a = i => this.v(layer, A.p[i % n], fa(i) * wide + at, up(A.p[i % n], A), A.c[i % n]), b = j => this.v(layer, B.p[(j0 + j) % m], fb(j) * wide + at, up(B.p[(j0 + j) % m], B), B.c[(j0 + j) % m]);
    for (let i = 0, j = 0; i < n || j < m;) if (j >= m || i < n && fa(i + 1) <= fb(j + 1)) { this.tri(layer, a(i), a(i + 1), b(j)); i++; } else { this.tri(layer, b(j), a(i), b(j + 1)); j++; }
  }
  // A lid over a ring: up 1 (seen from above) or -1. mid: how far its middle stands out.
  lid(layer, A, up = 1, mid = null, shade = 1) {
    const n = A.p.length, ids = A.p.map((p, s) => this.v(layer, p, p[0], -p[2], times(A.c[s], shade)));
    if (mid !== null) { const q = [0, 1, 2].map(k => A.p.reduce((a, p) => a + p[k], 0) / n); q[1] += mid; const o = this.v(layer, q, q[0], -q[2], times(A.c[0], shade)); for (let s = 0; s < n; s++) up > 0 ? this.tri(layer, o, ids[s], ids[(s + 1) % n]) : this.tri(layer, o, ids[(s + 1) % n], ids[s]); return; }
    for (let s = 2; s < n; s++) up > 0 ? this.tri(layer, ids[0], ids[s - 1], ids[s]) : this.tri(layer, ids[0], ids[s], ids[s - 1]);
  }
  quad(layer, pts, c, glow = 0) { const w = Math.hypot(...[0, 1, 2].map(k => pts[1][k] - pts[0][k])), o = pts[0][0] * 1.7 + pts[0][2], i = pts.map((p, k) => this.v(layer, p, o + (k === 1 || k === 2 ? w : 0), p[1], Array.isArray(c[0]) ? c[k] : c, glow)); this.tri(layer, i[0], i[1], i[2], i[0], i[2], i[3]); }
  // The finished shape. hard: edges sharper than this stay sharp (basalt always keeps its own).
  shape(into = new Shape(), move = null) {
    for (const [layer, g] of this.m) {
      if (move) for (let v = 0; v < g.p.length; v += 3) { const q = move(g.p[v], g.p[v + 1], g.p[v + 2]); g.p[v] = q[0]; g.p[v + 1] = q[1]; g.p[v + 2] = q[2]; }
      into.add(normals(g, layer === 'rock' ? 42 : [50, 72, 95][this.k]), layer);
    }
    return into;
  }
}

/* ---------------------------------------------------------------- columns */
// The plan of a column: its corners as [turn 0..1, radius share]. Mostly six, some five or seven, none regular.
function plan(R, n = R() < .72 ? 6 : R() < .6 ? 5 : 7) { const t = R(); return Array.from({ length: n }, (_, k) => [(t + (k + (R() - .5) * .34) / n) % 1, .9 + R() * .2]).sort((a, b) => a[0] - b[0]); }
const hexRing = (x, y, z, r, corners, tilt, c) => { const p = corners.map(([f, s]) => { const dx = Math.sin(f * TAU) * r * s, dz = Math.cos(f * TAU) * r * s; return [x + dx, Math.max(0, y + dx * tilt[0] + dz * tilt[1]), z + dz]; }); return { p, f: corners.map(q => q[0]), c: p.map(q => typeof c === 'function' ? c(...q) : c) }; };
// How basalt looks at a height: damp and dark at the foot, dusty where it has stood in the draught, every drum its own grey.
const basalt = own => (x, y, z) => { const n = fbm(x * .5, y * .23, z * .5, 71, 2); let c = times(BASALT, own * (1 + n * .7)); c = mix(DAMP, c, smooth(-.4, 2.2, y + n * 1.6)); return mix(c, DUST, clamp(smooth(3, 22, y) * .34 + n * .22)); };
// Drums from y0 to y1. Returns the ring they end in, so a pipe can go on from it.
//   end    'pipe' (left open), 'flat', 'broken' (a slanting, chipped top)     hang: its underside is seen
function column(L, R, { x, z, r, y0 = 0, y1, lean = [0, 0], corners = plan(R), end = 'broken', hang = false, face = 0, own = .75 + R() * .5, joint = [1.8, 4.6] }) {
  const k = L.k;
  if (k === 2) {                                     // from afar: the two faces that are seen
    const c = basalt(own), P = (f, y) => [x + Math.sin((f + face) * TAU) * r * 1.02 + lean[0] * (y - y0), y, z + Math.cos((f + face) * TAU) * r * 1.02 + lean[1] * (y - y0)], q = [P(-.23, y0), P(R() * .1 - .05, y0), P(.23, y0)], u = [P(-.23, y1 - R() * r), P(R() * .1 - .05, y1), P(.23, y1 - R() * r)];
    for (let s = 0; s < 2; s++) L.quad('rock', [q[s], q[s + 1], u[s + 1], u[s]], [c(...q[s]), c(...q[s + 1]), c(...u[s + 1]), c(...u[s])]); if (hang) L.quad('rock', [q[0], q[1], q[2], P(.5, y0)], c(...q[0])); return null;
  }
  const cuts = [y0]; if (k === 0) for (let y = y0 + lerp(...joint, R()); y < y1 - .6; y += lerp(...joint, R())) cuts.push(y); cuts.push(y1);
  const wide = r * TAU, at = R() * 5, X = y => x + lean[0] * (y - y0), Z = y => z + lean[1] * (y - y0); let last = null, tilt = [0, 0], s = 1;
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1], b = cuts[i], top = i === cuts.length - 1, was = s, c = basalt(own * (.84 + R() * .34)); s = k ? 1 : .94 + R() * .1;
    const dx = (R() - .5) * .07 * r, dz = (R() - .5) * .07 * r, low = hexRing(X(a) + dx, a, Z(a) + dz, r * s, corners, tilt, c);
    if (!k && i > 1 && s < was && a < 2.4) L.lid('rock', { ...last, c: last.c.map(q => mix(q, DUST, .5)) }, 1);          // the ledge a smaller drum leaves
    if (i > 1 ? s > was : hang) { if (hang && i === 1) low.p.forEach(p => { p[1] += (R() - .5) * r * .5; }); L.lid('rock', low, -1, hang && i === 1 ? r * .3 : null, .75); }
    tilt = top && end === 'broken' ? [(R() - .5) * 1.1, (R() - .5) * 1.1] : [(R() - .5) * .16, (R() - .5) * .16];
    const high = hexRing(X(b) + dx, b, Z(b) + dz, r * s, corners, tilt, c); if (top && end !== 'flat' && !k) high.p.forEach(p => { p[1] = Math.max(.03, p[1] + (end === 'pipe' ? R() * R() * 2.6 - .3 : -R() * .35) * r); });
    L.lace('rock', low, high, { wide, at }); last = high;
  }
  if (end !== 'pipe') L.lid('rock', { ...last, c: last.c.map(q => mix(q, DUST, .55)) }, 1, end === 'broken' && k < 2 ? (R() - .6) * r * .4 : null);
  return last;
}

/* ---------------------------------------------------------------- pipes */
const MOUTH = .12;                                   // half the mouth's width, in turns
// The turns of a pipe's ring: the mouth's two corners and its middle, then the rest of the way round.
const turns = (n, face, mid) => { const l = mid ? [-MOUTH, 0, MOUTH] : [-MOUTH, MOUTH], rest = n - l.length; for (let k = 1; k <= rest; k++) l.push(MOUTH + (1 - 2 * MOUTH) * k / (rest + 1)); return l.map(v => v + face); };
// One pipe, out of its column's last ring (foot) or from y0, up to h.
//   layer 'bone' | 'iron' | 'flow' | 'rock'; mouth: height of the lower lip; face: where the mouth looks (turns, 0: +z)
//   waist: how thin its foot is; flare: how wide its end (1: straight); broken: 0 whole, 1 torn off; collar: a joint half way up
//   gape: the mouth's height (0: none); gilt: a colour for the lips' leaves
function pipe(L, R, { x, z, r, y0 = 0, h, foot = null, layer = 'bone', mouth, face = 0, waist = .8, flare = 1, broken = 0, lean = [0, 0], n = r > .75 ? 10 : r > .4 ? 8 : 7, inside = 2.4, own = .72 + R() * .5, collar = 0, gape = 1, gilt = null, low = 0 }) {
  const k = L.k; if (k) { n = r > .5 ? 6 : 5; if (gape) gape *= 1.25; }
  const wide = Math.max(1, Math.round(r * TAU / 1.6)) * 1.6, at = R() * 4, X = y => x + lean[0] * (y - low), Z = y => z + lean[1] * (y - low), sn = Math.sin(face * TAU), cs = Math.cos(face * TAU);
  const body = PIPE[layer], light = PALE[layer], stain = STAIN[layer], salt = R() * 60, sooty = R() * .3;
  const colour = (px, py, pz) => {
    const up = clamp((py - y0) / (h - y0)), streak = noise(px * 1.7 + salt, py * .09, pz * 1.7, 23), patch = fbm(px * .6 + salt, py * .35, pz * .6, 29, 2);
    let c = mix(body, light, clamp(up * .85 + patch * .7)); c = times(c, own * (1 + streak * .35)); if (streak > .1) c = mix(c, stain, (streak - .1) * (.9 + sooty)); return mix(times(stain, .8), c, smooth(-.2, 3.6, py - y0 + patch));
  };
  const at4 = (f, y, q) => [X(y) + Math.sin(f * TAU) * q, y, Z(y) + Math.cos(f * TAU) * q];
  mouth = mouth ?? y0 + r * 3.4; const cut = r * .72 * gape, tall = r * 2.3, tear = R() * TAU;
  const torn = (p, f, much = 1) => { p[1] += r * broken * (Math.sin(f * TAU + tear) * 1.3 + (R() - .5) * 1.5 * much); return p; };
  if (k === 2) {                                     // from afar: the half that is seen, and a dark slit
    const strip = (r0, h0, r1, h1) => { const f = [-.23, 0, .23].map(v => v + face), a = f.map(v => at4(v, h0, r0)), b = f.map(v => at4(v, h1, r1)); if (broken) b.forEach((p, s) => torn(p, f[s])); for (let s = 0; s < 2; s++) L.quad(layer, [a[s], a[s + 1], b[s + 1], b[s]], [colour(...a[s]), colour(...a[s + 1]), colour(...b[s + 1]), colour(...b[s])]); };
    strip(r, y0 - .3, r * flare, h); if (gape && r > .5) { const q = r * 1.06, s = .75 * r, P = (a, b) => [X(b) + sn * q + cs * a, b, Z(b) + cs * q - sn * a]; L.quad(layer, [P(-s, mouth), P(s, mouth), P(s, mouth + cut * 1.5), P(-s, mouth + cut * 1.5)], HOLE); }
    return;
  }
  const round = (y, q, press = 0) => {               // press: how far the mouth's flat is pushed in
    const f = turns(n, face, !k), p = f.map((t, s) => {
      if (!press || s > (k ? 1 : 2)) return at4(t, y, q); const mid = !k && s === 1, flat = Math.cos(MOUTH * TAU) - (mid ? press : press * .4), side = mid ? 0 : (s ? 1 : -1) * Math.sin(MOUTH * TAU);
      return [X(y) + q * (flat * sn + side * cs), y, Z(y) + q * (flat * cs - side * sn)];
    });
    return { p, f, c: p.map(q2 => colour(...q2)) };
  };
  // the pipe stands in the split stone of its column, whose edge is torn as if it had come out through it
  let ring = round(y0 - (foot ? .3 * r : 0), r * waist);
  if (foot) L.lace('rock', { ...foot, loose: true }, { ...ring, c: ring.c.map(() => times(BASALT, .5)) }, { wide: r * TAU, at });
  const lip = round(mouth, r, .3), up = round(mouth + cut, r, .5), over = round(mouth + cut + tall, r), from = mouth + cut + tall, on = (next, o = {}) => { L.lace(layer, ring, next, { wide, at, ...o }); ring = next; };
  if (!k && r > .4 && mouth - y0 > r * 3.2) on(round(mouth - r * 1.9, r * lerp(waist, 1, .8)));
  on(lip, { lip: k ? 0 : 1, gilt });
  if (gape) {
    on(up, { skip: k ? [0] : [0, 1] });
    if (k) L.quad(layer, [lip.p[0], lip.p[1], up.p[1], up.p[0]], HOLE); else {
      const D = p => [p[0] - sn * r * .5, p[1], p[2] - cs * r * .5], [a, , b] = lip.p, [d, m, c] = up.p, dim = times(colour(...d), .3), q = (pts, col) => L.quad(layer, pts, col);
      q([D(a), D(b), D(c), D(d)], HOLE); q([D(d), D(m), m, d], [HOLE, HOLE, dim, dim]); q([D(m), D(c), c, m], [HOLE, HOLE, dim, dim]); if (r > .4) { q([a, D(a), D(d), d], [dim, HOLE, HOLE, dim]); q([D(b), b, c, D(c)], [HOLE, dim, dim, HOLE]); }
      on(over, { lip: -1, gilt });
    }
  } else if (!k) on(over);
  if (collar) { for (const [t, q] of k ? [[0, 1.1]] : [[-.55, 1], [0, 1.17], [.55, 1]]) on(round(lerp(from, h, collar) + t * r * 1.6, r * q)); }
  if (!k && !collar && r > .4 && h - ring.p[0][1] > 7) on(round(lerp(ring.p[0][1], h, .5), r * lerp(1, flare, .15)));
  if (!k && flare > 1.05) on(round(h - r * 2.6, r * lerp(1, flare, .25)));
  const top = round(h, r * flare); if (broken) top.p.forEach((p, s) => torn(p, top.f[s])); top.c = top.c.map(c => mix(c, light, .4)); on(top);
  if (!k && broken) {                                // torn: one looks into it, at its pale edge and the dark inside
    const inn = { ...top, in: r * .2, p: top.p.map(p => [lerp(X(h), p[0], .84), p[1] - .02, lerp(Z(h), p[2], .84)]) }; on(inn); on({ ...inn, p: inn.p.map(p => [p[0], h - r * inside, p[2]]), c: inn.c.map(() => HOLE) });
  }
}
// A column that goes on as a pipe: stone up to `stone`, pipe up to h.
function grown(L, R, o) { const foot = column(L, R, { ...o, r: o.r * (1.06 + R() * .16), y1: o.stone, end: 'pipe', own: undefined }); pipe(L, R, { ...o, y0: o.stone, foot, mouth: o.mouth ?? o.stone + o.r * (2.6 + R() * 1.6) }); }
// A length of column lying about: middle, radius, length, turned.
function shard(L, R, x, y, z, r, l, rot, own = .8 + R() * .5) {
  const c = basalt(own), corners = L.k ? plan(R, 4) : plan(R, R() < .6 ? 6 : 5), ta = [(R() - .5) * .8, (R() - .5) * .8], tb = [(R() - .5) * .8, (R() - .5) * .8], q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), v = new THREE.Vector3();
  const ends = [-l / 2, l / 2].map((h, e) => { const t = e ? tb : ta, p = corners.map(([f, s]) => { const dx = Math.sin(f * TAU) * r * s, dz = Math.cos(f * TAU) * r * s; v.set(dx, h + dx * t[0] + dz * t[1], dz).applyQuaternion(q); return [x + v.x, y + v.y, z + v.z]; }); return { p, v: h, f: corners.map(w => w[0]), c: p.map(w => mix(c(...w), DUST, clamp((w[1] - y) / r) * .4)) }; });
  L.lace('rock', ends[0], ends[1], { wide: r * TAU, at: R() * 5 }); L.lid('rock', ends[1]); L.lid('rock', ends[0], -1);
}

/* ---------------------------------------------------------------- finishing */
// Throws away what no eye ever sees: looked at from rings of eyes round the part (radii in metres, heights in metres).
function seen(s, { far = [5, 8, 13, 24, 60, 150], high = [1.7], round = 18, from = 0 } = {}) {
  const p = [], idx = []; for (const g of s.groups.values()) { const b = p.length / 3; for (const v of g.p) p.push(v); for (const v of g.i) idx.push(v + b); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geo.setIndex(idx); const bvh = new BVH.MeshBVH(geo), ray = new THREE.Ray(), eyes = [];
  for (const y of high) for (const [j, r] of far.entries()) for (let i = 0; i < round; i++) { const a = (i + j * .37) / round * TAU + from; eyes.push([Math.sin(a) * r, y, Math.cos(a) * r]); }
  for (const g of s.groups.values()) {
    const keep = []; let last = 0;
    for (let t = 0; t < g.i.length; t += 3) {
      const P = [0, 1, 2].map(k => { const v = g.i[t + k] * 3; return [g.p[v], g.p[v + 1], g.p[v + 2]]; }), e = [0, 1, 2].map(k => P[1][k] - P[0][k]), f = [0, 1, 2].map(k => P[2][k] - P[0][k]), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n); if (l < 1e-7) continue;
      const spots = [[.34, .33, .33], [.8, .1, .1], [.1, .8, .1], [.1, .1, .8], [.45, .45, .1], [.1, .45, .45], [.45, .1, .45]].map(w => [0, 1, 2].map(k => P[0][k] * w[0] + P[1][k] * w[1] + P[2][k] * w[2] + n[k] / l * .006));
      let ok = false;
      search: for (let q = 0; q < eyes.length; q++) { const eye = eyes[(q + last) % eyes.length]; for (const c of spots) { const d = [eye[0] - c[0], eye[1] - c[1], eye[2] - c[2]]; if (d[0] * n[0] + d[1] * n[1] + d[2] * n[2] <= 0) break; const m = Math.hypot(...d); ray.origin.set(...c); ray.direction.set(d[0] / m, d[1] / m, d[2] / m); if (!bvh.raycastFirst(ray, THREE.DoubleSide, 0, m)) { ok = true; last = (q + last) % eyes.length; break search; } } }
      if (ok) keep.push(g.i[t], g.i[t + 1], g.i[t + 2]);
    }
    const c = compact({ ...g, i: keep }); Object.assign(g, c);
  }
  for (const [k, g] of s.groups) if (!g.i.length) s.groups.delete(k);
  return s;
}
const shaded = (s, o = {}) => s.shade({ rays: 40, reach: 6, dark: .38, ...o });
const levels = fn => [0, 1, 2].map(fn);

/* ---------------------------------------------------------------- the canyon's walls */
// Sets a row of columns shoulder to shoulder from x0 to x1: [[radius, stone, height, more], ...] -> wall()'s entries. The
// thicker one is, the further forward it stands; z(x) draws the row's line.
function abreast(x0, x1, z, list, side = 1) {
  const all = list.reduce((a, q) => a + q[0] * 2, 0), k = (x1 - x0) / all; let x = side > 0 ? x0 : x1;
  return list.map(([r, stone, h, more = {}]) => { const mid = x + side * r * k; x += side * r * 2 * k; return [mid, (typeof z === 'function' ? z(mid) : z) + side * (r - .4) * .55, r * Math.min(k, 1.12), stone, h, more]; });
}
// The slow bend all rock here has, more the higher it stands. (Nothing moves at a piece's foot, so walls still join.)
const sway = (much, salt = 0, tall = 24) => (x, y, z) => { const t = clamp(y / tall) ** 1.4 * much; return [x + noise(x * .07 + salt, y * .1, z * .1, 61) * t, y, z + noise(x * .09, y * .1 + salt, z * .1, 67) * t * .8]; };
// A wall piece from its lists. Each entry of front, back, crown: [x, z, r, stone, h, more]; without h it stays a column.
//   hung   the same with y0 in `more`: it hangs over a hollow     core  [x0, x1, z0, z1, h, y0]: the rock's own mass between the rows
//   ends   columns that close its two ends, for where the next piece stands at an angle
//   half   [x, z]: how far to the sides and forward its feet and rubble lie
function wall(k, { seed, front, back, crown = [], hung = [], ends = [], feet = 8, rubble = 7, core, half = [6.4, 2.6], move = sway(1.1, seed) }) {
  const L = new Loom(k), R = rng(seed);
  // (from afar two thin neighbours are one thicker pipe)
  const fewer = list => k < 2 ? list : list.reduce((a, e) => { const w = a[a.length - 1]; if (w && !w[7] && w[2] < .56 && e[2] < .56 && Math.abs(w[0] - e[0]) < 1.2) a[a.length - 1] = [(w[0] + e[0]) / 2, (w[1] + e[1]) / 2, (w[2] + e[2]) * .94, Math.max(w[3], e[3]), w[4] && e[4] ? Math.max(w[4], e[4]) : w[4] || e[4], { ...w[5], ...e[5] }, 0, true]; else a.push(e); return a; }, []);
  const row = (list, face, o = {}) => fewer(list).forEach(([x, z, r, stone, h, more = {}], i) => {
    const Q = rng(seed * 131 + i * 17 + Math.round(face * 999)), lean = more.lean || [(Q() - .5) * .03, (Q() - .5) * .022]; if (k === 2 && more.near) return;
    if (h) grown(L, Q, { x, z, r, stone, h, face, lean, layer: 'bone', broken: Q() < .25 ? .9 : 0, waist: .76 + Q() * .24, ...o, ...more }); else column(L, Q, { x, z, r, y1: stone, lean, end: 'broken', face, ...o, ...more });
  });
  row(front, 0); row(back, .5); row(crown, 0); row(hung, 0, { hang: true }); if (k < 2) { row(ends.filter(e => e[0] > 0), .25, { joint: [3.4, 6] }); row(ends.filter(e => e[0] < 0), .75, { joint: [3.4, 6] }); }
  for (const [x0, x1, z0, z1, h, y0 = 0] of core) { const P = [[x0, z1], [x1, z1], [x1, z0], [x0, z0]], c = times(BASALT, .62); for (let s = 0; s < 4; s++) { const [a, b] = [P[s], P[(s + 1) % 4]]; L.quad('rock', [[a[0], y0, a[1]], [b[0], y0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], c); } if (k === 2) L.quad('rock', P.map(([x, z]) => [x, h, z]), c); }
  // what broke off: stumps close to the foot, and lengths of column lying before them
  if (k < 2) {
    for (let i = 0; i < feet; i++) { const Q = rng(seed + i * 7), s = i & 1 ? 1 : -1, r = .3 + Q() * .32, x = (Q() - .5) * 2 * half[0], z = s * (half[1] + Q() * .75 - r * .3), y = .3 + Q() * Q() * 3.4; if (k && i > feet * .5) continue; column(L, Q, { x, z, r, y1: y, joint: [.7, 1.6], end: Q() < .4 ? 'flat' : 'broken' }); }
    for (let i = 0; i < [rubble, rubble * .3 | 0][k]; i++) { const Q = rng(seed * 3 + i * 5), s = i & 1 ? 1 : -1, r = .14 + Q() * Q() * .4; shard(L, Q, (Q() - .5) * 2.06 * half[0], r * .6, s * (half[1] + .2 + Q() * .5), r, r * (1.6 + Q() * 2.6), [PI / 2 + (Q() - .5) * .5, Q() * TAU, 0]); }
  }
  const s = shaded(L.shape(new Shape(), move), { reach: [6, 6, 9][k] });
  return seen(s, k === 2 ? { far: [90, 200, 380], high: [1.7, 80], round: 12 } : { from: .1 });
}
// Pipes standing in rings round a middle, each looking outward: tiers [[radius of the ring, n, r, stone, h, more], ...], where
// r, stone and h may be functions of 0..1 round it.
function bundle(k, { seed, tiers, core = [], move = sway(1.4, seed), feet = 0, foot = 2.6, eyes }) {
  const L = new Loom(k), R = rng(seed), at = (v, t) => typeof v === 'function' ? v(t) : v;
  tiers.forEach(([ring, n, r, stone, h, more = {}], j) => { for (let i = 0; i < n; i++) {
    const Q = rng(seed * 97 + j * 41 + i), t = (i + (n > 1 ? (Q() - .5) * .3 : 0)) / n, a = t * TAU, m = typeof more === 'function' ? more(i, t) : more, w = at(r, t) * (.9 + Q() * .2), o = { x: Math.sin(a) * ring, z: Math.cos(a) * ring, r: w, stone: at(stone, t) * (.85 + Q() * .3), h: at(h, t) * (.93 + Q() * .12), face: n > 1 ? t : 0, lean: [-Math.sin(a) * ring * .008 + (Q() - .5) * .02, -Math.cos(a) * ring * .008 + (Q() - .5) * .02], layer: 'bone', broken: Q() < .3 ? .9 : 0, waist: .76 + Q() * .24, ...m };
    if (o.h > o.stone + 2) grown(L, Q, o); else column(L, Q, { ...o, y1: o.stone });
  } });
  for (const [r, h] of core) for (let s = 0; s < 6; s++) { const P = q => [Math.sin(q / 6 * TAU) * r, Math.cos(q / 6 * TAU) * r], a = P(s), b = P(s + 1); L.quad('rock', [[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], times(BASALT, .62)); }
  if (k < 2) for (let i = 0; i < feet / (k + 1); i++) { const Q = rng(seed + i * 7), a = Q() * TAU, r = .28 + Q() * .3, d = foot + Q() * .5; if (Q() < .55) column(L, Q, { x: Math.sin(a) * d, z: Math.cos(a) * d, r, y1: .3 + Q() * Q() * 2.6, joint: [.7, 1.6] }); else shard(L, Q, Math.sin(a) * (d + .3), r * .5, Math.cos(a) * (d + .3), r * .7, r * 3, [PI / 2 + (Q() - .5) * .5, Q() * TAU, 0]); }
  const s = shaded(L.shape(new Shape(), move), { reach: [6, 6, 9][k] });
  return seen(s, k === 2 ? { far: [90, 200, 380], high: [1.7, 90], round: 12 } : { far: [5, 8, 13, 26, 80, 170], ...eyes });
}

/* ---------------------------------------------------------------- honeycomb: columns that share their sides */
// Cells d metres apart; fn(x, z, Q) -> [foot, top] of the column standing there, or null. Only what stands free is drawn.
function comb(L, seed, { d, half: [hx, hz], fn, tilt = .16, own = [.7, 1.3], dusty = .5 }) {
  const nz = Math.ceil(hz / d / .866) + 1, nx = Math.ceil(hx / d) + nz, cells = new Map(), key = (q, r) => q + ',' + r, V = (x, z) => { const a = Math.round(x * 50), b = Math.round(z * 50), j = d * .2; return [x + noise(a * .31, b * .37, 1, seed) * j * 1.6, z + noise(a * .41, b * .29, 9, seed) * j * 1.6]; };
  for (let r = -nz; r <= nz; r++) for (let q = -nx; q <= nx; q++) {
    const x = d * (q + r / 2), z = d * .866 * r, Q = rng(seed * 7919 + (q + 60) * 211 + (r + 60) * 17); if (Math.abs(x) > hx || Math.abs(z) > hz) continue; const e = fn(x, z, Q); if (!e) continue;
    const c = Array.from({ length: 6 }, (_, k) => V(x + Math.sin(k / 6 * TAU) * d * .5774, z + Math.cos(k / 6 * TAU) * d * .5774)), t = [0, 0, 0, 0].map(() => (Q() - .5) * 2 * tilt), top = c.map(p => Math.max(e[0], e[1] + (p[0] - x) * t[0] + (p[1] - z) * t[1])), low = c.map(p => e[0] ? e[0] + (p[0] - x) * t[2] + (p[1] - z) * t[3] : 0);
    cells.set(key(q, r), { q, r, x, z, c, top, low, look: basalt(lerp(...own, Q())), Q });
  }
  const next = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
  for (const e of cells.values()) {
    const n = e.c.length, at = e.Q() * 5, ring = (ys, pale) => ({ p: e.c.map((p, k) => [p[0], ys[k], p[1]]), f: e.c.map((_, k) => k / 6), c: e.c.map((p, k) => mix(e.look(p[0], ys[k], p[1]), DUST, pale)) });
    L.lid('rock', ring(e.top, dusty)); if (Math.min(...e.low) > .2) L.lid('rock', ring(e.low, 0), -1, null, .8);
    for (let k = 0; k < n; k++) {
      const j = (k + 1) % n, mx = (e.c[k][0] + e.c[j][0]) / 2 - e.x, mz = (e.c[k][1] + e.c[j][1]) / 2 - e.z, f = Math.atan2(mx, mz);
      let o = null, best = 9; for (const [dq, dr] of next) { const a = Math.atan2(dq + dr / 2, dr * .866), w = Math.abs(((a - f) / TAU % 1 + 1.5) % 1 - .5); if (w < best) { best = w; o = cells.get(key(e.q + dq, e.r + dr)); } }
      const side = (y0, y1, y2, y3) => { if (Math.max(y3 - y0, y2 - y1) < .015) return; const p = [[e.c[k][0], y0, e.c[k][1]], [e.c[j][0], y1, e.c[j][1]], [e.c[j][0], Math.max(y1, y2), e.c[j][1]], [e.c[k][0], Math.max(y0, y3), e.c[k][1]]]; L.quad('rock', p.map(v => [v[0], v[1], v[2]]), p.map((v, q) => mix(e.look(...v), DUST, q > 1 ? dusty * .4 : 0))); };
      const twin = (l, v) => { let b = 0, w = 9; o.c.forEach((p, q) => { const m = Math.hypot(p[0] - v[0], p[1] - v[1]); if (m < w) { w = m; b = q; } }); return l[b]; };
      if (!o) side(e.low[k], e.low[j], e.top[j], e.top[k]);
      else { side(Math.max(e.low[k], twin(o.top, e.c[k])), Math.max(e.low[j], twin(o.top, e.c[j])), e.top[j], e.top[k]); if (Math.max(...o.low) > .2) side(e.low[k], e.low[j], Math.min(e.top[j], twin(o.low, e.c[j])), Math.min(e.top[k], twin(o.low, e.c[k]))); }
    }
  }
  return cells;
}

/* ---------------------------------------------------------------- small things */
const hard = (L, s = new Shape(), o = {}) => shaded(L.shape(s, o.move), o);
const WAX = [.62, .52, .34], bony = own => (x, y, z) => { const n = fbm(x * 5, y * 5, z * 5, 91, 2); return tone('bone', times(mix([.5, .47, .4], [.2, .165, .11], clamp(.3 + n * .9)), own)); };
// A candle burnt down to h metres, in the wax it has shed.
function candle(s, k, x, y, z, h, r = .032) {
  const w = tone('wax', times(WAX, .85 + ((x * 7.3 + z * 3.1) % 1 + 1) % 1 * .3));
  s.add(lathe(k ? [[r * 1.5, 0], [r, h]] : [[r * 2.1, 0], [r * 1.25, h * .12], [r * .96, h * .5], [r * 1.12, h], [0, h * .985]], [5, 4, 3][k], { hard: 80 }), 'wax', { at: [x, y, z], tint: w }); flame(s, x, y + h, z, [.075, .085, .11][k], { lod: k });
}
// What a cluster of candles has shed over the edge it stands on (x, y, z: the edge's middle): one broad skirt, w wide, whose hem
// runs down in many short tongues, up to l metres.
function skirt(s, x, y, z, w, l) {
  const n = 9, down = j => j === 0 || j === n ? .12 : (j % 2 ? .5 : .24) + .5 * ((Math.sin((j + x * 9 + y * 5) * 12.9) * 43758.5 % 1 + 1) % 1) * (1 - Math.abs(j / n - .5));
  s.add(sheet((u, v) => { const j = Math.round(u * n), t = (u - .5) * w; return v < .3 ? [x + t * .9, y - l * down(j), z + .012] : v < .6 ? [x + t * .97, y - l * .1, z + .035 * (1 - (u * 2 - 1) ** 2) + .012] : v < .9 ? [x + t, y + .014, z + .004] : [x + t * .8, y + .03 * (1 - (u * 2 - 1) ** 2) + .004, z - w * .38]; }, n, 3, { width: w, height: l, double: false }), 'wax', { tint: (a, b) => tone('wax', times(WAX, clamp(.82 + (b - y) * .6 + noise(a * 20, b * 6, z, 4) * .2, .5, 1.1))) });
}
// A long bone from a to b, thick at its ends.
function longbone(s, a, b, r, n = 5, own = 1, knob = 1.7) { const at = (t, q, o = 0) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t) + o, lerp(a[2], b[2], t), r * q]; s.add(tube([at(0, knob * .7), at(.06, knob), at(.2, 1), at(.8, .95), at(.94, knob * .95), at(1, knob * .6)], n), 'bone', { tint: bony(own) }); }
// Candlelight laid on by hand round flames ([[x, y, z], ...], each reaching `reach` metres), so a shrine is warm at any distance.
function firelit(s, flames, reach, power = .16) {
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length / 3; v++) {
    const o = v * 3, c = v * 4; if (g.c[c + 3] > .3) continue; let w = 0;
    for (const f of flames) { const d = [f[0] - g.p[o], f[1] - g.p[o + 1], f[2] - g.p[o + 2]], l = Math.hypot(...d) || .01; if (l < reach) w += (1 - l / reach) ** 2 * clamp((d[0] * g.n[o] + d[1] * g.n[o + 1] + d[2] * g.n[o + 2]) / l * .8 + .3); }
    if (w < .01) continue; w = 1 - Math.exp(-w); const lum = (g.c[c] + g.c[c + 1] + g.c[c + 2]) / 3; [1.75, .82, .3].forEach((q, k) => { g.c[c + k] = lerp(g.c[c + k], lum * q, w * .75); }); g.c[c + 3] = Math.max(g.c[c + 3], w * power);
  }
  return s;
}
// A part of `fn(k)`, each level seen from where it is looked at.
const looked = (fn, eyes = {}) => levels(k => { const s = fn(k); return k === 2 ? s : seen(s, { far: [2.5, 4, 7, 14, 40], high: [1.7], round: 16, ...eyes }); });
const turned = (part, o) => new Shape().join(part, o);

const STUMPS = [[-2, -1.7, .56, 3.1], [.4, -2.3, .46, 1.2], [2.3, -1, .6, 2.1], [-2.5, .9, .44, .9], [-.3, .5, .52, 1.7], [1.5, 2.1, .5, 3.5], [-1.2, 2.5, .4, .55]];   // x, z, radius, height
const I = { layer: 'iron' }, D = { own: .5 }, B = { layer: 'rock' }, G = { layer: 'iron', gilt: GILT };
const parts = {
  // The Great Front: three towers of the greatest pipes, and between them flats whose tops run in a V.
  canyon_a: () => levels(k => wall(k, {
    seed: 5, core: [[-6.1, 6.1, -1.5, 1.4, 9]], ends: [[-6.35, .75, .74, 12.4], [-6.45, -.75, .7, 9.6], [6.4, .7, .72, 10.8], [6.35, -.8, .76, 13.6]],
    front: abreast(-7, 7, 2.15, [[.42, 7, 13, B], [.8, 4.6, 20.4, { broken: 0, collar: .5 }], [.36, 3.2, 12.6, { ...G, broken: 0 }], [.34, 4, 13.6, G], [.36, 4.7, 15, { ...G, broken: 1.2 }], [.4, 5.5, 16.6, G], [.72, 7.4, 20.8, B], [1.08, 6.2, 24, { broken: 0, collar: .6 }], [.7, 8.2, 22, { broken: 0 }],
      [.42, 5.6, 17.4, G], [.37, 4.6, 9.4, { ...G, broken: 1.6 }], [.36, 3.9, 14.4, G], [.34, 3, 12.8, { ...G, broken: 0 }], [.86, 5.4, 19, { broken: 1 }], [.44, 9.2]]),
    back: abreast(-7, 7, -2.15, [[.62, 9.4], [.74, 7.6, 18.6, D], [.6, 13.4], [.5, 9.6], [.66, 11.2, 20.4, B], [.9, 13.2, 23], [.56, 8.2], [.62, 6.2, 16.4, I], [.6, 10.4], [.72, 14.6, 21.6, B], [.58, 12], [.68, 8, 17.4, { broken: 1 }]], -1),
    crown: [[-5.2, 0, .66, 11, 18.2, D], [-3.4, -.3, .74, 12, 21, B], [-1.7, .3, .6, 11, 22.6, I], [2.5, 0, .7, 12, 22.4], [4.1, -.3, .66, 11, 19.8, B], [5.8, .2, .6, 10, 17.4, I]]
  })),
  // The Hanging Cliff: basalt nearly to the top. Under columns that broke off and hang there, a small rank of pipes stands in
  // the hollow with its mouths at a man's height. Behind: long thin pipes, and one of them has gone.
  canyon_b: () => levels(k => wall(k, {
    seed: 23, core: [[-6.1, -3.6, -1.5, 1.4, 11], [3.8, 6.1, -1.5, 1.4, 10], [-3.6, 3.8, -1.5, -.7, 12], [-3.6, 3.8, -1, .9, 14, 8.6]], ends: [[-6.4, .75, .72, 13.2], [-6.4, -.7, .76, 10.4], [6.4, .75, .74, 9.8], [6.4, -.75, .72, 12.6]],
    front: [...abreast(-7, -3.1, 2.2, [[.56, 11.6], [.7, 14.4, 21.4, B], [.6, 9.2], [.62, 16.8]]), ...abreast(3.3, 7, 2.2, [[.66, 15.2, 20.6, { broken: 1 }], [.52, 8.4], [.72, 12.8], [.5, 10.2, 15.4, I]]),
      ...abreast(-2.9, 3.1, -.3, [[.42, .9, 7.4, G], [.38, .7, 6.6, G], [.36, .6, 6.2, { ...G, broken: 1.5 }], [.44, 1, 7.6, G], [.36, .6, 6.4, G], [.38, .8, 7, G], [.42, 1, 7.8, G]])],
    hung: [...abreast(-3.1, 3.3, 2.15, [[.52, 17.6, 0, { y0: 4.7 }], [.6, 14.2, 22.8, { y0: 6.2 }], [.56, 18.4, 0, { y0: 7.3 }], [.7, 15.6, 23.6, { y0: 6.6, broken: 0, flare: 1.3 }], [.54, 16.2, 0, { y0: 7.7 }], [.58, 13.4, 20.2, { ...B, y0: 5.6 }]]), ...abreast(-2.8, 3, .9, [6.9, 8.1, 7.4, 8.3, 6.6].map(y0 => [.6, 9, 0, { y0, near: true }]))],
    back: abreast(-7, 7, -2.1, [[.72, 9.6, 18, B], [.46, 1.6, 12.4, I], [.5, 2.2, 13.8, I], [.54, 3, 15.2, { ...I, broken: 0 }], [.6, 3.8, 17, I], [.8, 6.4, 20.6, { broken: 0 }], [.6, 3.4, 5.2, { ...I, broken: 2, gape: 0 }], [.56, 2.8, 15.8, I], [.5, 2, 14, I], [.46, 1.4, 12.2, { ...I, broken: 1.4 }], [.7, 12.4], [.6, 8.6]], -1),
    crown: [[-4.6, -.2, .7, 13, 22.8], [-.6, -.7, .7, 13, 21.8, { ...B, near: true }], [1.9, -.6, .66, 13, 23.8], [4.9, 0, .7, 12, 18.6, { ...D, near: true }], ...[[-3.35, .85, .6, 9.4], [-3.15, -.05, .46, 5.2], [3.6, .9, .62, 8.8], [3.4, 0, .48, 6.4]].map(e => [...e, 0, { near: true }])]
  })),
  // The Ruin: its middle has fallen, the far glow shows through, and one great pipe leans in the breach.
  canyon_c: () => levels(k => wall(k, {
    seed: 41, core: [[-6.1, -2.6, -1.5, 1.5, 9], [-2.6, 3.2, -1.3, 1.2, 2.6], [3.2, 6.1, -1.5, 1.5, 6.4]], ends: [[-6.4, .75, .74, 12.6], [-6.4, -.75, .7, 9.4], [6.4, .7, .72, 8.4], [6.4, -.8, .74, 6.6], [-2.4, 1, .62, 9.6], [-2.3, -.2, .7, 11.2], [-2.45, -1.1, .56, 8.2]], feet: 12, rubble: 12,
    front: [...abreast(-7, -1.9, 2.2, [[.6, 7.4, 17.4, { broken: 1 }], [.86, 9.2, 23.4, { broken: 0, collar: .5 }], [.58, 12.4], [.7, 6.4, 19.6, B], [.5, 7.6]]), ...abreast(-1.8, 2.5, 1.9, [[.62, 3.8, 6.2, { broken: 2, gape: 0 }], [.5, 2], [.7, 3.2, 5.4, { broken: 1.8, gape: 0 }], [.52, 2.6]]), ...abreast(2.6, 7, 2.2, [[.56, 5.4, 8.4, { ...I, broken: 1.6 }], [.74, 6.6, 14.6, { broken: 1 }], [.5, 8.8], [.64, 5.2, 16.6, B]]), [-.6, 1.5, .62, .8, 14.2, { lean: [.34, -.07], broken: 1.4, waist: 1 }]],
    back: [...abreast(-7, -2, -2.2, [[.7, 11.6], [.64, 8, 20.2, D], [.72, 13.8, 21.6, B], [.56, 9.2], [.62, 5.6, 9.8, { broken: 1.8 }]], -1), ...abreast(-1.9, 2.5, -1.9, [[.6, 3.2], [.66, 2.4, 4.8, { broken: 1.8, gape: 0 }], [.56, 3.9], [.5, 2.2]], -1), ...abreast(2.6, 7, -2.2, [[.66, 6.2, 12.8, I], [.7, 8.6], [.6, 5.8, 15.2, { broken: 1 }], [.58, 10.4]], -1)],
    crown: [[-5.8, 0, .7, 11, 19.6, I], [-3.9, .1, .74, 11, 22.2], [4.4, .1, .7, 8, 17.8, B], [6, -.2, .62, 8, 13.4, I], [3, .9, .6, 7.4], [2.9, -.2, .66, 6.2], [3, -1.1, .56, 8.2], [-1, .1, .78, 3.4], [.5, -.2, .84, 2.9], [1.8, .1, .7, 3.7]]
  })),
  // Closes a wall's end, or stands alone where canyons meet.
  organ_pier: () => levels(k => bundle(k, { seed: 8, feet: 7, foot: 2.4, core: [[1.5, 8]], tiers: [[0, 1, 1.05, 10, 26, { broken: 0, collar: .45 }], [1.75, 8, t => .62 + .16 * Math.sin(t * 19), t => 5.5 + 3 * Math.sin(t * TAU + 1), t => 15 + 5.5 * Math.sin(t * TAU), i => [{}, B, I, { h: 0 }, B, {}, D, B][i]]] })),
  // The Great Voice: the tallest thing in the canyons, seen over every wall.
  pipe_tower: () => levels(k => bundle(k, { seed: 12, feet: 12, foot: 3.8, core: [[2.6, 12]], move: sway(1.5, 5, 48), tiers: [
    [0, 1, 1.75, 16, 47, { broken: .7, collar: .5, mouth: 25, own: 1, gilt: GILT }], [2, 6, .84, t => 12 + 3 * Math.sin(t * TAU), t => 25 + 11 * t, i => [{}, B, { broken: 1 }, I, {}, B][i]],
    [3.3, 12, t => .66 + .14 * Math.sin(t * 25), t => 5.4 + 3.4 * Math.sin(t * TAU + 2), t => 11 + 12 * ((t + .3) % 1), i => [I, {}, B, { h: 0 }, D, I, {}, B, I, { h: 0 }, {}, B][i]]] })),
  // Single stretches of front, for squares and for the other lands.
  pipes_a: () => levels(k => wall(k, {
    seed: 61, core: [[-2.1, 2.1, -.16, .16, 2.6]], ends: [[-2.2, 0, .3, 3.6], [2.2, 0, .32, 4.4]], half: [2.2, .3], feet: 6, rubble: 5, move: sway(.7, 3),
    front: abreast(-2.45, 2.45, .36, [[.46, 2.6, 10.4, { broken: 0 }], [.25, 1.6, 7.2, G], [.24, 1.9, 7.8, G], [.26, 2.3, 8.8, { ...G, broken: 1.4 }], [.52, 3, 13.8, { broken: 0, collar: .55 }], [.27, 2.4, 9.4, G], [.24, 2, 8.2, G], [.25, 1.5, 5, { ...G, broken: 1.6 }], [.44, 2.8, 11.2, { broken: 1 }]]),
    back: abreast(-2.45, 2.45, -.36, [[.42, 4.4, 9.8, B], [.4, 3.2], [.5, 3.8, 11.8, I], [.38, 5], [.46, 3.4, 12.6, B], [.4, 4.2, 8.6, D], [.4, 2.8]], -1)
  })),
  pipes_b: () => levels(k => wall(k, {
    seed: 73, core: [[-3, 3, -.4, .4, 5]], ends: [[-3.1, 0, .42, 7.2], [3.1, 0, .4, 5.8]], half: [3.1, .5], feet: 7, rubble: 6, move: sway(.9, 7),
    front: abreast(-3.45, 3.45, .5, [[.46, 6.4], [.64, 4.6, 17.6, { broken: 0 }], [.32, 3, 12.2, G], [.34, 3.8, 13.6, { ...G, broken: 1.4 }], [.84, 5.6, 22, { broken: 0, collar: .55 }], [.56, 7.2, 18.6, B], [.34, 4, 12.6, G], [.3, 3.2, 11, G], [.62, 4.8, 16, { broken: 1 }]]),
    back: abreast(-3.45, 3.45, -.5, [[.5, 7.6, 14.6, B], [.56, 6.2], [.62, 8.4, 19.4, D], [.5, 5.4], [.7, 9.2, 20.4, B], [.54, 6.8, 15.4, I], [.5, 5]], -1)
  })),
  // A bridge of columns high over the way: they broke off at their joints and hold one another. 15 m clear, 8 m high.
  column_bridge: () => levels(k => {
    const L = new Loom(k), d = [1.12, 1.7, 3.4][k], R = rng(3);
    comb(L, 19, { d, half: [11.8, 2.55], tilt: [.3, .2, 0][k], dusty: .35, fn(x, z, Q) {
      const a = Math.abs(x), arch = 9.6 - Math.max(0, a / 7.6) ** 3 * 2.6, n = noise(x * .35, z * .5, 2, 44), top = 14.4 + n * 1.6 - (1 - a / 12) * 1.3 - Math.abs(z) * .5 + Q() * 1.1; if (a > 11.2 && Math.abs(z) > 1.6) return Q() < .5 ? [0, 3 + Q() * 5] : null;
      return a > 7.7 ? [0, top + (a > 9.6 ? 1.4 + Q() * 2 : 0)] : [Math.min(top - 1.4, arch - (k ? .6 : Q() * Q() * 2.8)), top];
    } });
    for (const [x, z, r, h, more] of [[-10.2, .5, .62, 23.4, { collar: .5 }], [-9, -.9, .5, 19.6, B], [9.4, .7, .56, 20.8, { broken: 1.2 }], [10.4, -.6, .46, 18.2, I], [-3.4, -.4, .4, 17.6, { broken: 1.4 }]]) grown(L, rng(x * 10 | 0), { x, z, r, y0: 12, stone: 15, h, layer: 'bone', ...more });
    for (let i = 0; i < [9, 4, 0][k]; i++) { const r = .2 + R() * .3; shard(L, R, (R() < .5 ? -1 : 1) * (8 + R() * 4), r * .5, (R() - .5) * 6.4, r, r * 3, [PI / 2 + (R() - .5) * .5, R() * TAU, 0]); }
    return seen(shaded(L.shape(new Shape(), sway(.5, 2)), { reach: 7 }), k === 2 ? { far: [90, 200, 380], high: [1.7, 80], round: 12 } : { far: [.1, 4, 9, 14, 30, 90, 170] });
  }),
  // Stumps one walks round, and a scatter of them to walk between.
  basalt_stumps_a: () => looked(k => { const L = new Loom(k); comb(L, 7, { d: [.86, 1.25, 1.9][k], half: [2.6, 2.5], tilt: .22, fn(x, z, Q) { const a = Math.hypot(x / 2.6, z / 2.4); if (a > .9 + noise(x * .8, z * .8, 5, 3) * .16) return null; return [0, Math.max(.12, (2.2 - a * 1.8) * (.95 + noise(x * .9, z * .9, 2, 8) * .5 + (Q() - .5) * .3))]; } }); return hard(L); }, { far: [3.4, 6, 14, 40] }),
  basalt_stumps_b: () => looked(k => {
    const L = new Loom(k), R = rng(31), Q = rng(32);
    for (const [x, z, r, h] of STUMPS) {
      if (k < 2) { column(L, R, { x, z, r, y1: h, joint: [.8, 1.7], lean: [(R() - .5) * .09, (R() - .5) * .09] }); continue; }
      const c = basalt(1), f = [.125, .375, .625, .875], ring = y => { const p = f.map(t => [x + Math.sin(t * TAU) * r * 1.1, y, z + Math.cos(t * TAU) * r * 1.1]); return { p, f, c: p.map(q => c(...q)) }; }; L.lace('rock', ring(0), ring(h)); L.lid('rock', ring(h));
    }
    if (k < 2) for (let i = 0; i < 6; i++) { const r = .1 + Q() * .16; shard(L, Q, (Q() - .5) * 5.4, r * .5, (Q() - .5) * 5.4, r, r * 2.6, [PI / 2, Q() * TAU, 0]); }
    return hard(L);
  }, { far: [.4, 3.4, 6, 14, 40] }),
  // The ground itself where columns were worn down level: a pavement nobody laid.
  basalt_floor: () => looked(k => { const L = new Loom(k); comb(L, 13, { d: [.92, 1.5, 2.6][k], half: [3.2, 3], tilt: .03, dusty: .45, own: [.6, 1.7], fn(x, z, Q) { const a = Math.hypot(x / 3.2, z / 3); return a > .88 + noise(x * .7, z * .7, 5, 4) * .24 ? null : [0, .035 + Q() * .13 * (1.1 - a * .6)]; } }); return hard(L, undefined, { reach: .6, dark: .5 }); }, { far: [1, 3.4, 8, 30] }),
  column_heap: () => looked(k => { const L = new Loom(k); for (let j = 0; j < [17, 12, 6][k]; j++) { const i = Math.floor(j * [1, 1.42, 2.84][k]), R = rng(77 + i * 3), a = i * 2.4, q = Math.sqrt(i / 17), r = lerp(.5, .2, q) * [1, 1.1, 1.4][k] * (.8 + R() * .4); shard(L, R, Math.sin(a) * q * 2, lerp(1.05, .16, q) * (k === 2 ? .7 : 1), Math.cos(a) * q * 1.6, r, r * (2.2 + R() * 2.4), [PI / 2 - .4 + R() * .8, R() * TAU, (R() - .5) * .8]); } return hard(L); }),
  // A pipe that has come down, lying along z with its torn end to the front; and one of the greatest, burst along its side.
  pipe_fallen: () => looked(k => { const L = new Loom(k), R = rng(4); pipe(L, R, { x: 0, z: 0, r: .3, h: 5.9, mouth: 1.3, broken: k === 2 ? 0 : 1.1, waist: .45, layer: 'bone', own: .85, face: .09 }); if (k === 2) pipe(L, R, { x: 0, z: 0, r: .3, h: 5.9, mouth: 1.3, face: .59, gape: 0 }); return shaded(turned(L.shape(new Shape(), (x, y, z) => [x + Math.sin(y * .9) * .035, y, z]), { rot: [PI / 2, 0, 0], at: [0, .3, -2.98] }), { reach: 2 }); }, { far: [1.4, 3.4, 6, 20] }),
  pipe_fallen_great: () => looked(k => {
    const L = new Loom(k), R = rng(9), o = { x: 0, z: 0, r: 1.02, h: 12.3, mouth: 3.6, waist: .55, broken: k === 2 ? 0 : 1, n: 13, inside: 7, face: .39, own: .95, collar: .55, gape: 1.3, lean: [.012, 0] };
    pipe(L, R, o); if (k === 2) pipe(L, R, { ...o, face: .89, gape: 0 });
    const s = turned(L.shape(new Shape(), (x, y, z) => [x + Math.sin(y * .5) * .1, y, z]), { rot: [PI / 2, 0, 0], at: [0, .92, -6.6] }), M = new Loom(k), Q = rng(6); if (k < 2) for (let i = 0; i < 9 / (k + 1); i++) { const r = .15 + Q() * .24, a = Q() < .5 ? -1 : 1; shard(M, Q, a * (1.05 + Q() * .35), r * .5, -5 + Q() * 11, r, r * 2.6, [PI / 2, Q() * 6, 0]); }
    return shaded(M.shape(s));
  }, { far: [1.8, 4, 8, 20, 60] }),
  // A shrine between two pipes: a hollow the water made, a step of basalt, and the candles of those who came to listen.
  pipe_niche: () => looked(k => {
    const L = new Loom(k), R = rng(15), seg = [8, 5, 3][k], back = (y, r, deep) => { const f = Array.from({ length: seg + 1 }, (_, q) => q / seg), p = f.map(t => { const a = lerp(-PI / 2, PI / 2, t); return [Math.sin(a) * r, y + noise(a * 2, y * 2, 1, 5) * .05, .12 - Math.cos(a) * deep]; }); return { p, f, c: p.map((q, i) => mix([.075, .08, .075], [.36, .345, .29], clamp(noise(q[0] * 4, y * .8, 3, 9) * .6 + .45) * lerp(.6, 1, Math.sin(f[i] * PI)))) }; };
    const rows = [[.5, .82, .72], [1.5, .8, .74], [2.5, .7, .66], [3.05, .46, .5], [3.3, .06, .3]].filter((q, i) => k < 2 || i % 2 === 0).map(q => back(...q));
    for (let i = 1; i < rows.length; i++) for (let q = 0; q < seg; q++) { const A = rows[i - 1], B = rows[i]; L.quad('flow', [A.p[q], A.p[q + 1], B.p[q + 1], B.p[q]], [A.c[q], A.c[q + 1], B.c[q + 1], B.c[q]]); }
    // what frames it: columns broken off over it, and two pipes
    for (const [x, z, r, st, h, more] of [[-1.12, -.05, .4, 1.5, 6, { broken: 1.3, own: .9 }], [1.1, 0, .36, 1.1, 4.4, { layer: 'iron', gilt: GILT, broken: 0, own: 1.1 }], [-1.5, .22, .22, .7, 3.2, { layer: 'iron', gilt: GILT, broken: 0 }]]) grown(L, rng(x * 90 | 0), { x, z, r, stone: st, h, ...more });
    for (const [x, z, r, y0, h] of [[-.55, .02, .32, 3.02, 5.1], [.1, .12, .36, 3.24, 5.6], [.68, .02, .32, 2.95, 4.8], [-.24, -1, .42, 0, 5.2], [.55, -1, .4, 0, 4.5], [-.95, -.8, .36, 0, 3.6]]) column(L, R, { x, z, r, y0, y1: h, hang: y0 > 0 });
    for (const [x, z, r, h] of [[-.62, .42, .27, .5], [0, .1, .46, .78], [-.08, .6, .28, .34], [.52, .44, .27, .6], [.66, -.02, .3, .95], [-.66, -.06, .3, .9], [1.36, .5, .24, .42]]) column(L, R, { x, z, r, y1: h, end: 'flat', corners: plan(R, k ? 5 : 6), joint: [2, 3] });
    const s = L.shape(), C = [[-.6, .5, .42, .16], [-.72, .5, .34, .1], [0, .78, .2, .24], [.17, .78, .12, .13], [-.19, .78, .1, .17], [.06, .78, -.08, .3], [-.1, .34, .62, .12], [.5, .6, .44, .2], [.62, .6, .36, .1], [.66, .95, .02, .18], [-.68, .9, -.02, .22], [-.56, .9, .06, .1]];
    for (const [i, [x, y, z, h]] of C.entries()) if (k < 2 || i % 2 === 0) { candle(s, k, x, y, z, h); }
    if (k < 1) for (const q of [[-.64, .5, .66, .36, .24], [.02, .78, .53, .5, .3], [.56, .6, .66, .36, .28], [-.1, .34, .85, .32, .16]]) skirt(s, ...q);
    return firelit(shaded(s, { reach: 3, dark: .4 }), C.filter((_, i) => i % 3 === 0).map(([x, y, z, h]) => [x, y + h + .1, z]), 2.6, .2);
  }, { far: [1.6, 3, 6, 20], round: 20 }),
  // Trumpets laid flat out of the wall, over the heads of those below: an organ's way of shouting. Its back goes in the rock.
  pipe_trumpets: () => looked(k => {
    const s = new Shape(), n = 7;
    for (let i = 0; i < n; i++) { const L = new Loom(k), t = i / (n - 1) - .5, R = rng(50 + i), r = .13, l = 3.5 - Math.abs(t) * 1.5 + (i % 2) * .22, broken = i === 5 ? 2.2 : 0, h = broken ? l * .66 : l;
      if (k === 2) { pipe(L, R, { x: 0, z: 0, r, h, gape: 0, flare: broken ? 1 : 2.4, layer: i % 3 ? 'iron' : 'bone', face: 0 }); pipe(L, R, { x: 0, z: 0, r, h, gape: 0, flare: broken ? 1 : 2.4, layer: i % 3 ? 'iron' : 'bone', face: .5 }); }
      else { const lay = i % 3 ? 'iron' : 'bone', f = Array.from({ length: [8, 5][k] }, (_, q) => q / [8, 5][k]), rings = (broken ? [[0, .5], [.12, .9], [1, 1.1]] : [[0, .45], [.1, .85], [.62, 1.15], [.86, 1.9], [.97, 3], [1, 3.4]]).filter((q, j) => !k || j !== 1 && j !== 3).map(([v, q]) => { const p = f.map(a => [Math.sin(a * TAU) * r * q, v * h + (broken && v === 1 ? (R() - .5) * .3 : 0), Math.cos(a * TAU) * r * q]); return { p, f, c: p.map(w => mix(STAIN[lay], times(PALE[lay], 1.1), clamp(v * 1.2 + noise(w[0] * 9, w[1] * 2, i) * .5))) }; });
        rings.slice(1).forEach((q, j) => L.lace(lay, rings[j], q, { wide: 1.6 })); const e = rings[rings.length - 1], inn = { ...e, p: e.p.map(p => [p[0] * .02, h - .8, p[2] * .02]), c: e.c.map(() => HOLE) }; L.lace(lay, { ...e, p: e.p.map(p => [p[0] * .93, p[1] - .01, p[2] * .93]) }, inn, { wide: 1.6 }); }
      s.join(L.shape(), { rot: [PI / 2 - .1 - (i % 2) * .12, t * 1.25, 0], at: [t * 2.7, .72 + (i % 2) * .3 - Math.abs(t) * .4, -1.7] });
    }
    const L = new Loom(k), R = rng(5); if (k < 2) for (let i = 0; i < 6 - k * 2; i++) { const t = i / (5 - k * 2) - .5; shard(L, R, t * 3.1, .62 + (R() - .5) * .3 - Math.abs(t) * .3, -1.6, .36 + R() * .1 + k * .1, 1 + R() * .6, [(R() - .5) * .3, R() * 3, (R() - .5) * .2]); }
    return shaded(L.shape(s), { reach: 2, ground: false });
  }, { far: [3, 7, 14, 40], high: [-8.5, -5] }),
  // The Cave: a pipe one walks into, under its lip. It is open at the top, and the light of the vault falls down it.
  pipe_cave: () => looked(k => {
    const L = new Loom(k), R = rng(27), n = [16, 10, 6][k], m = .083, face = turns(n, 0, false).map(t => Math.abs(t) === MOUTH ? Math.sign(t) * m : t), H = 27, ro = 3.75, ri = 3.3;
    const ring = (y, r, inside, rag = 0, press = 0) => { const p = face.map((t, i) => { const q = r * (1 + noise(t * 9, y * .3, 4, 8) * .035), a = [Math.sin(t * TAU) * q, y + rag * (Math.sin(t * TAU + 2) + (R() - .5) * 1.2), Math.cos(t * TAU) * q]; if (press && i < 2) a[2] -= press; return a; }); return { p, f: face, c: p.map(([x, w, z]) => { const s = noise(x * 1.3, w * .1, z * 1.3, 19), e = fbm(x * .5, w * .2, z * .5, 7, 2); return inside ? mix([.11, .105, .088], [.36, .34, .28], clamp(.4 + s * .8 + e * .5)) : mix(times(STAIN.bone, .9), mix(PIPE.bone, PALE.bone, clamp(w / H + e)), smooth(-1, 7, w + s * 5)); }) }; };
    const o = { wide: 22.4 }, i2 = { wide: 20 }, lip = 3.3, outer = [ring(0, ro), ring(lip, ro, 0, 0, .5), ring(10, ro), ...(k ? [] : [ring(18, ro * 1.02)]), ring(H, ro * 1.03, 0, k === 2 ? 0 : 1.7)];
    outer.slice(1).forEach((q, i) => L.lace('bone', outer[i], q, { ...o, skip: i ? [] : [0] }));
    if (k < 2) {
      const inner = [ring(0, ri, 1), ring(lip, ri, 1, 0, .2), ring(11, ri * .98, 1), ring(H - 1.6, ri, 1)], back = (A, B, skip = []) => { for (let s = 0; s < n; s++) { if (skip.includes(s)) continue; const t = (s + 1) % n; L.quad('bone', [A.p[t], A.p[s], B.p[s], B.p[t]], [A.c[t], A.c[s], B.c[s], B.c[t]]); } };
      inner.slice(1).forEach((q, i) => back(inner[i], q, i ? [] : [0]));
      const [a, b] = outer[0].p, [c, d] = outer[1].p, [e, f] = inner[0].p, [g, h] = inner[1].p, pale = [.4, .38, .32]; L.quad('bone', [a, e, g, c], pale); L.quad('bone', [f, b, d, h], pale); L.quad('bone', [d, c, g, h], times(pale, .6));   // the lip's thickness
      // the leaf over the mouth, as every pipe has it: pressed flat, drawn up to a point, its gilding worn to the edges
      const leaf = Array.from({ length: k ? 4 : 8 }, (_, i, l = k ? 3 : 7) => { const t = i / l, w = c[0] * Math.cos(t * PI / 2) ** .8, y = lerp(lip, 11.6, t), q = Math.sqrt(Math.max(.1, ro * ro - w * w)), z = lerp(c[2] + .12, ro * 1.06, t ** 1.2); return [[w, y, Math.max(z, q * lerp(.86, 1, t) + .12)], [0, y, z + .04 * (1 - t)], [-w, y, Math.max(z, q * lerp(.86, 1, t) + .12)], t]; });
      const worn = (p, edge) => { const n = noise(p[0] * 2.2, p[1] * .7, 3, 33); return mix(times(PIPE.bone, .62 + n * .4), times(GILT, .8), clamp(edge * .75 + n * .8 - .25)); };
      leaf.slice(1).forEach((B, i) => { const A = leaf[i]; for (const j of [0, 1]) { const q = [A[j], A[j + 1], B[j + 1], B[j]]; L.quad('bone', q, q.map((p, v) => worn(p, (v === 1 || v === 2 ? j + 1 : j) === 1 ? 0 : 1))); } });
      comb(L, 4, { d: [.95, 1.5][k], half: [3.2, 3.2], tilt: .03, own: [.7, 1.6], dusty: .5, fn(x, z, Q) { const q = Math.hypot(x, z); if (q > 3.25) return null; const step = q > 2.35 && z < 1.6; return [0, step ? .3 + Q() * .55 : .03 + Q() * .07]; } });
      const s = [[-2.2, -1.4], [-1.3, -2.3], [.1, -2.65], [1.5, -2.2], [2.4, -1.1], [-2.6, .1], [2.6, .3]]; L.flames = s.flatMap(([x, z], i) => [[x, z, .16 + R() * .2], [x * .93 + .16, z * .93 + .1, .1 + R() * .12], ...(i % 2 ? [[x * 1.05 - .17, z * 1.02, .1 + R() * .3]] : [])]);
    } else { const c = [HOLE, HOLE, HOLE, HOLE]; L.quad('bone', [outer[0].p[0], outer[0].p[1], outer[1].p[1], outer[1].p[0]].map(p => [p[0], p[1], p[2] - .5]), c.map(() => [.22, .14, .06]), .25); }
    // lesser pipes and columns have grown round its back
    for (const [t, d, r, st, h, more] of [[.17, 4.1, .56, 5, 15, I], [.245, 4.2, .74, 7, 19.5, {}], [.33, 4.15, .5, 3.6, 11, B], [.41, 4.25, .66, 8, 17, D], [.5, 4.2, .78, 10, 21, B], [.59, 4.2, .56, 6, 12.6, I], [.665, 4.25, .72, 7.4, 17.4, {}], [.75, 4.1, .5, 4.2, 13.4, G], [.83, 4.2, .62, 5.4, 9.8, B]]) grown(L, rng(t * 999 | 0), { x: Math.sin(t * TAU) * d, z: Math.cos(t * TAU) * d, r, stone: st, h, face: t, layer: 'bone', broken: t > .6 ? 1 : 0, ...more });
    for (const [x, z, r, h] of [[-2.35, 3.4, .42, 1.5], [-3, 2.9, .46, 2.9], [2.45, 3.4, .4, .9], [3.05, 2.8, .48, 2.3], [-2.2, 4.1, .3, .5]]) column(L, R, { x, z, r, y1: h, joint: [.8, 1.6] });
    const s = L.shape(new Shape(), sway(.8, 11)); for (const [x, z, h] of k < 2 ? L.flames : []) candle(s, k, x, Math.hypot(x, z) > 2.3 && z < 1.6 ? .55 : .06, z, h + .1, .04);
    return firelit(shaded(s, { reach: 7, dark: .34 }), (L.flames || []).filter((_, i) => i % 3 === 0).map(([x, z, h]) => [x * .96, .75 + h, z * .96]), 3.4, .14);
  }, { far: [.2, 1.6, 5, 7, 12, 30, 80, 170], round: 20, high: [1.6] }),
  // The console: three rows of keys that are teeth, feet of ribs, a rank of its own above. Its player sits at +z.
  organ_console: () => looked(k => {
    const L = new Loom(k), s = new Shape(), R = rng(88), ivory = own => (x, y, z) => tone('bone', times(mix([.52, .48, .38], [.24, .17, .09], clamp(noise(x * 31, y * 9, 3, 7) * .7 + .3)), own));
    comb(L, 21, { d: [.42, .56, .9][k], half: [1.72, .62], tilt: .12, own: [.8, 1.25], dusty: .5, fn(x, z, Q) { const a = Math.abs(x), top = a > 1.12 ? 1.35 + (a - 1.1) * .9 + Q() * .3 : z > (k === 2 ? -.2 : .1) ? .74 : 1.5 + Q() * .22; return [0, top]; } });
    for (const p of [...L.of('rock').p.keys()].filter(i => i % 3 === 2)) L.of('rock').p[p] -= .42;
    // its own pipes: a V of eleven
    const rank = [[.17, 4.3], [.09, 2.5], [.095, 2.75], [.1, 3.05], [.115, 3.4], [.19, 4.75], [.115, 3.5], [.1, 3.1], [.095, 2.8], [.09, 2.55], [.165, 4.1]]; let x = -1.33;
    rank.forEach(([r, h], i) => { x += r; if (k < 2 || r > .11) pipe(L, rng(i + 40), { x, z: -.62 - r * .4, r: k === 2 ? r * 1.6 : r, y0: 1.5, h, mouth: 1.78 + (h - 2.4) * .16, layer: r > .15 ? 'bone' : 'iron', gilt: GILT, waist: .6, n: r > .15 ? 8 : 5, broken: i === 7 ? 1.6 : 0, lean: [i === 7 ? .05 : 0, 0], collar: r > .15 ? .5 : 0 }); x += r; });
    for (const [px, r, h] of [[-1.62, .15, 3.3], [1.62, .15, 2.9]]) grown(L, rng(px * 10 | 0), { x: px, z: -.5, r, stone: 2, h, layer: 'rock', broken: .9, mouth: 2.35 });
    L.shape(s);
    // the keys: worn incisors side by side, blackened canines between them; some are gone, one is held down
    for (let m = 0; m < 3; m++) {
      const y = .8 + m * .13, z = .36 - m * .2, n = 27, w = 1.5 / n; s.add(box(1.56, .1, .24, .01), 'bone', { at: [0, y - .11, z - .02], tint: tone('bone', [.1, .08, .055]) });
      if (k) { if (k === 1) for (let i = 0; i < 9; i++) s.add(box(.15, .035, .19), 'bone', { at: [-.68 + i * .17, y, z + .02], tint: ivory(.8 + R() * .25) }); else s.add(box(1.5, .04, .2), 'bone', { at: [0, y, z + .02], tint: ivory(.75) }); continue; }
      for (let i = 0; i < n; i++) {
        const q = R(), kx = -.75 + (i + .5) * w, down = m === 1 && i === 8 || m === 0 && (i === 15 || i === 19) ? .018 : 0; if (q < .045) continue; const l = .17 + R() * .02, h = .034 - down + (R() - .5) * .008, a = w * .46, g = { p: [], n: [], uv: [], i: [] };
        const pt = [[-a, h, -l / 2], [a, h, -l / 2], [-a, h + .004, l * .3], [a, h + .004, l * .3], [-a * .75, -.01, l * .5], [a * .75, -.01, l * .5]]; pt.forEach(p => { g.p.push(...p); g.n.push(0, 1, 0); g.uv.push(p[0], p[2]); }); g.i.push(0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5);
        s.add(normals(g, 70), 'bone', { at: [kx, y, z + .02], rot: [0, (R() - .5) * .07, 0], tint: ivory(.82 + R() * .3) });
        if (![2, 6].includes(i % 7) && R() > .06) s.add(lathe([[.0135, 0], [0, .036]], 4, { hard: 20 }), 'bone', { at: [kx + w / 2, y + .026, z - .025], scale: [1, 1, 4], tint: tone('bone', [.05, .043, .036]) });
      }
    }
    // knuckle bones to pull at either hand
    if (k < 2) for (const e of [-1, 1]) for (let i = 0; i < 6; i++) { if (R() < .12) continue; s.add(put(lathe(k ? [[.02, .05], [.03, .08], [0, .1]] : [[.012, 0], [.012, .05], [.031, .075], [0, .1]], k ? 3 : 5, { hard: 60 }), { rot: [PI / 2 - .1, 0, 0] }), 'bone', { at: [e * (.93 + (i % 2) * .1), .92 + (i >> 1) * .13, .24 - (i >> 1) * .05], tint: ivory(.9) }); }
    // the desk over the keys: a shoulder blade, and two leaves nobody can read any more
    s.add(put(box(.98, .025, .42, .008), { rot: [1.15, 0, 0] }), 'bone', { at: [0, 1.44, -.12], tint: bony(.62) });
    if (k < 2) for (const e of [-1, 1]) s.add(sheet((u, v) => { const q = (u - .5) * .34 + e * .19; return [q, 1.27 + v * .36 + Math.sin(u * 3) * .012 + (e > 0 ? .1 * v * u : 0) - noise(u * 5, v * 5, e, 3) * .012, -.02 - v * .15 + Math.sin(u * PI) * .03]; }, k ? 2 : 4, k ? 1 : 3, { width: .34, height: .36 }), 'cloth', { tint: (a, b) => tone('cloth', times([.36, .32, .22], .75 + noise(a * 14, b * 3 + 5, 1, 12) * .5)) });
    // the pedals: ribs laid side by side
    if (k < 2) for (let i = 0; i < 13; i += k + 1) { const px = -.72 + i * .12; longbone(s, [px, .05, .3], [px + (R() - .5) * .04, .11 + (i % 3 === 1 ? .05 : 0), .98 + R() * .05], .022 + k * .008, 3, .8, 1.4); }
    // candles on their own drip
    const C = [[-.68, 1.64, -.32, .2], [-.6, 1.64, -.26, .12], [.66, 1.62, -.3, .16], [.74, 1.62, -.24, .24], [.6, 1.62, -.34, .08], [-1.38, 1.62, -.1, .18], [-1.28, 1.58, -.02, .1], [1.36, 1.66, -.12, .14], [1.3, 1.6, 0, .22]];
    C.forEach(([cx, cy, cz, h], i) => { if (k < 2 || i % 2 === 0) candle(s, k, cx, cy, cz, h, .026); }); if (!k) for (const q of [[-.64, 1.64, -.14, .34, .24], [.68, 1.62, -.12, .4, .3], [-1.33, 1.56, .1, .42, .34], [1.33, 1.6, .1, .36, .26]]) skirt(s, ...q);
    return firelit(shaded(s, { reach: 1.6, dark: .34 }), C.filter((_, i) => i % 2 === 0).map(([a, b, c, h]) => [a, b + h + .06, c + .05]), 1.9, .16);
  }, { far: [.9, 1.6, 3, 7, 20], round: 18, high: [1.15, 1.7] }),
  // The organist, still at it. He looks to +z, sits on a stump, and has no head of his own: the land gives him one of the
  // skulls (at .43 forward, 1.17 up).
  organist: () => looked(k => {
    const s = new Shape(), R = rng(64), L = new Loom(k), n = [5, 4, 3][k], old = bony(.95), T = (pts, r, m = n) => s.add(tube(pts.map(([a, b, c, q = 1]) => [a, b, c, r * q]), m), 'bone', { tint: old });
    column(L, R, { x: 0, z: -.02, r: .3, y1: .47, end: 'flat', joint: [1, 2] }); L.shape(s);
    const spine = t => { const a = [[0, .5, -.06], [0, .72, -.13], [0, .95, -.08], [0, 1.1, .08], [0, 1.17, .3]], q = t * 4, i = Math.min(3, Math.floor(q)), f = q - i; return [0, lerp(a[i][1], a[i + 1][1], f), lerp(a[i][2], a[i + 1][2], f)]; };
    if (k < 2) { const pts = []; for (let i = 0; i <= [22, 8][k]; i++) pts.push([...spine(i / [22, 8][k]), i & 1 ? 1 : k ? 1 : .6]); T(pts, .036, k ? 4 : 5); }
    // the basket of ribs, tipped forward with the back
    if (k < 2) for (let i = 0; i < 8; i += k + 1) for (const e of [-1, 1]) { if (!k && i === 6 && e > 0) continue; const t = .4 + i * .052, a = spine(t), w = .1 + Math.sin((i + 1.4) / 9 * PI) * .065, down = .05 + (7 - i) * .008; T([[0, a[1], a[2], .8], [e * w * .8, a[1] - down * .2, a[2] - .03], [e * w * 1.12, a[1] - down * 1.4, a[2] + .09], [e * w * .55, a[1] - down * 2.4, a[2] + .2, .8]], .0125 + k * .006, 3); }
    s.add(put(lathe([[.05, 0], [.15, .05], [.165, .12], [.09, .14]], [9, 6, 4][k], { squash: .66, hard: 70 }), { at: [0, .47, -.02], scale: .88 }), 'bone', { tint: bony(.7) });
    for (const e of [-1, 1]) {
      const sh = [e * .19, 1.08, .06], el = [e * .3, .8, .26], wr = e < 0 ? [-.24, .87, .56] : [.2, .97, .58];
      longbone(s, sh, el, .02, n, .95); if (k < 2) { longbone(s, [el[0] - .012, el[1], el[2]], [wr[0] - .014, wr[1], wr[2]], .012, 4, .95); longbone(s, [el[0] + .012, el[1], el[2]], [wr[0] + .014, wr[1], wr[2]], .011, 4, .9); } else longbone(s, el, wr, .02, 3, .9);
      if (k < 2) T([[e * .02, 1.12, .12], [e * .12, 1.13, .1], sh], .012, 3);
      // a hand spread over a chord
      if (k < 2) for (let f = 0; f < 5; f += k + 1) { const q = (f - 2) * .032 * e, l = f === 0 ? .1 : .16 - Math.abs(f - 2) * .012; T([[wr[0], wr[1], wr[2], 1.2], [wr[0] + q * .9, wr[1] + .025, wr[2] + l * .5], [wr[0] + q * 1.35, wr[1] + .01, wr[2] + l * .85, .8], [wr[0] + q * 1.45, wr[1] - .035, wr[2] + l, .6]], .0095, 3); }
      const kn = [e * .17, .53, .4], an = [e * .15, .1, e < 0 ? .52 : .34]; longbone(s, [e * .09, .52, -.02], kn, .025, n, .9); longbone(s, kn, an, .02, n, .95, 1.5); if (k < 2) { longbone(s, [kn[0] + e * .02, kn[1] - .04, kn[2] - .02], [an[0] + e * .015, an[1], an[2] - .02], .009, 3, .8); for (let f = 0; f < 3; f++) T([[an[0], an[1] - .03, an[2] - .03, 1.4], [an[0] + (f - 1) * .025, .05, an[2] + .1], [an[0] + (f - 1) * .034, .02, an[2] + .2, .7]], .013, 3); }
    }
    // what is left of his coat: over the shoulders, down the back and over the seat, its tails in rags on the floor
    const black = (x, y, z) => tone('cloth', times(mix([.028, .03, .03], [.12, .11, .09], clamp(noise(x * 9, y * 2, z * 9, 6) * .7 + (y < .25 ? .35 : .1))), 1)), nu = [9, 5, 2][k], nv = [7, 4, 2][k];
    s.add(sheet((u, v) => { const t = 1 - v, a = (u - .5) * 2, split = Math.abs(a) < .14 && v > .62 ? (v - .62) * .28 * Math.sign(a || 1) : 0; let y, z, w; if (t > .42) { const q = spine(lerp(.12, .86, (t - .42) / .58)); y = q[1] + .05; z = q[2] - .095; w = lerp(.2, .235, (t - .42) / .58); } else { y = lerp(.0, .58, t / .42) + Math.max(0, noise(a * 7, 2, 1, 14)) * .16 * (1 - t / .42); z = -.13 - (1 - t / .42) ** .7 * .24; w = lerp(.36, .2, t / .42); }
      const wrap = Math.abs(a) ** 2.6, fold = Math.sin(a * 9 + v * 2) * .018 * (.4 + v); return [a * w + split, y - wrap * (t > .42 ? .05 : 0), z + wrap * (t > .42 ? .2 : .26) + fold]; }, nu, nv, { width: .8, height: 1.3 }), 'cloth', { tint: black, sway: (x, y) => clamp(.4 - y) * .14 });
    if (k < 2) for (const e of [-1, 1]) s.add(tube([[e * .15, 1.13, .02, .085], [e * .23, 1.0, .12, .082], [e * .3, .83, .23, .088], [e * .29, .8, .34, .1]], k ? 4 : 7, { cap: false }), 'cloth', { tint: black });
    return shaded(s, { reach: 1, dark: .36 });
  }, { far: [1.1, 2, 5, 15], round: 18, high: [1.2, 1.7] }),
};
await build(parts);
