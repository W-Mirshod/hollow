// The Hollow: the dead farms of the plain. Houses one can walk into, a barn one can drive into, and everything that
// stands about a yard: fences, field walls, a well, a cart, a scarecrow, a boardwalk and a boat for the mire.
//
//   node scripts/plain/build/village.mjs [name ...]      names may end in *
//
// How a house is made. A wall is a flat grid of cells ("skin") cut by its windows and by a ragged field (shell holes,
// a broken top), then given thickness, plaster that has come off in places, and paint for soot and damp. Roofs are the
// same skins laid course over course on real rafters. Every maker takes q, the level of detail: 0 near, 1 middle, 2 far.
// The same seeds and the same fields are used at every level, so a hole stays where it was when the level changes.
// What is solid of them stands in public/plain/parts.js: keep the two in step (openings are listed in both).
import { Shape, lathe, cylinder, tube, sheet, carve, normals, put, thin, S, face, rng, noise, fbm, clamp, lerp, smooth, build } from '../kit.mjs';

/* ---------------------------------------------------------------- small tools */
const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs, max = Math.max, min = Math.min;
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub3 = (a, b) => add3(a, b, -1);
const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const empty = () => ({ p: [], n: [], uv: [], i: [] });
// A sheet with true normals, and a mesh turned right side out: at(centre of a face) -> which way it ought to look.
const drape = (fn, nu, nv, o = {}) => normals(sheet(fn, nu, nv, o), o.double === false ? 80 : 88);
function facing(m, look) {
  let s = 0; for (let t = 0; t < m.i.length; t += 3) { const P = k => m.p.slice(m.i[t + k] * 3, m.i[t + k] * 3 + 3), a = P(0), f = cross3(sub3(P(1), a), sub3(P(2), a)), d = look(...a); s += f[0] * d[0] + f[1] * d[1] + f[2] * d[2]; }
  return s >= 0 ? m : { ...m, i: m.i.map((_, k) => m.i[k - k % 3 + [0, 2, 1][k % 3]]), n: m.n.map(v => -v) };
}
const lods = make => [0, 1, 2].map(make);

/* ---------- paint: small brushes that change a colour, put together by hue() ---------- */
// A finished tint may be used as a brush in another.
const hue = (...b) => { const t = (x, y, z, nx, ny, nz) => { const c = [1, 1, 1]; for (let f of b) { if (f.done) f = f(x, y, z, nx, ny, nz); typeof f === 'function' ? f(c, x, y, z, nx, ny, nz) : (c[0] *= f[0], c[1] *= f[1], c[2] *= f[2]); } return c; }; t.done = true; return t; };
const tone = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const into = (c, to, k) => { for (let j = 0; j < 3; j++) c[j] += (to[j] - c[j]) * k; };
const grain = (amp = .18, size = .8, seed = 3) => (c, x, y, z) => { const k = 1 + fbm(x / size, y / size, z / size, seed, 3) * amp * 1.6; c[0] *= k; c[1] *= k; c[2] *= k; };
// Damp and mud drawn up from the ground.
const foot = (h = .7, k = .7, col = [.34, .33, .24]) => (c, x, y, z) => into(c, col, k * (1 - smooth(0, h * (1 + .7 * noise(x * 1.3, 0, z * 1.3, 8)), y)));
// Moss and lichen where rain lies.
const moss = (k = .6, col = [.42, .5, .26], from = .35) => (c, x, y, z, nx, ny) => into(c, col, k * smooth(from, .95, ny) * smooth(-.25, .45, fbm(x * 1.1, y * 1.1, z * 1.1, 21, 3)));
// Rain streaks down upright faces.
const streak = (k = .35, col = [.45, .45, .4]) => (c, x, y, z, nx, ny) => into(c, col, k * (1 - abs(ny)) * smooth(.05, .6, noise(x * 3.1, y * .28, z * 3.1, 31)));
const bleach = (k = .5, y0 = .5, y1 = 3, col = [1.35, 1.3, 1.2]) => (c, x, y) => into(c, c.map((v, j) => v * col[j]), k * smooth(y0, y1, y));
const topLight = (k = .3) => (c, x, y, z, nx, ny) => { const m = 1 + k * max(0, ny); c[0] *= m; c[1] *= m; c[2] *= m; };

/* ---------- timber ---------- */
// A squared timber from a to b, w wide (level) and h deep (upright), sagging by `bow`, its ends splintered by `chew`.
// The grain runs along it; each side shows one board's width of the texture, so no joint runs down a beam.
const SEAMS = [0, .25, .489, .7, .917, 1.128, 1.328, 1.556, 1.772, 2];     // where the joints of the board texture run, metres
function beam(a, b, w, h, { seg = 1, bow = 0, side = 0, roll = 0, taper = 1, chew = 0, caps = 3, rnd = Math.random, bottom = true } = {}) {
  const m = empty(), d = unit(sub3(b, a)), L = Math.hypot(...sub3(b, a));
  let r = unit(cross3(d, abs(d[1]) > .97 ? [0, 0, 1] : [0, 1, 0])), up = cross3(r, d);
  if (roll) { const c = cos(roll), s = sin(roll), q = r; r = add3(q.map(v => v * c), up, s); up = add3(up.map(v => v * c), q, -s); }
  const C = [[-1, -1], [1, -1], [1, 1], [-1, 1]], seam = Math.floor(rnd() * 9), u0 = SEAMS[seam] + .015, room = SEAMS[seam + 1] - SEAMS[seam] - .03, v0 = rnd() * 2, ring = [];
  const chop = C.map(() => [rnd() * chew, rnd() * chew]);
  for (let k = 0; k <= seg; k++) {
    const t = k / seg, e = 4 * t * (1 - t), s = lerp(1, taper, t), c = add3(add3(add3(a, sub3(b, a), t), up, bow * e), r, side * e);
    ring.push(C.map(([p, q], j) => add3(add3(add3(c, r, p * w / 2 * s), up, q * h / 2 * s), d, k === 0 ? chop[j][0] : k === seg ? -chop[j][1] : 0)));
  }
  const quad = (q, n, uv) => { const o = m.p.length / 3, f = cross3(sub3(q[1], q[0]), sub3(q[2], q[0])); for (let j = 0; j < 4; j++) { m.p.push(...q[j]); m.n.push(...n); m.uv.push(...uv[j]); } f[0] * n[0] + f[1] * n[1] + f[2] * n[2] > 0 ? m.i.push(o, o + 1, o + 2, o, o + 2, o + 3) : m.i.push(o, o + 2, o + 1, o, o + 3, o + 2); };
  const N = [up.map(v => -v), r, up, r.map(v => -v)], wide = [w, h, w, h];
  for (let j = bottom ? 0 : 1; j < 4; j++) for (let k = 0; k < seg; k++) {
    const l = (j + 1) % 4, x0 = u0, span = wide[j] > .45 ? wide[j] : min(wide[j], room), y0 = v0 + L * k / seg, y1 = v0 + L * (k + 1) / seg;
    quad([ring[k][j], ring[k][l], ring[k + 1][l], ring[k + 1][j]], N[j], [[x0, y0], [x0 + span, y0], [x0 + span, y1], [x0, y1]]);
  }
  if (caps & 1) quad(ring[0], d.map(v => -v), [[u0, 0], [u0 + w, 0], [u0 + w, h], [u0, h]].map(v => [v[0], v[1] * .3]));
  if (caps & 2) quad(ring[seg], d, [[u0, 0], [u0 + w, 0], [u0 + w, h], [u0, h]].map(v => [v[0], v[1] * .3]));
  return m;
}
// A round pole through points [x, y, z, r], knotted and crooked.
const pole = (pts, seg = 6) => tube(pts, seg, { tile: .6 });
// A block with knocked corners. skip: sides left out where nobody looks ('b' its foot, 'k' its back).
function chunk(w, h, d, jit = .12, rnd = Math.random, skip = '') {
  const m = empty(), P = [];
  for (const y of [0, 1]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push([(x / 2 + (rnd() - .5) * jit) * w, (y + (rnd() - .5) * jit * (y ? 1 : .3)) * h, (z / 2 + (rnd() - .5) * jit) * d]);
  const F = { k: [1, 0, 4, 5], r: [2, 1, 5, 6], f: [3, 2, 6, 7], l: [0, 3, 7, 4], t: [7, 6, 5, 4], b: [0, 1, 2, 3] };
  for (const [k, q] of Object.entries(F)) if (!skip.includes(k)) face(m, q.map(v => P[v]));
  const du = rnd() * 3, dv = rnd() * 3; for (let k = 0; k < m.uv.length; k += 2) { m.uv[k] += du; m.uv[k + 1] += dv; }
  return m;
}
// Blades of straw or torn thread: one thin leaf each, seen from both sides.
function tuft(at, dir, n, len, spread, wide, rnd, droop = .3) {
  const m = empty();
  for (let k = 0; k < n; k++) {
    const d = unit(add3(dir, [rnd() - .5, rnd() - .5, rnd() - .5], spread * 2)), l = len * (.5 + rnd() * .7), a = add3(at, [rnd() - .5, rnd() - .5, rnd() - .5], wide * 4), s = unit(cross3(d, [rnd() - .5, rnd(), rnd() - .5])), b = add3(add3(a, d, l), [0, -1, 0], l * droop * rnd()); a[1] = max(.004, a[1]); b[1] = max(.004, b[1]);
    for (const g of [1, -1]) { const o = m.p.length / 3, nn = unit(cross3(d, s)).map(v => v * g); for (const [p, uv] of [[add3(a, s, wide * g), [0, 0]], [add3(a, s, -wide * g), [wide * 2, 0]], [b, [wide, l]]]) { m.p.push(...p); m.n.push(...nn); m.uv.push(...uv); } m.i.push(o, o + 2, o + 1); const f = cross3(sub3(b, add3(a, s, wide * g)), sub3(add3(a, s, -wide * g), add3(a, s, wide * g))); if (f[0] * nn[0] + f[1] * nn[1] + f[2] * nn[2] < 0) { const e = m.i.length; [m.i[e - 1], m.i[e - 2]] = [m.i[e - 2], m.i[e - 1]]; } }
  }
  return m;
}

/* ---------- skins ---------- */
// Lines from a to b about `step` apart that always hold `keep` (the edges of doors and windows).
function lines(a, b, step, keep = []) {
  const hold = [a, ...[...new Set(keep.map(v => +v.toFixed(4)))].filter(v => v > a + .01 && v < b - .01).sort((p, q) => p - q), b], out = [a];
  for (let k = 1; k < hold.length; k++) { const n = max(1, Math.round((hold[k] - hold[k - 1]) / step)); for (let j = 1; j <= n; j++) out.push(lerp(hold[k - 1], hold[k], j / n)); }
  return out;
}
// Cells between the lines us and vs, without those `drop(u, v)` names (by their middle) and cut along field(u, v) = 0
// (what is below 0 stays). Returns points, faces, the open edges, and the points where the field cut.
function skin(us, vs, { drop = () => false, field = null, crook = .42 } = {}) {
  const pts = [], polys = [], id = new Map(), F = new Map(), cut = [], onCut = new Set();
  const val = (i, j) => { const k = i * 4096 + j; let v = F.get(k); if (v === undefined) F.set(k, v = field ? field(us[i], vs[j]) : -1); return v; };
  const at = (key, fn) => { let v = id.get(key); if (v === undefined) { id.set(key, v = pts.length); pts.push(fn()); } return v; };
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < vs.length - 1; j++) {
    if (drop((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) continue;
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], f = c.map(q => val(...q)), poly = [];
    for (let k = 0; k < 4; k++) {
      const a = c[k], n = (k + 1) % 4, b = c[n]; if (f[k] < 0) poly.push(at(a.join(), () => [us[a[0]], vs[a[1]]]));
      if (f[k] < 0 !== f[n] < 0) { const [p, q, fp, fq] = a[0] + a[1] < b[0] + b[1] ? [a, b, f[k], f[n]] : [b, a, f[n], f[k]], t = clamp(fp / (fp - fq), .04, .96); poly.push(at(p.join() + '>' + q.join(), () => { const v = [lerp(us[p[0]], us[q[0]], t), lerp(vs[p[1]], vs[q[1]], t)]; onCut.add(pts.length); cut.push(v); return v; })); }
    }
    if (poly.length < 3) continue;
    // A cut runs crooked, not straight across its cell: a point pushed aside in its middle, and the face fanned from there.
    if (crook && poly.length < 6) for (let k = 0; k < poly.length; k++) {
      const a = poly[k], b = poly[(k + 1) % poly.length]; if (!onCut.has(a) || !onCut.has(b)) continue;
      const p = pts[a], q2 = pts[b], l = Math.hypot(p[0] - q2[0], p[1] - q2[1]); if (l < .16) break;
      const m = [(p[0] + q2[0]) / 2, (p[1] + q2[1]) / 2], w = crook * noise(m[0] * 7.3, m[1] * 7.3, 5, 61) * 1.5, s = pts.length; pts.push([m[0] + (p[1] - q2[1]) * w, m[1] + (q2[0] - p[0]) * w]); onCut.add(s);
      poly.splice(k + 1, 0, s); poly.push(...poly.splice(0, k + 1)); break;
    }
    polys.push(poly);
  }
  const seen = new Set(), edges = []; for (const p of polys) p.forEach((a, k) => seen.add(a + '>' + p[(k + 1) % p.length]));
  for (const p of polys) p.forEach((a, k) => { const b = p[(k + 1) % p.length]; if (!seen.has(b + '>' + a)) edges.push([a, b]); });
  return { pts, polys, edges, cut };
}
const middle = (k, p) => { let u = 0, v = 0; for (const j of p) { u += k.pts[j][0]; v += k.pts[j][1]; } return [u / p.length, v / p.length]; };
// Whole cells of one kind standing on each other become one face (for the far level, where a wall must cost next to nothing).
function stackUp(k, kind) {
  const whole = new Map(), polys = [], P = k.pts;
  for (const p of k.polys) { const u0 = P[p[0]][0], u1 = P[p[1]]?.[0]; if (p.length !== 4 || P[p[3]][0] !== u0 || P[p[2]][0] !== u1 || P[p[0]][1] !== P[p[1]][1] || P[p[2]][1] !== P[p[3]][1]) { polys.push(p); continue; } const g = u0 + '|' + u1; if (!whole.has(g)) whole.set(g, []); whole.get(g).push(p); }
  for (const l of whole.values()) { l.sort((a, b) => P[a[0]][1] - P[b[0]][1]); let run = l[0].slice(); for (const p of l.slice(1)) if (kind(...middle(k, p)) === kind(...middle(k, run)) && abs(P[p[0]][1] - P[run[3]][1]) < 1e-6) { run[2] = p[2]; run[3] = p[3]; } else { polys.push(run); run = p.slice(); } polys.push(run); }
  return { ...k, polys };
}
// The faces of a skin at depth w: map(u, v, w) -> [x, y, z]; flip: seen from behind; only(u, v): which faces;
// col(u, v) -> [r, g, b, glow]: paint that knows where on the wall it is.
function sheetOf(k, map, w, { flip = false, only = null, col = null, hard = 50, uv: K = 1, turn = false } = {}) {
  const m = { ...empty(), c: col ? [] : undefined }, made = new Map(), W = typeof w === 'function' ? w : () => w;
  const put = v => { let j = made.get(v); if (j === undefined) { const [a, b] = k.pts[v]; made.set(v, j = m.p.length / 3); m.p.push(...map(a, b, W(a, b))); m.n.push(0, 1, 0); const uv = turn ? [b, a] : [flip ? -a : a, b]; m.uv.push(uv[0] * K, uv[1] * K); if (col) m.c.push(...col(a, b)); } return j; };
  for (const p of k.polys) { if (only && !only(...middle(k, p), p)) continue; const q = p.map(put); if (flip) q.reverse(); for (let j = 2; j < q.length; j++) m.i.push(q[0], q[j - 1], q[j]); }
  return m.i.length ? normals(m, hard) : m;
}
// What closes the open edges between depth w0 (behind) and w1 (in front).
function rimOf(k, map, w0, w1, { col = null, only = null, uv: K = 1 } = {}) {
  const m = { ...empty(), c: col ? [] : undefined }, A = typeof w0 === 'function' ? w0 : () => w0, B = typeof w1 === 'function' ? w1 : () => w1;
  for (const [a, b] of k.edges) {
    const p = k.pts[a], q = k.pts[b]; if (only && !only(p, q)) continue;
    const o = m.p.length / 3, c = [map(...p, A(...p)), map(...q, A(...q)), map(...q, B(...q)), map(...p, B(...p))], d = Math.hypot(...sub3(c[3], c[0]));
    const up = abs(p[1] - q[1]) > abs(p[0] - q[0]), uv = up ? [[0, p[1]], [0, q[1]], [d, q[1]], [d, p[1]]] : [[p[0], 0], [q[0], 0], [q[0], d], [p[0], d]]; c.forEach((v, j) => { m.p.push(...v); m.n.push(0, 1, 0); m.uv.push(uv[j][0] * K, uv[j][1] * K); if (col) m.c.push(...col(...(j === 1 || j === 2 ? q : p))); });
    m.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  return m.i.length ? normals(m, 30) : m;
}
// A frame of reference: u to the right, v up along V, w out along N, from the point O.
const plane = (O, V, N) => { V = unit(V); N = unit(N); const U = cross3(V, N); return (u, v, w) => [O[0] + U[0] * u + V[0] * v + N[0] * w, O[1] + U[1] * u + V[1] * v + N[1] * w, O[2] + U[2] * u + V[2] * v + N[2] * w]; };

// A wall `len` long and h high whose outside looks along yaw, its middle at (x, z). holes: [middle, width, sill, head].
// top(u): how high it still stands; hurt(u, v): metres outside a breach (below 0: gone). core: { layer, tint }.
// inside: false, or at the far level the height its inner face is drawn from. through: openings stay open at the far level.
// coat / lining: plaster outside and inside, { layer, tint, field(u, v), far(u, v) } (it holds where field < 0; far: the
// same for the far level, where patches as large as its cells would look like a chequered board).
function wall(s, { yaw = 0, x = 0, z = 0, len, h, t = .34, holes = [], top = null, hurt = null, step = .6, q = 0, core, coat, lining, col = null, inside = true, bulge = .03, seed = 1, rim = null, ribs = [], through = false, crook = [.42, .25, 0][q] }) {
  const c = cos(yaw), e = sin(yaw), g = step * [1, 1.9, 3.4][q], shut = q === 2; if (shut) bulge = 0;
  const map = (u, v, w) => { w += bulge * fbm(u * .55, v * .55, seed * 7.1, seed, 2) * smooth(0, .8, len / 2 - abs(u)) * 1.6; return [x + c * u + e * w, v, z - e * u + c * w]; };
  const hole = (u, v) => holes.some(o => abs(u - o[0]) < o[1] / 2 && v > o[2] && v < o[3]);
  const us = lines(-len / 2, len / 2, g, [...ribs, ...holes.flatMap(o => [o[0] - o[1] / 2, ...(q || !col ? [] : [o[0]]), o[0] + o[1] / 2])]), vs = lines(0, h, g, holes.flatMap(o => [o[2], o[3]]));
  const f = top || hurt ? (u, v) => max(top ? v - top(u) : -9, hurt ? -hurt(u, v) : -9) : null;
  const base = skin(us, vs, { drop: shut && !through ? undefined : hole, field: f, crook }), k = base, paint = side => col ? (u, v) => col(u, v, side) : null;
  const holds = o => p => !!o && (shut && o.far ? o.far(...p) : o.field(...p)) < 0, coated = holds(coat), lined = holds(lining);
  if (q === 0) {
    const all = (p, test) => p.every(v => test(k.pts[v]));
    s.add(sheetOf(k, map, t / 2, { col: paint(1), uv: core.uv, only: coat ? (u, v, p) => !all(p, a => coat.field(...a) < -.06) : null }), core.layer, { tint: core.tint });
    if (inside) s.add(sheetOf(k, map, -t / 2, { flip: true, col: paint(-1), uv: (core.inner || core).uv, only: lining ? (u, v, p) => !all(p, a => lining.field(...a) < -.06) : null }), (core.inner || core).layer, { tint: (core.inner || core).tint });
    s.add(rimOf(k, map, -t / 2, t / 2, { col: paint(0), uv: (rim || core).uv }), (rim || core).layer, { tint: (rim || core).tint });
    for (const [o, out] of [[coat, 1], [lining, -1]]) if (o) {
      const w = skin(us, vs, { drop: hole, field: (u, v) => max(f ? f(u, v) + .05 : -9, o.field(u, v)) }), a = out * t / 2, b = out * (t / 2 + .03);
      s.add(sheetOf(w, map, b, { flip: out < 0, col: paint(out) }), o.layer, { tint: o.tint }); s.add(rimOf(w, map, min(a, b), max(a, b), { col: paint(out), only: (p, r) => !(abs(p[0]) > len / 2 - .01 && abs(r[0]) > len / 2 - .01) && p[1] + r[1] > .01 }), o.layer, { tint: o.tint });
    }
  } else {
    const open = shut ? (u, v) => !hole(u, v) : () => true, dark = [.045, .045, .04];
    for (const [side, o, has] of [[1, coat, coated], [-1, lining, lined]]) {
      if (side < 0 && !inside) continue; const k = shut ? stackUp(base, (u, v) => hole(u, v) ? 2 : has([u, v]) ? 1 : 0) : base; if (shut && side < 0 && typeof inside === 'number') k.polys = k.polys.filter(p => max(...p.map(j => k.pts[j][1])) > inside); const inner = side < 0 ? core.inner || core : core, w = { flip: side < 0, col: paint(side), uv: inner.uv };
      s.add(sheetOf(k, map, side * t / 2, { ...w, only: (u, v) => open(u, v) && !has([u, v]) }), inner.layer, { tint: inner.tint });
      if (o) s.add(sheetOf(k, map, side * t / 2, { ...w, uv: 1, only: (u, v) => open(u, v) && has([u, v]) }), o.layer, { tint: o.tint });
      if (shut) s.add(sheetOf(k, map, side * t / 2, { ...w, col: null, only: hole }), inner.layer, { tint: dark });
    }
    s.add(rimOf(k, map, -t / 2, t / 2, { col: paint(0), uv: (rim || core).uv, only: shut ? (p, r) => p[1] + r[1] > .01 && !hole((p[0] + r[0]) / 2 + .02, (p[1] + r[1]) / 2) && !hole((p[0] + r[0]) / 2 - .02, (p[1] + r[1]) / 2) : null }), (rim || core).layer, { tint: (rim || core).tint });
  }
  return { map, cut: k.cut, k, on: (u, v) => abs(u) < len / 2 - .06 && v < h - .06 && !hole(u, v) && (!f || f(u, v) < -.08) };
}
// One slope of a roof: courses `rows` deep laid from the eave (O, the middle of its lower edge) up along V, each lifted
// at its foot over the one below, on a lining of boards. field(u, v): what is still there. Slates or shingles are in the texture.
function slope(s, { O, V, N, len, rise, rows = 5, step = .5, field, q = 0, t = .035, lift = .035, loose = 0, layer = 'slate', tint, seed = 1, lining = hue(C.timber, [1.25, 1.2, 1.1], grain(.4, .8)) }) {
  const map = plane(O, V, N);
  if (q) { const k = skin(lines(-len / 2, len / 2, step * [0, 2, 2.7][q]), lines(0, rise, step * [0, 1.8, 2.6][q]), { field }); s.add(sheetOf(k, map, .05), layer, { tint }); s.add(sheetOf(k, map, .03, { flip: true }), 'planks', { tint: lining }); return; }
  for (let r = 0; r < rows; r++) {
    const v0 = rise * r / rows, v1 = min(rise, rise * (r + 1) / rows + .1), up = (u, v) => .02 + lift * (1 - (v - v0) / (v1 - v0)) * (1 + .8 * noise(u * .9, r * 5, seed, seed)) + .02 * noise(u * 2, v * 2, 3, seed + r);
    const k = skin(lines(-len / 2, len / 2, step), [v0, (v0 + v1) / 2, v1], { field });
    const jag = map; s.add(sheetOf(k, jag, (u, v) => up(u, v) + t, { hard: 25 }), layer, { tint });
    // Slates half torn off along the ragged edges, so that no edge is a line.
    const rnd = rng(seed * 31 + r); for (const [u, v] of k.cut) if (rnd() < loose) { const a = (rnd() - .5) * 1.1, l = .24 + rnd() * .12, w = up(u, v) + t + .012, d = [sin(a) * l, cos(a) * l]; s.add(beam(map(u - d[0] / 2, v - d[1] / 2, w + .02 + rnd() * .03), map(u + d[0] / 2, v + d[1] / 2, w - .02), .22, .016, { rnd, bottom: false, caps: 1, roll: 0 }), layer, { tint: (...b) => tint(...b).map(c => c * (.7 + .5 * noise(u * 5, v * 5, 1, 3))) }); }
    s.add(rimOf(k, jag, up, (u, v) => up(u, v) + t), layer, { tint: (...a) => tint(...a).map(v => v * .8) });
  }
  const under = skin(lines(-len / 2, len / 2, step * 1.8), lines(0, rise, step * 1.6), { field }); s.add(sheetOf(under, map, 0, { flip: true }), 'planks', { tint: lining });
}
// Moves every point of a finished shape a little (a lean, a sagging ridge).
function lean(s, fn) { for (const g of s.groups.values()) for (let k = 0; k < g.p.length; k += 3) { const v = fn(g.p[k], g.p[k + 1], g.p[k + 2]); g.p[k] = v[0]; g.p[k + 1] = v[1]; g.p[k + 2] = v[2]; } return s; }

// The same shape with fewer triangles (its shade is baked already). share: of each surface's triangles; least: at least so many.
function light(s, share, error = .03, least = 12) { const o = new Shape(); for (const [k, g] of s.groups) o.groups.set(k, thin(g, max(least, Math.round(g.i.length / 3 * share)), error)); return o; }

/* ---------- the palette ---------- */
const C = {
  plaster: [1.5, 1.42, 1.22], inplaster: [1.25, 1.2, 1.02], stone: [.5, .52, .5], mason: [.42, .44, .43], slate: [.62, .68, .68], shingle: [.62, .56, .46],
  timber: [1.15, 1.08, .95], old: [1.5, 1.45, 1.32], char: [.16, .15, .15], brick: [.95, .72, .6], iron: [.6, .62, .6], hay: [.6, .55, .4], rope: [.75, .66, .48], coat: [.33, .35, .34], sack: [.85, .78, .62], mud: [.62, .58, .5]
};
const T = {
  timber: hue(C.timber, grain(.35, .7), streak(.3), foot(.5, .5), moss(.35)),
  old: hue(C.old, grain(.3, .6), streak(.4, [.6, .6, .54]), foot(.6, .6), moss(.35)),
  char: hue(C.char, grain(.5, .4), (c, x, y, z) => into(c, [.62, .6, .56], .4 * smooth(.15, .6, fbm(x * 2.2, y * 2.2, z * 2.2, 77, 3)))),
  stone: hue(C.stone, grain(.35, .35), foot(.5, .6, [.24, .25, .18]), moss(.5), streak(.3, [.3, .3, .27])),
  iron: hue(C.iron, grain(.4, .5), foot(.5, .4)),
  hay: hue(C.hay, grain(.4, .5), foot(.5, .7, [.26, .22, .14]), topLight(.25)),
  rope: hue(C.rope, grain(.3, .2)),
  mud: hue(C.mud, grain(.3, .9))
};

const parts = {};

/* ---------------------------------------------------------------- fences and field walls
   They repeat by the hundred, so they are light; and they join: a rail and a course of stones leave a panel exactly where
   the next one takes them up, also when a panel is turned round (its two ends are each other's mirror). */
const railY = [.34, .68, 1.0];
function fencePost(s, x, z, h, rnd, q, tilt = .06) {
  const a = (rnd() - .5) * tilt * 2, b = (rnd() - .5) * tilt * 2, n = [6, 4, 3][q], r = .062 + rnd() * .012;
  const m = tube(q ? [[x, 0, z, r], [x + a * h, h, z + b * h, r * .8]] : [[x, -.02, z, r * 1.12], [x + a * h * .4 + .01, h * .45, z + b * h * .5, r], [x + a * h, h - .03, z + b * h, r * .86], [x + a * h + .012, h, z + b * h, r * .45]], n, { tile: .6, cap: false });
  s.add(m, 'bark', { tint: hue([1.2, 1.12, .98], grain(.3, .5), foot(.45, .7), moss(.5)) });
}
function rail(s, a, b, r0, r1, q, rnd, sag = 0, tint = T.old) {
  const n = [4, 2, 1][q], pts = []; for (let k = 0; k <= n; k++) { const t = k / n, e = 4 * t * (1 - t), w = k && k < n ? 1 : 0; pts.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) - sag * e + w * (rnd() - .5) * .035, lerp(a[2], b[2], t) + w * (rnd() - .5) * .04, lerp(r0, r1, t) * (w ? .92 + rnd() * .2 : 1)]); }
  s.add(tube(pts, [5, 4, 3][q], { tile: .5, cap: q === 0 }), 'planks', { tint });
}
parts.rail_fence = () => lods(q => {
  const s = new Shape(), rnd = rng(11);
  for (const x of [-.75, .75]) fencePost(s, x, x > 0 ? -.05 : .05, 1.12 + rnd() * .1, rnd, q);
  railY.forEach((y, k) => rail(s, [-1.53, y, .012], [1.53, y, -.012], .05, .05, q, rnd, [.03, -.02, .025][k]));
  return s.shade({ reach: .8 });
});
parts.rail_fence_broken = () => lods(q => {
  const s = new Shape(), rnd = rng(23);
  fencePost(s, -.78, .05, 1.0, rnd, q, .05);
  s.add(tube([[.72, 0, 0, .066], [.78, .3, .1, .062], [.86, .66, .27, .05]], [6, 4, 3][q], { tile: .6, cap: q < 2 }), 'bark', { tint: hue([1.2, 1.12, .98], foot(.45, .7), moss(.5)) });
  rail(s, [-1.53, railY[0], .012], [-.2, .05, .2], .042, .038, q, rnd);
  rail(s, [-1.53, railY[1], .012], [.35, .54, -.03], .042, .03, q, rnd, .02);
  rail(s, [1.53, railY[0], -.012], [-.1, .04, -.24], .042, .036, q, rnd);
  rail(s, [1.45, .03, .32], [-.95, .05, .27], .042, .04, q, rnd);
  if (q < 2) { rail(s, [.62, .03, -.3], [1.5, .07, -.12], .036, .03, q, rnd); s.add(tuft([-.2, .05, .2], [1, .1, .2], q ? 2 : 5, .16, .25, .012, rnd), 'straw', { tint: C.old }); }
  return s.shade({ reach: .8 });
});
// A dry-stone wall: a dark heart and stones laid on both faces in courses that bind across the joint of two panels.
function dryStone(s, q, { seed, tall = () => 1, from = -2, to = 2, endA = true, endB = true, courses = 3, coping = true }) {
  const rnd = rng(seed), H = .98, half = y => .285 - .1 * y / H, tone = () => { const k = .72 + rnd() * .5, w = rnd(); return [C.stone[0] * k * (1 + w * .12), C.stone[1] * k, C.stone[2] * k * (1 - w * .1)]; };
  const wear = hue(foot(.45, .6, [.42, .44, .32]), moss(.75, [.62, .74, .42]), streak(.3, [.55, .55, .5]));
  const paint = c => (...a) => { const t = wear(...a); return [t[0] * c[0], t[1] * c[1], t[2] * c[2]]; };
  if (q === 2) {
    const n = 2; for (let k = 0; k < n; k++) { const a = lerp(from, to, k / n), b = lerp(from, to, (k + 1) / n), ha = 1.09 * tall(a), hb = 1.09 * tall(b), P = (x, y, g) => [x, y, g * half(min(y, H))];
      for (const g of [1, -1]) { const m = empty(), f = [P(a, 0, g), P(b, 0, g), P(b, hb, g), P(a, ha, g)]; face(m, g > 0 ? f : f.reverse()); s.add(m, 'stone', { tint: hue(C.stone, foot(.6, .6, [.26, .27, .2]), topLight(.1), [.86, .86, .86]) }); }
      const m = empty(); face(m, [P(a, ha, 1), P(b, hb, 1), P(b, hb, -1), P(a, ha, -1)]); s.add(m, 'stone', { tint: hue([.5, .53, .45]) });
      if (!k && endA) { const e = empty(); face(e, [P(a, 0, -1), P(a, 0, 1), P(a, ha, 1), P(a, ha, -1)]); s.add(e, 'stone', { tint: C.stone }); }
      if (k === n - 1 && endB) { const e = empty(); face(e, [P(b, 0, 1), P(b, 0, -1), P(b, hb, -1), P(b, hb, 1)]); s.add(e, 'stone', { tint: C.stone }); } }
    return;
  }
  const rows = q ? 2 : courses, long = q ? 1.35 : .82;
  { const m = empty(), n = 4, lo = x => .9 * H * tall(x); for (let k = 0; k < n; k++) { const a = lerp(from, to, k / n), b = lerp(from, to, (k + 1) / n); face(m, [[a, lo(a), .17], [b, lo(b), .17], [b, lo(b), -.17], [a, lo(a), -.17]]); for (const g of [1, -1]) { const f = [[a, 0, .22 * g], [b, 0, .22 * g], [b, lo(b), .17 * g], [a, lo(a), .17 * g]]; face(m, g > 0 ? f : f.reverse()); } }
    face(m, [[from, 0, -.22], [from, 0, .22], [from, lo(from), .17], [from, lo(from), -.17]]); face(m, [[to, 0, .22], [to, 0, -.22], [to, lo(to), -.17], [to, lo(to), .17]]); s.add(m, 'stone', { tint: hue([.36, .37, .33], (c, x, y, z, nx, ny) => into(c, [.5, .54, .4], max(0, ny))) }); }
  for (const g of [1, -1]) for (let r = 0; r < rows; r++) {
    const course = (x, k) => H * k / rows + (k && k < rows ? .05 * noise(x * 1.7, k * 7, g * 3 + seed, seed) * smooth(2, 1.5, abs(x)) * (q ? .6 : 1.5) : 0), bind = (r & 1 ? .17 : 0) * g; let x = from + (from < -1.9 ? bind : 0); const end = to + (to > 1.9 ? bind : 0);
    const n = max(1, Math.round((end - x) / long)), cuts = [x]; for (let k = 1; k < n; k++) cuts.push(lerp(x, end, (k + (rnd() - .5) * .55) / n)); cuts.push(end);
    for (let k = 0; k < n; k++) {
      const a = cuts[k] + .008, b = cuts[k + 1] - .008, mid = (a + b) / 2, hi = H * tall(mid), y0 = course(mid, r) + .004; if (y0 + .1 > hi) continue; const out = rnd() * .04, m = empty(), e = () => (q ? .02 : .018 + rnd() * .055), up = x => min(course(x, r + 1), hi) - .008, lo = x => course(x, r) + .004;
      const B = [[a, lo(a), .15], [b, lo(b), .15], [b, up(b), .13], [a, up(a), .13]], A = [[a + e(), lo(a) + e() * .4], [b - e(), lo(b) + e() * .4], [b - e(), up(b) - e()], [a + e(), up(a) - e()]].map(p => [p[0], p[1], half(clamp(p[1], 0, H)) + out + (rnd() - .5) * .025]);
      const Q = f => f.map(p => [p[0], p[1], p[2] * g]), F = f => face(m, g > 0 ? Q(f) : Q(f).reverse());
      F(A); F([A[3], A[2], B[2], B[3]]); if (!q) { F([A[1], B[1], B[2], A[2]]); F([B[0], A[0], A[3], B[3]]); } else { F([A[1], B[1], B[2]]); F([B[0], A[0], B[3]]); }
      const du = rnd() * 2; for (let e = 0; e < m.uv.length; e += 2) m.uv[e] += du; s.add(m, 'stone', { tint: paint(tone()) });
    }
  }
  // Slabs set on edge along its top.
  if (coping) { const n = q ? 4 : 8, w = (to - from) / n; for (let k = 0; k < n; k++) { const x = from + (k + .5) * w, h = .13 + rnd() * .06, y = H * tall(x) - .03; if (tall(x) < .8) continue; s.add(chunk(w * 1.02, h, .4 + rnd() * .06, .16, rnd, 'b' + (q ? 'lr' : '')), 'stone', { at: [x, y, (rnd() - .5) * .03], rot: [0, (rnd() - .5) * .12, (rnd() - .5) * .16], tint: paint(tone()) }); } }
}
parts.field_wall = () => lods(q => { const s = new Shape(); dryStone(s, q, { seed: 5 }); return s.shade({ reach: .7 }); });
parts.field_wall_broken = () => lods(q => {
  const s = new Shape(), rnd = rng(41);
  dryStone(s, q, { seed: 7, from: -2, to: -.72, tall: x => x < -1.5 ? 1 : .68, coping: q < 2 }); dryStone(s, q, { seed: 9, from: .72, to: 2, tall: x => x > 1.45 ? 1 : .55, coping: q < 2 });
  const heap = [[-.56, .33, .16], [.5, .4, .26], [-.35, -.42, .2], [.62, -.38, .24], [-.75, .5, .22], [.2, .62, .13], [.95, .5, .2], [.05, -.62, .14], [-1.1, .52, .18], [1.3, -.52, .2], [-.1, .1, .09], [.3, -.12, .1]];
  heap.slice(0, [12, 6, 0][q]).forEach(([x, z, r]) => s.add(chunk(r * 2, r * 1.1, r * 1.5, .3, rnd, 'b'), 'stone', { at: [x, -.02, z], rot: [(rnd() - .5) * .3, rnd() * 6, (rnd() - .5) * .3], tint: hue(tone(C.stone, .8 + rnd() * .5), foot(.2, .5), moss(.7)) }));
  return s.shade({ reach: .7 });
});

/* ---------------------------------------------------------------- the yard */
parts.hay_bale = () => lods(q => {
  const s = new Shape(), rnd = rng(3), seg = [18, 10, 6][q], n = [6, 3, 1][q], L = 1.3;
  // A great roll of rotten hay lying along x, sunk and slumped under its own weight, its layers showing at the ends.
  const at = (u, a, r) => { const x = (u - .5) * L, bulge = 1 - .1 * abs(2 * u - 1) ** 3, y = cos(a) * r * bulge, z = sin(a) * r * bulge, low = smooth(.2, -.7, y / .66); const lump = 1 + .13 * fbm(x * 2.2, cos(a) * 1.3, sin(a) * 1.3, 5, 2) - .16 * smooth(.35, 1, cos(a - .7)) * smooth(.1, .55, x); return [x * (1 + .16 * low) + .06 * sin(a * 2 + 1) * (u > .5 ? 1 : -1), max(0, .6 + y * (y < 0 ? .92 : 1.02) * lump - .06 * u), z * lump * (1 + .26 * low)]; };
  const body = facing(drape((v, u) => at(1 - u, v * TAU, .66), seg, n, { width: 4, height: L, double: false }), (x, y, z) => [0, y - .6, z]); s.add(body, 'straw', { tint: hue(T.hay, streak(.3, [.3, .28, .2]), moss(.3)) });
  for (const g of [1, -1]) { const m = empty(), rings = q === 0 ? [.66, .5, .34, .17] : [.66]; const P = [], u = g > 0 ? 1 : 0;
    rings.forEach((r, j) => { for (let k = 0; k <= seg; k++) { const p = at(u, k / seg * TAU, r); p[0] += g * (j ? .035 * (j % 2) + (rnd() - .5) * .04 : 0); P.push(p); } }); const c = at(u, 0, 0); P.push([c[0] + g * .04, c[1], c[2]]);
    P.forEach(p => { m.p.push(...p); m.n.push(g, 0, 0); m.uv.push(p[2] * 3, p[1] * .6); }); const w = seg + 1, tri = (a, b, d) => g > 0 ? m.i.push(a, b, d) : m.i.push(a, d, b);
    for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < seg; k++) { const a = j * w + k; tri(a, a + w, a + 1); tri(a + 1, a + w, a + w + 1); } for (let k = 0; k < seg; k++) { const a = (rings.length - 1) * w + k; tri(a, P.length - 1, a + 1); }
    s.add(facing(normals(m, 60), () => [g, 0, 0]), 'straw', { tint: (x, y, z, ...r) => { const d = Math.hypot(y - .6, z), k = .62 + .3 * sin(d * 38 + sin(Math.atan2(z, y - .6) * 2)); return T.hay(x, y, z, ...r).map(v => v * k); } }); }
  if (!q) { for (const x of [-.3, .28]) { const pts = []; for (let k = 2; k <= 13; k++) { const p = at(x / L + .5, (k / 15 - .5) * TAU, .675); pts.push([...p, .012]); } s.add(tube(pts, 3, { cap: false }), 'cloth', { tint: C.rope }); } }
  if (q < 2) for (let k = 0; k < (q ? 5 : 26); k++) { const a = k < 10 ? (k & 1 ? 1 : -1) * (1.7 + rnd() * .5) : rnd() * TAU, u = rnd(), p = at(u, a, .64); if (p[1] < .1) p[1] = .03; s.add(tuft(p, unit([(u - .5) * .8, cos(a) * .6 + .1, sin(a)]), q ? 2 : 5, .24, .45, .014, rnd, .9), 'straw', { tint: tone(C.hay, .8 + rnd() * .5), sway: .15 }); }
  return s.shade({ reach: 1 });
});
parts.scarecrow = () => {
  const s = new Shape(), rnd = rng(17);
  // The stake leans; a sapling is tied over it like a yoke. On its right the yoke still holds a sleeve up, bent and
  // drooping; on its left it has snapped, and that arm hangs. The body has slid down and sideways: a hanged man, no cross.
  const stake = [[.06, 0, -.05, .042], [.03, .7, -.05, .038], [-.03, 1.4, -.06, .034], [-.1, 1.98, -.05, .026]];
  s.add(pole(stake, 6), 'bark', { tint: hue([1.1, 1, .85], foot(.4, .6)) });
  const yoke = [[-.86, 1.16, .03, .012], [-.7, 1.38, 0, .017], [-.45, 1.56, -.04, .022], [-.1, 1.62, -.07, .026], [.16, 1.56, -.06, .024], [.27, 1.47, -.04, .02]];
  s.add(pole(yoke, 5), 'bark', { tint: [1.1, 1, .85] }); s.add(tuft([.27, 1.47, -.04], [1, -.4, .1], 4, .12, .2, .012, rnd), 'bark', { tint: C.old });
  const fold = (f, amp) => (x, y, z) => { const a = Math.atan2(z, x + .03); return f(x, y, z) + amp * sin(a * 7 + y * 4 + 2 * noise(x * 3, y * 2, z * 3, 5)) * smooth(1.5, .7, y); };
  const coat = fold(S.blend(.1, S.limb([-.09, 1.47, -.02], [.02, 1.12, .03], .16, .165), S.limb([.02, 1.1, .03], [.08, .62, .02], .17, .235), S.limb([-.3, 1.5, -.03], [.14, 1.43, -.02], .085, .1)), .018);
  const armA = S.blend(.05, S.limb([-.26, 1.5, -.03], [-.55, 1.42, 0], .085, .09), S.limb([-.55, 1.41, 0], [-.68, 1.12, .03], .085, .105), S.limb([-.45, 1.38, 0], [-.6, 1.1, .02], .06, .05));
  const armB = S.blend(.05, S.limb([.15, 1.43, -.02], [.27, 1.16, .02], .085, .08), S.limb([.27, 1.16, .02], [.31, .78, .07], .078, .1));
  const hollow = S.union(S.limb([.08, .7, .02], [.085, .4, .02], .17, .22), S.limb([-.66, 1.15, .03], [-.71, .9, .04], .06, .075), S.limb([.3, .84, .07], [.32, .6, .08], .055, .07));
  const tear = S.union(S.sphere(.1, [.25, .58, .2]), S.sphere(.08, [-.12, .5, .16]), S.sphere(.09, [.05, .47, -.18]));
  const body = carve(S.cut(S.blend(.04, coat, armA, armB), hollow, tear, S.plane([0, 1, 0], .52 - .5 + .5)), [-.95, .4, -.4], [.55, 1.75, .42], .032, 1050, { error: .02 });
  s.add(body, 'cloth', { tint: hue(C.coat, grain(.4, .3), streak(.5, [.24, .22, .2]), (c, x, y) => into(c, [.2, .18, .13], .75 * smooth(1.05, .5, y)), (c, x, y, z) => into(c, [.13, .11, .1], .7 * smooth(.1, .5, fbm(x * 4, y * 2.5, z * 4, 91, 3))), (c, x, y, z) => into(c, c.map(v => v * .45), smooth(.03, .012, abs(x - .03 - (1.4 - y) * .08)) * (z > 0 ? 1 : 0))), sway: (x, y) => .12 * smooth(1.2, .6, y) });
  // Its head: a stuffed sack, fallen on its shoulder, tied at the neck; two burnt holes where eyes were.
  const head = carve(S.cut(S.rough(S.blend(.06, S.ellipsoid([.125, .15, .125], [.05, 1.735, .09]), S.limb([0, 1.62, .03], [-.02, 1.54, .01], .06, .085)), .014, .09, 4, 2), S.sphere(.03, [.018, 1.75, .213]), S.sphere(.033, [.112, 1.725, .195]), S.ellipsoid([.05, .012, .03], [.085, 1.655, .2])), [-.2, 1.45, -.12], [.28, 1.95, .3], .02, 420, { error: .02 });
  s.add(head, 'cloth', { tint: hue(C.sack, grain(.4, .15), (c, x, y, z) => { const e = min(Math.hypot(x - .018, y - 1.75, z - .213), Math.hypot(x - .112, y - 1.725, z - .195), Math.hypot((x - .085) * .6, (y - 1.655) * 2, z - .2)); into(c, [.05, .04, .035], smooth(.055, .028, e)); into(c, [.3, .26, .2], .7 * smooth(1.68, 1.58, y)); }) });
  const felt = m => { for (let k = 0; k < m.p.length; k += 3) { const [x, y, z] = m.p.slice(k, k + 3), d = Math.hypot(x, z), a = Math.atan2(z, x); m.p[k + 1] = y + smooth(.1, .21, d) * (.035 * sin(a * 2 + .6) - .03 + .02 * sin(a * 5)) - (y > .1 ? .05 * smooth(.09, -.05, x) : 0); } return normals(m, 50); };
  s.add(put(felt(lathe([[.21, 0], [.215, .012], [.13, .03], [.115, .13], [.06, .165], [0, .16]], 12, { hard: 50 })), { rot: [.34, 0, -.36], at: [.085, 1.815, .055] }), 'cloth', { tint: hue([.2, .18, .16], grain(.4, .2), topLight(.5)) });
  { const m = felt(lathe([[.21, 0], [.12, .004], [0, .004]], 12)); s.add(put({ ...m, i: m.i.map((_, k) => m.i[k - k % 3 + [0, 2, 1][k % 3]]), n: m.n.map(v => -v) }, { rot: [.34, 0, -.36], at: [.085, 1.812, .055] }), 'cloth', { tint: [.08, .07, .06] }); }
  { const r = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * TAU; r.push([-.012 + cos(a) * .078, 1.582 + sin(a * 2) * .008 + cos(a) * .02, .015 + sin(a) * .078, .012]); } s.add(tube(r, 4, { cap: false }), 'cloth', { tint: C.rope }); s.add(tube([[.03, 1.57, .09, .01], [.05, 1.45, .17, .01], [.04, 1.28, .2, .012]], 4), 'cloth', { tint: C.rope }); }
  for (const [p, d, n, l] of [[[-.7, 1.05, .035], [-.15, -1, .05], 12, .24], [[.31, .74, .075], [.05, -1, .05], 10, .22], [[-.03, 1.55, .06], [.2, .35, 1], 8, .13], [[.08, .62, .02], [0, -1, 0], 14, .3], [[.17, 1.62, .1], [1, .3, .4], 5, .1]]) s.add(tuft(p, d, n, l, .38, .009, rnd, .5), 'straw', { tint: hue([.95, .85, .55]), sway: .25 });
  // Rags along the hem and the lifted sleeve.
  for (const [x, y, z, w, h] of [[-.1, .72, .2, .13, .34], [.1, .7, .25, .12, .4], [.26, .72, .1, .12, .3], [.0, .7, -.2, .15, .36], [-.63, 1.16, .1, .09, .3], [-.76, 1.14, .02, .08, .26], [.2, .7, -.16, .12, .28], [-.02, .95, .235, .08, .3], [.14, 1.0, -.2, .09, .34], [-.12, .72, -.1, .12, .42], [.33, .86, .14, .07, .26], [-.52, 1.3, .1, .08, .24], [-.6, 1.24, -.08, .09, .3]]) s.add(drape((u, v) => { const c = (u - .5) * w * (1 - v * .75); return [x + (abs(z) > .05 ? c : 0) + sin(v * 5 + x * 9) * .012, y - v * h, z + (abs(z) > .05 ? 0 : c) + (z > 0 ? 1 : -1) * .02 * sin(v * 4)]; }, 1, 3, { width: w, height: h }), 'cloth', { tint: hue(C.coat.map(v => v * .8), grain(.3, .2)), sway: (px, py) => clamp((y - py) / h) * .5 });
  s.shade({ reach: .8 });
  const far = new Shape(); far.add(tube(stake.map(p => [p[0], p[1], p[2], .04]), 3, { cap: false }), 'bark', { tint: [.8, .74, .62] });
  const bits = [[[[-.09, 1.56, -.02, .13], [.0, 1.12, .03, .17], [.08, .52, .02, .22]], C.coat], [[[-.2, 1.53, -.03, .09], [-.55, 1.42, 0, .09], [-.7, 1.0, .03, .09]], C.coat], [[[.14, 1.45, 0, .09], [.27, 1.14, .02, .08], [.32, .7, .07, .09]], C.coat], [[[.0, 1.56, .03, .07], [.05, 1.74, .08, .13], [.07, 1.87, .07, .06]], C.sack.map(v => v * .8)], [[[-.13, 1.79, .11, .035], [.09, 1.84, .06, .13], [.27, 1.75, 0, .03]], [.16, .14, .13]]];
  for (const [p, c] of bits) far.add(tube(p, 4, { cap: false, twist: 0 }), 'cloth', { tint: hue(c.map(v => v * .9), (k, x, y) => into(k, [.2, .18, .14], .5 * smooth(.95, .5, y))) });
  return [s, light(s, .26), far.shade({ reach: .8 })];
};
// A wheel lying in the plane x = 0, its hub at the origin. gone(k): is this spoke or this stretch of rim lost?
function wheel(q, rnd, { r = .62, spokes = 10, lost = () => false, dish = .05 } = {}) {
  if (q === 1) spokes = Math.ceil(spokes * .6);
  const s = new Shape(), seg = [spokes * 2, 10, 7][q], w = .035, tint = hue(C.old, grain(.3, .3)), P = (a, d, x) => [x, cos(a) * d, sin(a) * d];
  if (q === 2) { const m = empty(); for (let k = 0; k < seg; k++) { const a = k / seg * TAU, b = (k + 1) / seg * TAU, f = [P(a, r, .03), P(b, r, .03), P(b, r * .84, .03), P(a, r * .84, .03)]; if (lost((a + b) / 2)) continue; face(m, f); face(m, f.map(p => [-p[0], p[1], p[2]]).reverse()); face(m, [P(a, r, -.03), P(b, r, -.03), P(b, r, .03), P(a, r, .03)]); } s.add(m, 'planks', { tint: C.old.map(v => v * .8) }); for (let k = 0; k < 5; k++) if (!lost(k / 5 * TAU)) s.add(beam([0, 0, 0], P(k / 5 * TAU, r * .9, 0), .05, .05, { caps: 0, bottom: false, rnd }), 'planks', { tint: C.old }); return s; }
  for (const [d0, d1, x, layer] of [[r * .84, r * .985, w, 'planks'], [r * .985, r, w * 1.05, 'iron']]) {
    const m = empty(); if (layer === 'iron' && q) continue;
    for (let k = 0; k < seg; k++) { const a = k / seg * TAU, b = (k + 1) / seg * TAU, mid = (a + b) / 2; if (lost(mid)) continue; const o = q ? r : d1;
      const a0 = P(a, d0, x), a1 = P(a, o, x), b0 = P(b, d0, x), b1 = P(b, o, x), g = p => [-p[0], p[1], p[2]];
      face(m, [a1, b1, b0, a0]); face(m, [g(a0), g(b0), g(b1), g(a1)]); if (layer === 'iron' || q) face(m, [g(a1), g(b1), b1, a1]); if (layer !== 'iron') face(m, [a0, b0, g(b0), g(a0)]);
      if (lost(mid + TAU / seg)) face(m, [b1, g(b1), g(b0), b0]); if (lost(mid - TAU / seg)) face(m, [a0, g(a0), g(a1), a1]); }
    s.add(m, layer, { tint: layer === 'iron' ? T.iron : tint });
  }
  s.add(put(lathe([[0, -.12], [.055, -.12], [.075, -.05], [.075, .05], [.055, .12], [0, .12]], q ? 6 : 9), { rot: [0, 0, Math.PI / 2] }), 'planks', { tint });
  for (let k = 0; k < spokes; k++) { const a = (k + .5) / spokes * TAU; if (lost(a) === 2) continue; const l = lost(a) ? r * (.3 + rnd() * .4) : r * .86; s.add(beam([dish * .4, cos(a) * .06, sin(a) * .06], P(a, l, -dish * .2), .036, .03, { caps: lost(a) ? 2 : 0, chew: lost(a) ? .06 : 0, taper: .8, rnd }), 'planks', { tint }); }
  return s;
}
parts.cart = () => lods(q => {
  // A two-wheeled hay cart whose off wheel has broken: the bed has come down on that side, its shafts on the ground.
  const s = new Shape(), bed = new Shape(), rnd = rng(29), n = [7, 3, 1][q], L = 2.1, W = 1.16;
  for (let k = 0; k < n; k++) { if (q === 0 && k === 4) continue; const x = (k + .5) / n * W - W / 2, a = -L / 2 + (k === 2 ? .5 : rnd() * .04), b = L / 2 - (k === 5 ? .7 : rnd() * .1); bed.add(beam([x, .02, a], [x, .02, b], W / n - .012, .03, { chew: q ? 0 : .09, rnd }), 'planks', { tint: T.old }); }
  for (const x of [-1, 1]) {
    bed.add(beam([x * .5, -.06, -L / 2 - .05], [x * .5, -.06, L / 2 - .1], .08, .1, { rnd }), 'planks', { tint: T.timber });
    bed.add(beam([x * .5, -.06, L / 2 - .12], [x * .36, -.02, L / 2 + (x > 0 ? 1.5 : .9)], .06, .07, { seg: q ? 1 : 3, bow: .05, taper: .75, chew: x > 0 ? 0 : .14, rnd, caps: q ? 0 : 3 }), 'planks', { tint: T.timber });
    // Its sides: raves leaning out on stakes, some gone.
    const up = q ? [-.9, .9] : [-.95, -.35, .3, .9];
    for (const z of up) { if (x > 0 && z === .9) continue; const t = x > 0 && z === .3 ? .3 : .52; bed.add(beam([x * .56, -.05, z], [x * (.56 + t * .32), t, z + .02], .045, .05, { rnd, caps: 2, chew: t < .5 ? .08 : 0 }), 'planks', { tint: T.old }); }
    for (const [y, a, b] of x > 0 ? [[.2, -1.05, .55], [.44, -1.08, -.1]] : [[.2, -1.05, 1.02], [.35, -1.02, .5], [.5, -1.06, 1.05]]) if (q < 2 || y > .4) bed.add(beam([x * (.575 + y * .32), y, a], [x * (.575 + y * .32), y + (x > 0 ? -.03 : 0), b], .028, q ? .15 : .11, { chew: q ? 0 : .12, rnd, seg: q ? 1 : 2, bow: -.02, roll: x * -.3 }), 'planks', { tint: T.old });
  }
  if (q < 2) { bed.add(beam([-.75, -.17, 0], [.8, -.17, 0], .09, .1, { rnd }), 'planks', { tint: T.timber }); for (const z of [-.9, .85]) bed.add(beam([-.55, -.05, z], [.55, -.05, z], .07, .08, { rnd }), 'planks', { tint: T.timber }); bed.add(beam([-.52, .22, -1.06], [.46, .16, -1.06], .025, .3, { rnd, chew: .1 }), 'planks', { tint: T.old }); }
  // Old hay still on it.
  if (q < 2) { bed.add(facing(drape((u, v) => { const x = (u - .5) * 1.0, z = -.95 + v * 1.25, e = 4 * u * (1 - u) * 4 * v * (1 - v); return [x, .035 + .2 * Math.sqrt(e) * (1 + .5 * noise(x * 4, z * 4, 1, 6)), z]; }, q ? 3 : 6, q ? 3 : 6, { width: 1, height: 1.2, double: false }), () => [0, 1, 0]), 'straw', { tint: T.hay }); if (!q) for (let k = 0; k < 10; k++) bed.add(tuft([(rnd() - .5) * .9, .12, -.9 + rnd() * 1.2], [rnd() - .5, .5, rnd() - .5], 4, .24, .5, .012, rnd, .9), 'straw', { tint: C.hay, sway: .2 }); }
  const roll = -.2, pitch = .13, at = [0, .74, -.72]; s.join(bed, { at, rot: [pitch, 0, roll] });
  s.join(wheel(q, rng(5)), { at: [-.76, .62, -.72], rot: [0, 0, .07] });
  s.join(wheel(q, rng(6), { lost: a => { const t = (a + .3) % TAU; return t > 1.2 && t < 3.0 ? t > 2.2 ? 2 : 1 : 0; } }), { at: [.83, .4, -.72], rot: [.5, .18, -.42] });
  if (!q) for (const [x, z, a] of [[.98, .1, .5], [.62, .28, 2.2], [1.0, -1.5, 1.1]]) s.add(beam([x, .03, z], [x + cos(a) * .5 - .2, .04, z + sin(a) * .45], .05, .045, { rnd, chew: .08 }), 'planks', { tint: T.old });
  return s.shade({ reach: 1.2 });
});
parts.well = () => lods(q => {
  const s = new Shape(), rnd = rng(37), n = [11, 9, 7][q], R = .9, r = .6, rows = [3, 1, 1][q], H = .86;
  const tone = () => { const k = .75 + rnd() * .5; return hue(C.stone.map(v => v * k), foot(.4, .6, [.25, .27, .18]), moss(.8), streak(.3, [.3, .3, .26])); };
  for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) {
    if (q === 0 && j === 2 && (k === 3 || k === 4)) continue;
    const a0 = (k + (j & 1) * .5) / n * TAU + (q ? 0 : .012), a1 = (k + 1 + (j & 1) * .5) / n * TAU - (q ? 0 : .012), y0 = H * j / rows, y1 = H * (j + 1) / rows - (q ? 0 : .012) + (j === rows - 1 ? (rnd() - .5) * .05 : 0), o = R + (rnd() - .5) * .05, m = empty(), P = (a, d, y) => [sin(a) * d, y, cos(a) * d], b = .03;
    face(m, [P(a0 + b, o, y0), P(a1 - b, o, y0), P(a1 - b, o - .03, y1 - b), P(a0 + b, o - .03, y1 - b)]); face(m, [P(a0 + b, o - .03, y1 - b), P(a1 - b, o - .03, y1 - b), P(a1, r, y1), P(a0, r, y1)]); if (y1 > .3) face(m, [P(a1, r, y0), P(a0, r, y0), P(a0, r, y1), P(a1, r, y1)]);
    if (!q) { face(m, [P(a0, r, y0), P(a0 + b, o, y0), P(a0 + b, o - .03, y1 - b), P(a0, r, y1)]); face(m, [P(a1 - b, o, y0), P(a1, r, y0), P(a1, r, y1), P(a1 - b, o - .03, y1 - b)]); }
    s.add(m, 'stone', { tint: tone() });
  }
  if (!q) { s.add(lathe([[R - .1, 0], [R - .1, H * .66]], 12), 'rock', { tint: [.2, .2, .18] }); s.add(chunk(.34, .24, .3, .25, rnd), 'stone', { at: [.86, 0, .75], rot: [.1, .8, .2], tint: tone() }); s.add(chunk(.28, .2, .3, .25, rnd), 'stone', { at: [.45, 0, 1.0], rot: [0, 2, .1], tint: tone() }); }
  { const m = empty(); face(m, Array.from({ length: q ? 7 : 11 }, (_, k) => { const a = k / (q ? 7 : 11) * TAU; return [sin(a) * (r + .02), .16, cos(a) * (r + .02)]; })); s.add(m, 'slate', { tint: [.02, .025, .022] }); }
  // Two posts, a windlass with its rope, and a small roof that has lost half its boards.
  for (const x of [-1, 1]) s.add(beam([x * .82, 0, 0], [x * .78 + .04, 2.28 - (x > 0 ? .08 : 0), .03], .12, .12, { rnd, seg: q ? 1 : 2, side: .02 }), 'planks', { tint: T.timber });
  const tx = [[-.95, 2.3, 0], [.98, 2.2, .02]]; s.add(beam(...tx, .1, .12, { rnd }), 'planks', { tint: T.timber });
  if (q < 2) { s.add(put(cylinder(.085, 1.36, q ? 5 : 8), { rot: [0, 0, Math.PI / 2 - .02], at: [.68, 1.3, 0] }), 'planks', { tint: T.timber }); s.add(tube([[.8, 1.29, 0, .018], [1.0, 1.29, 0, .018], [1.02, 1.08, .06, .018], [1.16, 1.07, .06, .018]], 4), 'iron', { tint: T.iron });
    for (let k = 0; k < (q ? 2 : 6); k++) { const r2 = []; for (let j = 0; j <= 6; j++) { const a = j / 6 * TAU; r2.push([-.1 + k * .042 + j * .006, 1.3 + cos(a) * .1, sin(a) * .1, .02]); } s.add(tube(r2, 3, { cap: false }), 'cloth', { tint: C.rope }); }
    s.add(tube([[.12, 1.3, .1, .016], [.12, .9, .11, .016], [.1, .55, .1, .016]], 4, { cap: false }), 'cloth', { tint: C.rope });
    s.join(new Shape().add(lathe([[0, 0], [.12, 0], [.15, .24], [.135, .24], [.11, .03], [0, .03]], q ? 6 : 10), 'planks', { tint: hue(C.timber, grain(.3, .3)) }).add(lathe([[.134, .16], [.142, .16], [.146, .2], [.139, .2]], q ? 6 : 10), 'iron', { tint: T.iron }), { at: [.5, .84, .62], rot: [.12, .4, -.1] }); }
  for (const g of [1, -1]) {
    const V = [0, .62, -.72 * g], O = [0, 1.86, .72 * g], len = 2.1;
    for (const x of q ? [-.85, .85] : [-.86, .02, .88]) s.add(beam([x, 1.86, .7 * g], [x, 2.44, .02 * g], .06, .07, { rnd }), 'planks', { tint: T.timber });
    const N = unit([0, .72, .62 * g]), k = q ? 2 : 5; for (let j = 0; j < k; j++) { if (g > 0 && q === 0 && j === 3) continue; const y = (j + .5) / k, a = add3(O, V, y), cutL = g > 0 && j === 2 && !q ? .7 : 0, up = add3(a, N, .06 + .02 * (k - j) / k); s.add(beam(add3(up, [-len / 2 + rnd() * .1 + cutL, 0, 0]), add3(up, [len / 2 - rnd() * .12, (rnd() - .5) * .05, 0]), .95 / k + .04, .025, { rnd, roll: -g * .71, chew: q ? 0 : .12, seg: q ? 1 : 2, bow: -.02 }), 'planks', { tint: hue(T.old, moss(.7)) }); }
  }
  return s.shade({ reach: 1.2 });
});
parts.bench = () => lods(q => {
  const s = new Shape(), rnd = rng(43);
  for (const [k, z] of [[0, -.12], [1, .13]].slice(0, q === 2 ? 1 : 2)) s.add(beam([-.9, .45, q === 2 ? 0 : z], [k ? .5 : .9, k ? .42 : .43, q === 2 ? 0 : z], q === 2 ? .48 : .23, .045, { seg: q ? 1 : 3, bow: -.035, chew: q ? 0 : .12, rnd }), 'planks', { tint: hue(T.old, moss(.5)) });
  for (const x of [-.66, .62]) { s.add(beam([x, 0, .17], [x, .43, .15], .09, .09, { rnd }), 'planks', { tint: T.timber }); s.add(beam([x, 0, -.22], [x - .01, .85 - (x > 0 ? .22 : 0), -.29], .08, .08, { rnd, chew: x > 0 ? .1 : 0 }), 'planks', { tint: T.timber }); if (q < 2) s.add(beam([x, .38, -.25], [x, .38, .2], .06, .07, { rnd }), 'planks', { tint: T.timber }); }
  s.add(beam([-.9, .72, -.24], [.84, .4, -.2], .03, .16, { seg: q ? 1 : 2, chew: q ? 0 : .14, rnd, roll: .12 }), 'planks', { tint: T.old });
  if (q < 2) s.add(beam([.2, .03, .24], [1.0, .05, .3], .2, .035, { chew: .14, rnd }), 'planks', { tint: hue(T.old, moss(.7)) });
  return s.shade({ reach: .7 });
});
parts.rubble = () => lods(q => {
  const s = new Shape(), rnd = rng(47), A = [12, 8, 6][q], R = [5, 3, 2][q], hill = (x, z) => .62 * (smooth(1, .1, Math.hypot(x / 1.45, z / 1.25)) * (1 + .35 * noise(x * 2.1, 0, z * 2.1, 9)) + .3 * smooth(.6, 0, Math.hypot(x - .5, z + .2)));
  const m = facing(drape((u, v) => { const a = u * TAU, d = v, w = 1 + .16 * noise(cos(a) * 2, 1, sin(a) * 2, 12), x = sin(a) * d * 1.45 * w, z = cos(a) * d * 1.25 * w; return [x, v > .99 ? -.02 : hill(x, z), z]; }, A, R, { width: 6, height: 1.4, double: false }), () => [0, 1, 0]); for (let k = 0; k < m.p.length; k += 3) { m.uv[k / 3 * 2] = m.p[k]; m.uv[k / 3 * 2 + 1] = m.p[k + 2]; }
  s.add(m, 'earth', { tint: hue([.95, .85, .74], grain(.5, .3), (c, x, y, z) => into(c, [1.3, 1.24, 1.1], .5 * smooth(.1, .5, noise(x * 2, 0, z * 2, 14)))) });
  const n = [30, 9, 3][q]; for (let k = 0; k < n; k++) { const a = rnd() * TAU, d = Math.sqrt(rnd()) * (k < 6 ? .5 : 1.08), x = sin(a) * d * 1.35, z = cos(a) * d * 1.15, big = k < 10.5, w = big ? .3 + rnd() * .26 : .24, h = big ? .18 + rnd() * .16 : .085, e = big ? .24 + rnd() * .2 : .12, t = .75 + rnd() * .5; s.add(chunk(w, h, e, big ? .28 : .1, rnd, big ? 'b' : ''), big ? 'stone' : 'brick', { at: [x, max(-.01, hill(x, z) - (big ? .06 : .02)), z], rot: [(rnd() - .5) * .8, rnd() * 6, (rnd() - .5) * .8], tint: hue((big ? C.stone : C.brick).map(v => v * t), grain(.3, .3), moss(.5)) }); }
  for (const [a, b, w] of [[[-1.2, .05, .5], [.55, .82, -.25], .15], [[.3, .3, .9], [1.35, .12, .1], .11], [[-.6, .5, -.7], [.1, .66, .75], .09]].slice(0, q === 2 ? 1 : 3)) s.add(beam(a, b, w, w * 1.1, { seg: q ? 1 : 2, bow: -.03, chew: .16, rnd }), 'planks', { tint: T.char });
  return s.shade({ reach: .9 });
});
parts.lamp_post = () => lods(q => {
  // A street lamp of a village that is gone, struck by something heavy: its shaft kneels, its glass still holds a light.
  const s = new Shape(), rnd = rng(53), n = [8, 5, 3][q], T2 = hue([.34, .38, .36], grain(.5, .3), (c, x, y, z) => into(c, [.75, .5, .4], .7 * smooth(.05, .4, noise(x * 5, y * 1.6, z * 5, 6))), foot(.6, .5, [.4, .32, .24]));
  if (q < 2) s.add(lathe(q ? [[.17, 0], [.13, .5], [.06, .8]] : [[.17, 0], [.17, .1], [.13, .14], [.12, .5], [.135, .54], [.135, .6], [.09, .7], [.055, .82]], n), 'iron', { tint: T2 });
  const line = [[0, q === 2 ? 0 : .75, 0, .052], [-.02, 1.6, .01, .047], [-.08, 2.5, .03, .043], [-.18, 3.3, .05, .04], [-.2, 3.72, .05, .038], [-.1, 4.1, .03, .034], [.14, 4.3, 0, .03], [.38, 4.24, -.03, .026], [.46, 4.1, -.04, .022]];
  const use = q === 2 ? [0, 3, 5, 6, 8].map(k => line[k].map((v, j) => j === 3 ? v * 1.25 : v)) : q ? line.filter((_, k) => k !== 1 && k !== 4) : line; s.add(tube(use, n, { cap: q < 2 }), 'iron', { tint: T2 });
  if (!q) for (const y of [1.6, 3.3]) { const p = line.find(v => v[1] === y); s.add(lathe([[.05, 0], [.07, .02], [.07, .06], [.05, .08]], 8), 'iron', { at: [p[0], y - .04, p[2]], tint: T2 }); }
  // The lantern: a cage of four panes hanging askew; one pane is out.
  const cage = new Shape(), g = q === 2 ? 4 : 4, w = .1, W = .15, h = .36, P = (k, d, y) => { const a = (k + .5) / 4 * TAU; return [sin(a) * d * 1.414, y, cos(a) * d * 1.414]; };
  for (let k = 0; k < g; k++) { if (k === 1 && q < 2) continue; const m = empty(), f = [P(k, w, 0), P(k + 1, w, 0), P(k + 1, W, h), P(k, W, h)]; face(m, f); if (q < 2) face(m, f.slice().reverse()); cage.add(m, 'bone', { tint: hue([1.1, .78, .38], (c, x, y, z) => into(c, [.3, .24, .16], .6 * smooth(.1, .5, noise(x * 9, y * 7, z * 9, 3)))), glow: (x, y) => .07 + .1 * smooth(.02, -.1, y - .2) }); }
  if (q < 2) for (let k = 0; k < 4; k++) cage.add(tube([[...P(k, w, 0), .013], [...P(k, W, h), .013]], q ? 3 : 4, { cap: false }), 'iron', { tint: T2 });
  if (!q) cage.add(lathe([[0, .02], [.03, .02], [.034, .1], [.02, .16], [0, .2]], 6), 'bone', { tint: [1.4, 1, .5], glow: .3 });
  cage.add(lathe([[0, h + .12], [.05, h + .11], [.235, h - .005], [.235, h - .03]].reverse(), 4), 'iron', { rot: [0, Math.PI / 4, 0], tint: T2 }); if (q < 2) cage.add(lathe([[0, -.05], [.05, -.03], [.155, 0], [.155, .02], [0, .02]], 4), 'iron', { rot: [0, Math.PI / 4, 0], tint: T2 });
  s.join(cage, { at: [.42, 3.62, -.035], rot: [.1, .2, -.16] });
  return s.shade({ reach: .8 });
});
parts.sign_post = () => lods(q => {
  // A signpost that points nowhere: what was painted on its boards has rotted off. All its boards hang on the same side,
  // each lower and slacker than the one above: a board on either side would read as a cross from afar.
  const s = new Shape(), rnd = rng(59);
  s.add(beam([0, 0, 0], [.07, 2.56, -.05], .12, .12, { seg: q ? 1 : 3, side: .03, chew: .06, taper: .86, rnd }), 'planks', { tint: hue(T.timber, moss(.6)) });
  const board = (y, dir, len, wide, tilt, turn) => {
    const g = dir, m = empty(), n = q ? 1 : 3, z = .075, th = .028, pts = q === 2 ? [[-.05, -wide / 2], [len, -wide / 2], [len, wide / 2], [-.05, wide / 2]] : [[-.07, -wide / 2], [len * .5, -wide / 2 + .012], [len - .14, -wide / 2 - .005], [len, .02], [len - .15, wide / 2], [len * .62, wide / 2 - .02], [len * .55, wide / 2 - .075], [len * .47, wide / 2 - .01], [-.05, wide / 2]];
    const F = pts.map(p => [p[0] * g, p[1], th / 2]), B = pts.map(p => [p[0] * g, p[1], -th / 2]); if (g < 0) { F.reverse(); B.reverse(); }
    const mid = empty(), fan = (Q, nn) => { const o = mid.p.length / 3; Q.forEach(p => { mid.p.push(...p); mid.n.push(0, 0, nn); mid.uv.push(p[1] + .11, p[0]); }); const c = o; for (let k = 2; k < Q.length; k++) mid.i.push(c, c + k - 1, c + k); };
    // (the outline is notched: fan it from the notch so that no face crosses the gap)
    const turnTo = Q => { const i = q === 2 ? 0 : Q.findIndex(p => abs(p[1] - (wide / 2 - .075)) < 1e-6); return [...Q.slice(i), ...Q.slice(0, i)]; }; fan(turnTo(F), 1); fan(turnTo(B.slice().reverse()), -1);
    if (q < 2) for (let k = 0; k < F.length; k++) { const l = (k + 1) % F.length; face(m, [F[k], B[k], B[l], F[l]], [1, 0, 0]); }
    for (const e of [mid, m]) if (e.i.length) s.add(e, 'planks', { at: [.02 + y * .025, y, z - y * .02], rot: [0, turn, tilt], tint: hue(T.old, streak(.6, [.45, .45, .4]), moss(.5)) }); void n;
  };
  board(2.24, 1, .66, .24, .1, -.15); board(1.92, 1, .5, .22, -.34, -.5); if (q < 2) board(1.62, 1, .46, .18, -1.12, .2);
  if (!q) { for (const [x, y, z] of [[.09, 2.24, .05], [.03, 2.17, .05], [.05, 1.88, .06]]) s.add(put(cylinder(.014, .02, 5), { rot: [Math.PI / 2, 0, 0], at: [x, y, z] }), 'iron', { tint: T.iron }); }
  for (const [x, z, r] of [[.16, .08, .17], [-.13, .12, .14], [.02, -.16, .16]].slice(0, q === 2 ? 0 : 3)) s.add(chunk(r * 1.5, r, r * 1.2, .3, rnd, 'b'), 'stone', { at: [x, -.02, z], rot: [0, rnd() * 6, 0], tint: T.stone });
  return s.shade({ reach: .7 });
});

/* ---------------------------------------------------------------- the mire */
// The deck lies a hand above the ground (the plain is flat and one walks on it, not on the boards); its ends join.
function planking(s, q, { seed, gone = () => false, sink = () => 0, tip = () => 0 }) {
  const rnd = rng(seed), n = [15, 8, 4][q], L = 4, y0 = .115;
  for (let k = 0; k < n; k++) { const z = -L / 2 + (k + .5) / n * L, r1 = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(); if (gone(z)) continue; const half = q === 2 ? .84 : .84 + (r1 - .5) * .1, off = (r2 - .5) * .08, y = y0 - sink(z), dip = tip(z);
    s.add(beam([-half + off, y + dip + (r3 - .5) * .012, z + (r4 - .5) * .03], [half + off, y - dip + (r1 - .5) * .012, z - (r4 - .5) * .03], L / n - (q === 2 ? 0 : .016 + r2 * .02), .038, { bottom: false, caps: q === 2 ? 0 : 3, chew: q ? 0 : .06, roll: q ? 0 : (r3 - .5) * .07, seg: q ? 1 : 2, bow: -.012, rnd }), 'planks', { tint: hue(C.old.map(v => v * (.72 + r4 * .4)), grain(.35, .5), moss(.75, [.5, .62, .32], .2), (c, x) => into(c, [.4, .38, .28], .55 * smooth(.45, .9, abs(x))), (c, x) => into(c, c.map(v => v * 1.18), smooth(.4, .05, abs(x)))) }); }
}
parts.boardwalk = () => lods(q => {
  const s = new Shape(), rnd = rng(61); planking(s, q, { seed: 62 });
  for (const x of [-.6, .6]) s.add(beam([x, .045, -2], [x, .045, 2], .1, .1, { bottom: false, caps: 0, rnd }), 'planks', { tint: T.mud });
  if (q < 2) for (const [x, z, h] of [[-.88, -1.35, .3], [.88, -1.3, .22], [-.88, .95, .24], [.88, 1.1, .35]]) s.add(tube([[x, -.02, z, .06], [x + .01, h - .03, z + .01, .055], [x + .012, h, z + .01, .035]], q ? 4 : 6, { tile: .6 }), 'bark', { tint: hue([.9, .86, .72], moss(.7), foot(.2, .6)) });
  return s.shade({ reach: .6 });
});
parts.boardwalk_broken = () => lods(q => {
  const s = new Shape(), rnd = rng(67); planking(s, q, { seed: 68, gone: z => z > .1 && z < .78 || abs(z + 1.0) < .1 || abs(z - 1.25) < .1, sink: z => .055 * smooth(-1.4, -.1, z) * smooth(1.9, .9, z), tip: z => .05 * smooth(-1.3, 0, z) * smooth(1.9, .9, z) });
  s.add(beam([-.6, .045, -2], [-.6, .045, 2], .1, .1, { bottom: false, caps: 0, rnd }), 'planks', { tint: T.mud }); s.add(beam([.6, .045, -2], [.66, .02, .3], .1, .09, { bottom: false, caps: 2, chew: .2, rnd }), 'planks', { tint: T.mud }); s.add(beam([.6, .045, 2], [.55, .01, .72], .1, .09, { bottom: false, caps: 2, chew: .2, rnd }), 'planks', { tint: T.mud });
  if (q < 2) { s.add(beam([-.35, .06, .02], [.95, .02, .5], .2, .036, { chew: .16, rnd, roll: .1 }), 'planks', { tint: hue(T.old, moss(.7)) }); s.add(beam([.45, .1, .95], [.62, .36, .3], .2, .036, { chew: .2, rnd }), 'planks', { tint: hue(T.old, moss(.6)) });
    for (const [x, z, h, l] of [[-.88, -1.35, .28, 0], [.88, -1.3, .25, .02], [.92, .5, .44, .16], [-.88, .95, .2, -.03]]) s.add(tube([[x, -.02, z, .06], [x + l, h - .03, z + .01, .055], [x + l * 1.1, h, z + .01, .035]], q ? 4 : 6, { tile: .6 }), 'bark', { tint: hue([.9, .86, .72], moss(.7), foot(.2, .6)) }); }
  return s.shade({ reach: .6 });
});
parts.mooring_post = () => lods(q => {
  const s = new Shape(), rnd = rng(71), n = [8, 5, 4][q];
  s.add(tube(q === 2 ? [[0, 0, 0, .12], [.05, 1.66, .02, .1]] : [[0, -.02, 0, .13], [.01, .45, 0, .115], [.035, 1.05, .01, .12], [.05, 1.2, .015, .098], [.055, 1.28, .015, .115], [.06, 1.6, .02, .105], [.063, 1.69, .02, .07]], n, { tile: .6 }), 'bark', { tint: hue([.95, .9, .76], grain(.4, .3), foot(.7, .75, [.24, .27, .16]), moss(.7), topLight(.3)) });
  if (q < 2) { for (let j = 0; j < (q ? 1 : 3); j++) { const p = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * TAU; p.push([.05 + cos(a) * .122, 1.19 + j * .034 + k * .004, .015 + sin(a) * .122, .021]); } s.add(tube(p, q ? 3 : 4, { cap: false }), 'cloth', { tint: T.rope }); }
    s.add(tube([[.16, 1.2, .06, .02], [.18, 1.0, .1, .02], [.15, .5, .13, .02], [.17, .06, .15, .02], [.1, .03, .19, .02], [-.02, .03, .18, .02], [-.1, .025, .13, .02]].slice(0, q ? 4 : 7), 4), 'cloth', { tint: hue(C.rope, foot(.5, .7, [.3, .3, .2])) }); if (!q) s.add(tuft([-.1, .03, .13], [-1, 0, -.4], 4, .07, .3, .006, rnd), 'cloth', { tint: C.rope }); }
  return s.shade({ reach: .5 });
});
parts.boat = () => lods(q => {
  // A clinker rowing boat that will never float again: sunk to one side, its upper strakes torn, black water to the thwarts.
  const s = new Shape(), rnd = rng(73), rows = [5, 2, 2][q], n = [14, 7, 4][q], L = 4.15;
  const hull = (t, v) => { const z = (t - .5) * L, e = t < .12 ? lerp(.62, 1, smooth(0, .3, t)) : Math.sqrt(max(0, 1 - max(0, (t - .42) / .58) ** 2.4)), e2 = min(e, t < .3 ? lerp(.7, 1, smooth(0, .3, t)) : 1), wide = .7 * e2, sheer = .6 + .2 * (2 * t - 1) ** 2 * (t > .5 ? 1.2 : .5), a = v * Math.PI / 2; return [wide * sin(a) ** .7, sheer * (1 - cos(a) ** 1.25) + .16 * smooth(.75, 1, t) * (1 - v), z + (t > .9 ? .1 * v : 0)]; };
  const tint = hue(C.timber.map(v => v * .95), grain(.4, .5), foot(.3, .75, [.24, .26, .18]), moss(.5), (c, x, y, z) => into(c, [1.25, 1.3, 1.2], .5 * smooth(0, .4, noise(x * 2, y * 7, z * 2.4, 15)) * smooth(.35, .6, y)));
  const lost = (g, r, t) => r === rows - 1 && (g > 0 ? t > .55 && t < .8 : t > .16 && t < .3) || r === rows - 2 && q === 0 && g > 0 && t > .62 && t < .73;
  const inner = (...a) => tint(...a).map(v => v * .6);
  for (const g of [1, -1]) for (let r = 0; r < rows; r++) {
    const out = empty(), back = empty(), top = empty(), v0 = r / rows, v1 = (r + 1) / rows, o = q ? 0 : .022, P = (t, v, w) => { const p = hull(t, v); return [(p[0] + w * v) * g, p[1] - (w ? .012 : 0), p[2]]; }, F = (m, f) => face(m, g > 0 ? f.slice().reverse() : f, [0, 0, 1]);
    for (let k = 0; k < n; k++) {
      const t0 = k / n, t1 = (k + 1) / n; if (lost(g, r, (t0 + t1) / 2)) continue; const f = [P(t0, v0, o), P(t1, v0, o), P(t1, v1, 0), P(t0, v1, 0)], h = [P(t0, v0, -.03), P(t1, v0, -.03), P(t1, v1, -.03), P(t0, v1, -.03)];
      F(out, f); if (v1 > .55) F(back, h.slice().reverse()); if (q < 2 && (r === rows - 1 || lost(g, r + 1, (t0 + t1) / 2))) F(top, [f[3], f[2], h[2], h[3]]);
    }
    for (const m of [out, back]) for (let e = 0; e < m.uv.length / 2; e++) { const b = SEAMS[(r * 3 + (g > 0 ? 2 : 0)) % 9], z = m.p[e * 3 + 2]; m.uv[e * 2] = b + .02 + (e % 4 === 0 || e % 4 === 1 ? (g > 0) === (m === out) ? .19 : 0 : (g > 0) === (m === out) ? 0 : .19); m.uv[e * 2 + 1] = z; }
    s.add(normals(out, 40), 'planks', { tint }); if (back.i.length) s.add(normals(back, 40), 'planks', { tint: inner }); if (top.i.length) s.add(top, 'planks', { tint });
  }
  // Stern board, stem, gunwale, ribs, thwarts.
  { const m = empty(), a = [0, .35, .6, .8, 1].map(v => hull(0, v)), F = [...a.slice(1).reverse().map(p => [p[0], p[1], p[2]]), ...a.map(p => [-p[0], p[1], p[2]])]; face(m, F.slice().reverse()); face(m, F.map(p => [p[0] * .97, p[1], p[2] + .035])); { const f = cross3(sub3(F[1], F[0]), sub3(F[2], F[0])); if (f[2] < 0) { m.n = m.n.map(v => v); } } s.add(m, 'planks', { tint }); }
  if (q < 2) { s.add(beam([0, .1, L / 2 - .1], [0, .95, L / 2 + .02], .06, .09, { rnd }), 'planks', { tint });
    for (const g of [1, -1]) for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n; if (lost(g, rows - 1, (t0 + t1) / 2)) continue; const a = hull(t0, 1), b = hull(t1, 1); s.add(beam([a[0] * g, a[1] + .01, a[2]], [b[0] * g, b[1] + .01, b[2]], .055, .035, { rnd, bottom: false, caps: q ? 0 : 3 }), 'planks', { tint: T.old }); }
    for (const [t, c] of [[.3, 0], [.62, .5]]) { const p = hull(t, .85); s.add(beam([-p[0], .43, p[2]], [p[0] * (1 - c), .43 - c * .2, p[2] + c * .1], .22, .035, { rnd, chew: c ? .12 : 0 }), 'planks', { tint: T.old }); } }
  if (!q) for (const t of [.18, .42, .54, .74]) for (const g of [1, -1]) { const p = [.5, .75, .95].map(v => { const h = hull(t, v); return [(h[0] - .05) * g, h[1], h[2], .022]; }); s.add(tube(p, 4), 'planks', { tint }); }
  const y = .34, m = empty(), w = []; for (let k = 0; k <= n; k++) { const t = k / n; let v = 0; while (v < 1 && hull(t, v)[1] < y) v += .04; const p = hull(t, v); w.push([max(0, p[0] - .02), y, p[2]]); }
  for (let k = 0; k < n; k++) if (w[k][0] > .02 || w[k + 1][0] > .02) face(m, [[w[k + 1][0], y, w[k + 1][2]], [w[k][0], y, w[k][2]], [-w[k][0], y, w[k][2]], [-w[k + 1][0], y, w[k + 1][2]]].filter((p, j, l) => !j || Math.hypot(p[0] - l[j - 1][0], p[2] - l[j - 1][2]) > 1e-3)); s.add(m, 'slate', { tint: [.018, .024, .02] });
  if (!q) { s.add(beam([.1, .36, -.9], [.5, .7, 1.2], .05, .035, { rnd, chew: .05 }), 'planks', { tint: T.old }); s.add(beam([.5, .7, 1.2], [.6, .78, 1.7], .13, .02, { rnd, chew: .06 }), 'planks', { tint: T.old }); }
  s.shade({ reach: .8 }); return lean(s, (x, y2, z) => { const a = -.13, c = cos(a), e = sin(a); return [x * c - y2 * e, max(-.03, x * e + y2 * c + .07 - .03 * z), z]; });
});

/* ---------------------------------------------------------------- houses */
// Openings [middle, width, sill, head] as each wall is seen from outside (u runs to its right). The rows of parts.js
// (hollow()) carry the same numbers in the house's own x and z.
const SOOT = [.1, .095, .09];
// Soot licking up from openings, and damp drawn along a wall's foot, in the wall's own measure.
const sooted = (holes, k = .9, up = 1.5) => (u, v) => { let d = 0; for (const [c, w, a, b] of holes) { const over = (v - b) / up, side = abs(u - c) / (w * (.72 + .3 * max(0, over))); if (over > -.35) d = max(d, smooth(1.15, .55, side) * (over < 0 ? smooth(-.35, 0, over) : smooth(1, .1, over + .25 * noise(u * 2, v * 1.4, 1, 88)))); } return d * k; };
const dab = (c, k) => [lerp(1, c[0], k), lerp(1, c[1], k), lerp(1, c[2], k), 0];
// A casement: its frame, and what is left of its bars (never a whole cross of them).
function casement(s, map, [c, w, a, b], t, q, rnd, { bar = 1, tint = T.old, hang = 0, sill = true, lintel = 'planks' } = {}) {
  if (q === 2) return; const at = (u, v, d) => map(u, v, d), f = .07, z = t / 2 - .13;
  s.add(beam(at(c - w / 2 - .16, b + .08, t / 2 - .09), at(c + w / 2 + .16, b + .08 + (rnd() - .5) * .03, t / 2 - .09), .2, .17, { rnd }), 'planks', { tint: T.timber });
  if (sill) s.add(beam(at(c - w / 2 - .09, a - .02, t / 2 - .02), at(c + w / 2 + .09, a - .02, t / 2 - .02), .22, .08, { rnd }), 'stone', { tint: T.stone });
  if (q) return;
  s.add(beam(at(c - w / 2 + f / 2, a, z), at(c - w / 2 + f / 2, b, z), f, f, { rnd, caps: 0 }), 'planks', { tint }); s.add(beam(at(c + w / 2 - f / 2, a, z), at(c + w / 2 - f / 2, b, z), f, f, { rnd, caps: 0 }), 'planks', { tint }); s.add(beam(at(c - w / 2, b - f / 2, z), at(c + w / 2, b - f / 2, z), f, f, { rnd, caps: 0 }), 'planks', { tint });
  if (bar) s.add(beam(at(c + .03, b, z), at(c + .05, b - (b - a) * (bar === 2 ? .97 : .42), z), .035, .04, { rnd, chew: .09, caps: 2 }), 'planks', { tint });
  if (hang) {                                         // a sash hanging by one hinge
    const hw = w / 2 - .06, hh = b - a - .14, p = at(c + hang * (w / 2 - .03), b - .1, t / 2 + .02), o = at(c + hang * (w / 2 - .03) + hang * .5, b - .1, t / 2 + .32), d = unit(sub3(o, p)), dn = unit([d[0] * .3, -1, d[2] * .3]), P = (i, j) => add3(add3(p, d, i * hw), dn, j * hh);
    for (const [e, g] of [[P(0, 0), P(0, 1)], [P(1, 0), P(1, 1)], [P(0, 0), P(1, 0)], [P(0, 1), P(1, 1)], [P(0, .52), P(.55, .5)]]) s.add(beam(e, g, .045, .04, { rnd }), 'planks', { tint });
  }
}
// Pieces of a thing (slates, bricks) shaken over the ground.
function litter(s, n, rnd, spot, piece) { for (let k = 0; k < n; k++) { const [x, z, y = 0] = spot(k); piece(x, y, z, k); } }
const slateBit = (s, rnd, tint) => (x, y, z) => s.add(beam([x, y + .02, z], [x + (rnd() - .5) * .5, y + .02 + rnd() * .08, z + .2 + rnd() * .16], .2 + rnd() * .08, .016, { rnd, bottom: false, caps: 1, chew: .06 }), 'slate', { tint });

parts.house_a = () => lods(q => {
  const s = new Shape(), rnd = rng(101), W = 8, D = 6.4, H = 3, t = .36, RISE = 2.75, ridge = H + RISE;
  // Half its roof is gone, on the right; the sky falls in there, and there the wall behind has been breached.
  const wear = hue([.78, .98, 1.1], grain(.35, .3), foot(.7, .6, [.22, .23, .17]), moss(.6), streak(.25, [.28, .28, .25]));
  const white = hue(C.plaster, grain(.3, 1.1), grain(.2, .25, 9), foot(1.1, .75, [.42, .42, .3]), streak(.55, [.55, .53, .44]), (c, x, y) => into(c, [.7, .68, .58], .5 * smooth(2.3, 3, y))), pale = hue(C.inplaster, [1.25, 1.25, 1.25], grain(.35, .7), foot(1.2, .8, [.36, .37, .27]), streak(.6, [.4, .4, .33]));
  const core = { layer: 'brick', uv: .55, tint: wear, inner: { layer: 'brick', uv: .55, tint: hue(wear, [1.6, 1.55, 1.45]) } }, patch = (seed, k, lo = .7) => (u, v) => fbm(u * .75 + seed, v * .75, seed * 3.3, seed, 3) + k - .9 * smooth(lo, 0, v) * -1 - .12;
  const whole = (u, v) => v < .9 ? 1 : -1;
  const F = [[0, 1.3, 0, 2.1], [-2.45, .95, .95, 2.05], [2.45, .95, .95, 2.05]], B = [[1.75, .95, .95, 2.05]], roofless = x => smooth(.2, 1.6, x);
  const hurtB = (u, v) => Math.hypot((u + 2.35) / 1.2, (v - 2.75) / 1.35) - 1.05 + .3 * fbm(u * 1.7, v * 1.7, 3, 7, 3);
  const o = { h: H, t, step: .86, q, core, inside: 1.5 };
  const front = wall(s, { ...o, z: D / 2 - t / 2, len: W, holes: F, seed: 2, top: u => H + .02 - .45 * smooth(2.6, 3.6, u) * (1 + noise(u * 3, 1, 1, 4)), coat: { layer: 'wall', tint: white, field: patch(1.7, -.02), far: whole }, lining: { layer: 'wall', tint: pale, field: patch(2.9, .05), far: whole }, col: (u, v) => dab([.5, .47, .4], .6 * sooted(F, .8, 1)(u, v)) });
  const back = wall(s, { ...o, yaw: Math.PI, z: -D / 2 + t / 2, len: W, holes: B, seed: 3, hurt: hurtB, coat: { layer: 'wall', tint: white, field: patch(4.1, .08), far: whole }, lining: { layer: 'wall', tint: pale, field: patch(5.3, 0), far: whole } });
  const gable = (cut = 0) => u => H - .06 + (D / 2 - abs(u)) * RISE / (D / 2) - cut * smooth(-.4, 2.2, u) * (1.1 + .8 * noise(u * 2.2, 0, 0, 6)), DD = D - 2 * t;
  const left = wall(s, { ...o, yaw: -Math.PI / 2, x: -W / 2 + t / 2, len: DD, h: ridge - .1, holes: [[.15, .62, 3.35, 4.25]], seed: 4, ribs: [0], top: gable(), crook: 0, coat: { layer: 'wall', tint: white, field: patch(6.1, .02), far: whole }, lining: { layer: 'wall', tint: pale, field: patch(7.7, .1), far: whole } });
  const right = wall(s, { ...o, yaw: Math.PI / 2, x: W / 2 - t / 2, len: DD, h: ridge - .1, seed: 5, ribs: [0], top: gable(1.5), coat: { layer: 'wall', tint: white, field: patch(8.3, .12), far: whole }, lining: { layer: 'wall', tint: pale, field: patch(9.1, .12), far: whole } });
  // The hearth and its stack stand inside the right gable, soot up the breast.
  const X = W / 2 - t, by = hue([.8, .98, 1.08], grain(.35, .3), foot(.4, .5, [.2, .2, .16]), streak(.3, [.25, .25, .22]), moss(.5));
  const black = hue(SOOT, grain(.5, .4)), stack = (pts, layer, tint, segs) => { for (let k = 0; k < pts.length - 1; k++) { const [x0, x1, z0, z1, y0] = pts[k], [X0, X1, Z0, Z1, y1] = pts[k + 1], m = empty(), a = [[x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y0, z0]], b = [[X0, y1, Z1], [X1, y1, Z1], [X1, y1, Z0], [X0, y1, Z0]], n = segs || 1; for (let j = 0; j < 4; j++) { const l = (j + 1) % 4; for (let i = 0; i < n; i++) face(m, [mix3(a[j], b[j], i / n), mix3(a[l], b[l], i / n), mix3(a[l], b[l], (i + 1) / n), mix3(a[j], b[j], (i + 1) / n)]); } if (k === pts.length - 2) face(m, b); if (layer === 'stone') { m.uv = m.uv.map(v => v * .55); layer = 'brick'; } s.add(m, layer, { tint }); } };
  const zc = .1, bw = .86;
  if (q < 2) {
    for (const g of [1, -1]) { const m = put(chunkBox(.34, 1.2, .72), { at: [X - .36, 0, zc + g * (bw - .17)] }); m.uv = m.uv.map(v => v * .55); s.add(m, 'brick', { tint: by }); }
    s.add(beam([X - .4, 1.29, zc - bw - .06], [X - .4, 1.29, zc + bw + .06], .8, .2, { rnd }), 'planks', { tint: hue(C.timber, grain(.3, .5), (c, x, y, z) => into(c, SOOT, .8 * smooth(.6, .2, abs(z - zc)))) });
    { const m = empty(), a = zc - bw + .34, b = zc + bw - .34; face(m, [[X - .02, 0, a], [X - .02, 0, b], [X - .02, 1.2, b], [X - .02, 1.2, a]]); s.add(m, 'brick', { tint: black }); const f = empty(); face(f, [[X - .85, .05, a - .3], [X - .85, .05, b + .3], [X, .05, b + .3], [X, .05, a - .3]]); s.add(f, 'stone', { tint: hue([.34, .33, .3], (c, x, y, z) => into(c, SOOT, .8 * smooth(.7, .1, Math.hypot(x - X + .3, z - zc)))) }); }
    stack([[X - .74, X, zc - bw, zc + bw, 1.39], [X - .7, X, zc - bw, zc + bw, 2.2], [X - .56, X + .1, zc - .5, zc + .5, 3.2], [X - .5, X + .16, zc - .44, zc + .44, ridge - .35]], 'stone', hue(by, (c, x, y, z) => into(c, SOOT, .8 * smooth(.5, .1, abs(z - zc)) * smooth(2.5, 1.4, y))), q ? 1 : 2);
    if (!q) for (const [x, z, a] of [[X - .5, zc + .1, .3], [X - .35, zc - .2, -.5], [X - .4, zc + .25, 1.2]]) s.add(beam([x, .1, z - .2], [x + sin(a) * .2, .14, z + .22], .08, .07, { rnd, chew: .06 }), 'bark', { tint: C.char });
  }
  stack([[X - .5, X + .22, zc - .44, zc + .44, q === 2 ? 3 : ridge - .4], [X - .48, X + .2, zc - .42, zc + .42, 6.25], [X - .54, X + .26, zc - .48, zc + .48, 6.27], [X - .54, X + .26, zc - .48, zc + .48, 6.42]].slice(q === 2 ? 0 : 0, q === 2 ? 2 : 4), 'brick', hue(C.brick, grain(.4, .4), streak(.4, [.4, .36, .32]), (c, x, y) => into(c, SOOT, .75 * smooth(5.9, 6.5, y)), moss(.5)), q ? 1 : 2);
  if (!q) { litter(s, 7, rnd, k => [X - .5 + (k % 3) * .26, zc - .4 + Math.floor(k / 3) * .36, 6.41], (x, y, z) => s.add(chunk(.24, .085 + rnd() * .1, .2, .2, rnd, 'b'), 'brick', { at: [x + .1, y, z + .06], rot: [0, rnd() * .5, 0], tint: tone(C.brick, .5 + rnd() * .4) })); }
  // Its timbers. The ridge has sunk in the middle; where the slates are gone the rafters show, some snapped.
  const sag = x => -.26 * cos(clamp((x - .4) / 4.4, -1, 1) * Math.PI / 2) ** 2, burnt = hue(T.timber, (c, x) => into(c, SOOT, .55 * smooth(0, 2.4, x)));
  const nr = [10, 5, 8][q], E = .22, run = D / 2 + E, slopeY = z => ridge - abs(z) * RISE / (D / 2);
  for (let k = 0; k < nr; k++) for (const g of [1, -1]) {
    const x = lerp(-3.55, 3.45, k / (nr - 1)) + (rnd() - .5) * .06; if (abs(x - X + .15) < .5 && q === 0 || q === 2 && (k < 4 || k & 1)) continue; const snap = (g > 0 && k === nr - 2) || (g < 0 && k === nr - 3 && !q), z0 = g * run, y0 = slopeY(run) + .0, top = [x, ridge + sag(x) - .06, g * .03], ft = [x, y0 - .02, z0], end = snap ? mix3(ft, top, .5) : top;
    s.add(beam(ft, end, .09, .13, { rnd, seg: q ? 1 : 2, bow: -.05 - rnd() * .04, chew: snap ? .3 : .03, caps: q === 2 ? 0 : snap ? 3 : 1 }), 'planks', { tint: burnt });
    if (snap && !q) s.add(beam([x + .1, 2.5, g * 1.2], [x + .5, .15, g * 1.75], .09, .13, { rnd, chew: .25 }), 'planks', { tint: burnt });
  }
  { const n = [6, 2, 1][q]; for (let k = 0; k < n; k++) { const a = lerp(-3.9, 3.0, k / n), b = lerp(-3.9, 3.0, (k + 1) / n); s.add(beam([a, ridge + sag(a) - .1, 0], [b, ridge + sag(b) - .1, 0], .08, .2, { rnd, caps: k === n - 1 ? 2 : k ? 0 : 1, chew: k === n - 1 ? .3 : 0 }), 'planks', { tint: burnt }); } }
  if (q < 2) for (const x of [-2.75, -1.15, .5, 2.05]) s.add(beam([x, 2.66, -D / 2 + .1], [x, 2.66 - (x > 1 ? .1 : 0), D / 2 - .1], .16, .19, { rnd, seg: q ? 1 : 3, bow: -.05, caps: 0 }), 'planks', { tint: burnt });
  if (!q) for (let k = 0; k < 13; k++) { const g = k & 1 ? 1 : -1, v = .35 + Math.floor(k / 2) * .52, a = lerp(-.4, 1.6, rnd()), b = k % 5 === 2 ? a + 1 : 3.5 - rnd() * .9, z = g * (run - v * .757), y = slopeY(z) + .065; if (abs(z) < .15) continue; s.add(beam([a, y + sag(a) * (1 - abs(z) / run), z], [b, y + sag(b) * (1 - abs(z) / run) - rnd() * .06, z], .045, .028, { rnd, bottom: false, chew: .1, seg: 2, bow: -.03 }), 'planks', { tint: burnt }); }
  // Slates, course over course. field: where they still hold.
  const L = Math.hypot(run, RISE * run / (D / 2)), jag = (u, v, k) => .5 * noise(Math.floor(u / .31) * 1.7, Math.floor(v / .27) * 1.3, k, 13) + 1.3 * fbm(u * .55, v * .55, k, 14, 2), roofTint = hue(C.slate, grain(.35, .3), grain(.25, 1.6, 12), moss(.55, [.5, .6, .36], .2), streak(.2, [.4, .42, .4]));
  const eave = slopeY(run); slope(s, { O: [0, eave + .09, run], V: [0, RISE, -D / 2], N: [0, D / 2, RISE], len: W + .24, rise: L - .02, step: .62, loose: .42, q, tint: roofTint, seed: 3, field: (u, v) => max((u - .55 - .25 * v) * .8 + jag(u, v, 1), .55 - Math.hypot((u + 1.7) / 1.1, (v - 2.3) / .8) + .25 * jag(u, v, 5)) });
  slope(s, { O: [0, eave + .09, -run], V: [0, RISE, D / 2], N: [0, D / 2, -RISE], len: W + .24, rise: L - .02, step: .62, loose: .33, q, tint: roofTint, seed: 4, field: (u, v) => (-u - .1 + .22 * v) * .8 + jag(u, v, 2) });
  if (!q) for (let k = 0; k < 7; k++) { const x = -3.8 + k * .62; if (k === 4) continue; s.add(beam([x, ridge + sag(x) + .1, 0], [x + .56, ridge + sag(x + .56) + .1 + (rnd() - .5) * .04, 0], .26, .07, { rnd, bottom: false }), 'slate', { tint: C.slate.map(v => v * .8) }); }
  // Doors, windows, floors, and what fell.
  F.slice(1).forEach((w, k) => casement(s, front.map, w, t, q, rnd, { bar: k ? 1 : 2, hang: k ? 0 : -1 })); casement(s, back.map, B[0], t, q, rnd, { bar: 1 }); if (!q) casement(s, left.map, [.15, .62, 3.35, 4.25], t, 1, rnd, {});
  if (q < 2) { for (const g of [-1, 1]) s.add(beam([g * .7, 0, D / 2 - .1], [g * .7, 2.16, D / 2 - .1], .13, .18, { rnd, caps: 0 }), 'planks', { tint: T.timber }); s.add(beam([-.95, 2.22, D / 2 - .1], [.98, 2.2, D / 2 - .1], .24, .22, { rnd }), 'planks', { tint: T.timber }); s.add(chunk(1.5, .07, .5, .06, rnd, 'b'), 'stone', { at: [0, 0, D / 2 + .02], tint: T.stone });
    const hinge = [-.68, 0, D / 2 + .02], a = 2.62, dx = cos(a), dz = sin(a), n = q ? 1 : 5; for (let k = 0; k < n; k++) { if (k === 3) continue; const d = (k + .5) / n * 1.14, p = [hinge[0] + dx * d, .07 + d * -.03, hinge[2] + dz * d]; s.add(beam([p[0], p[1] + (k === 4 ? .3 : 0), p[2]], [p[0] + .02, 2.02 - d * .05, p[2] + .02], 1.14 / n - .012, .036, { rnd, roll: a, chew: q ? 0 : .07 }), 'planks', { tint: T.old }); }
    if (!q) for (const y of [.42, 1.62]) s.add(beam([hinge[0], y, hinge[2] + .04], [hinge[0] + dx * 1.1, y - .03, hinge[2] + dz * 1.1 + .04], .03, .12, { rnd }), 'planks', { tint: T.old }); }
  { const e = skin(lines(-X, X, [1.2, 3, 9][q]), lines(-D / 2 + t, D / 2 - t, [1.2, 3, 9][q])), flat = (u, v, w) => [u, w, -v]; s.add(sheetOf(e, flat, .015), 'earth', { tint: [.7, .64, .55] });
    if (q < 2) { const f = skin(lines(-X, X, q ? 1.5 : .9), lines(-D / 2 + t, D / 2 - t, q ? 1.4 : .5), { field: (u, v) => max(.5 * noise(Math.floor(v / .25) * 1.9, u * .7, 1, 19) + .55 * smooth(.2, 3, u) - .42, u > 2.7 ? .3 : -1) }), up = (u, v) => .055 + .012 * noise(u * 1.4, Math.floor(v / .25) * 3, 2, 18), ft = hue(C.timber.map(v => v * .85), grain(.4, .8), (c, x, y, z) => into(c, SOOT, .7 * smooth(.6, 2.6, x)), (c, x, y, z) => into(c, [.4, .42, .3], .5 * smooth(0, .5, fbm(x * .9, 1, z * .9, 24, 2)))); s.add(sheetOf(f, flat, up, { turn: true, hard: 30 }), 'planks', { tint: ft }); if (!q) s.add(rimOf(f, flat, .0, up), 'planks', { tint: ft }); } }
  if (!q) {
    // The loft's boards over the left half, a ladder's stub to it, a partition with its laths bare, a beam come down.
    const loft = skin(lines(-X, -.6, .8), lines(-D / 2 + t, D / 2 - t, .7), { field: (u, v) => max((u + 1.6) * .6 + .55 * noise(Math.floor(v / .25) * 2.1, u * .3, 4, 26), .5 - Math.hypot(u + 2.6, v - 1.6)) }), flat = (u, v, w) => [u, w, -v]; s.add(sheetOf(loft, flat, 2.79, { turn: true }), 'planks', { tint: T.old }); s.add(sheetOf(loft, flat, 2.76, { flip: true, turn: true }), 'planks', { tint: hue(T.timber, [1.5, 1.45, 1.35]) });
    for (const z of [-2.55, -2.05]) s.add(beam([-2.0, .03, z + .1], [-2.75, 2.75, z], .05, .09, { rnd }), 'planks', { tint: T.old }); for (let k = 1; k < 9; k++) if (k !== 4 && k !== 7) { const v = k / 9; s.add(beam([lerp(-2.0, -2.75, v), .03 + v * 2.72, -2.52], [lerp(-2.0, -2.75, v), .03 + v * 2.72 - (k === 6 ? .12 : 0), -2.02], .04, .035, { rnd, caps: 0, bottom: true }), 'planks', { tint: T.old }); }
    const px = 1.05, z0 = -D / 2 + t, z1 = -.72; for (let k = 0; k < 5; k++) { const z = lerp(z0 + .05, z1, k / 4); s.add(beam([px, .04, z], [px + (k === 4 ? .05 : 0), k === 3 ? 1.7 : 2.6, z], .08, .1, { rnd, caps: k === 3 ? 2 : 0, chew: .12 }), 'planks', { tint: T.timber }); }
    for (let k = 0; k < 14; k++) { const y = .16 + k * .178, a = z0, b = y > 1.7 ? z0 + .53 - (k % 3) * .11 : lerp(z0 + .5, z1, k % 7 === 3 ? .55 : .97); s.add(beam([px - .062, y, a], [px - .062, y + (rnd() - .5) * .03, b], .012, .06, { rnd, caps: 2, bottom: false, chew: .12 }), 'planks', { tint: hue([1.5, 1.4, 1.2], grain(.3, .4)) }); }
    const pl = skin(lines(z0, z1, .62), lines(.04, 2.6, .6), { field: (u, v) => fbm(u * 1.1, v * 1.1, 4, 28, 2) * 1.2 + .5 * smooth(1.2, 2.5, v) - .1 - .5 * smooth(-1.4, -2.6, u) }), pm = (u, v, w) => [px - .07 - w, v, u]; s.add(sheetOf(pl, pm, .028), 'wall', { tint: pale }); s.add(rimOf(pl, pm, 0, .028), 'wall', { tint: pale }); s.add(sheetOf(pl, (u, v, w) => [px + .06, v, u], 0, { flip: true, only: (u, v) => v < 1.5 }), 'wall', { tint: pale });
    s.add(beam([3.45, 2.75, -2.35], [1.75, .1, -.65], .17, .2, { rnd, seg: 2, bow: -.06, chew: .22 }), 'planks', { tint: T.char });
    const heap = [[3.1, -2.4], [2.7, -2.65], [3.3, -1.9], [2.3, -2.5], [2.6, -2.1], [1.9, -2.7], [3.2, -1.4]]; heap.forEach(([x, z], k) => s.add(chunk(.34 + rnd() * .25, .2 + rnd() * .22, .3 + rnd() * .2, .3, rnd, 'b'), 'stone', { at: [x, k < 3 ? .0 : -.02, z], rot: [(rnd() - .5) * .5, rnd() * 6, (rnd() - .5) * .5], tint: hue(tone(C.stone, .8 + rnd() * .4), moss(.4)) }));
    [[2.2, -3.55], [2.9, -3.7], [1.7, -3.45], [3.6, -3.5]].forEach(([x, z]) => s.add(chunk(.4 + rnd() * .2, .24 + rnd() * .16, .3 + rnd() * .16, .3, rnd, 'b'), 'stone', { at: [x, -.02, z], rot: [0, rnd() * 6, (rnd() - .5) * .4], tint: hue(C.stone, moss(.7)) }));
    const bit = slateBit(s, rnd, hue(C.slate, moss(.4))); litter(s, 8, rnd, k => k < 5 ? [.6 + rnd() * 2.8, 3.5 + rnd() * .5] : [1.2 + rnd() * 2, -1.6 + rnd() * 3.6, .05], bit);
  }
  // From a way off, the big pieces of that: the loft, the partition, the fallen beam and the heap.
  if (q === 1) {
    const loft = skin(lines(-X, -.6, 1.6), lines(-D / 2 + t, D / 2 - t, 1.4), { field: (u, v) => (u + 1.6) * .6 + .55 * noise(Math.floor(v / .25) * 2.1, u * .3, 4, 26) }), flat = (u, v, w) => [u, w, -v]; s.add(sheetOf(loft, flat, 2.79, { turn: true }), 'planks', { tint: T.old }); s.add(sheetOf(loft, flat, 2.76, { flip: true, turn: true }), 'planks', { tint: hue(T.timber, [1.5, 1.45, 1.35]) });
    const z0 = -D / 2 + t, z1 = -.72, pl = skin(lines(z0, z1, 1), lines(.04, 2.6, .9), { field: (u, v) => fbm(u * 1.1, v * 1.1, 4, 28, 2) * 1.2 + .5 * smooth(1.2, 2.5, v) - .1 - .5 * smooth(-1.4, -2.6, u) }); for (const [x, flip] of [[.95, false], [1.11, true]]) s.add(sheetOf(pl, (u, v, w) => [x, v, u], 0, { flip }), 'wall', { tint: pale });
    for (const z of [z1, z0 + .55]) s.add(beam([1.05, .04, z], [1.05, 2.6, z], .1, .1, { rnd, caps: 0 }), 'planks', { tint: T.timber });
    s.add(beam([3.45, 2.75, -2.35], [1.75, .1, -.65], .17, .2, { rnd, caps: 0 }), 'planks', { tint: T.char });
    for (const [x, z] of [[3.1, -2.4], [2.5, -2.3], [2.2, -3.55], [2.9, -3.7]]) s.add(chunk(.46, .3, .4, .2, rnd, 'b'), 'stone', { at: [x, -.02, z], rot: [0, x * 7, 0], tint: hue(C.stone, moss(.5)) });
  }
  return s.shade({ reach: 3, dark: .46, rays: 56 });
});
// (a plain block standing on y = 0, split once so that damp and shade have somewhere to sit)
function chunkBox(w, h, d) { const m = empty(), x = w / 2, z = d / 2; for (const [a, b] of [[[-x, z], [x, z]], [[x, z], [x, -z]], [[x, -z], [-x, -z]], [[-x, -z], [-x, z]]]) for (let k = 0; k < 2; k++) face(m, [[a[0], h * k / 2, a[1]], [b[0], h * k / 2, b[1]], [b[0], h * (k + 1) / 2, b[1]], [a[0], h * (k + 1) / 2, a[1]]]); face(m, [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]]); return m; }

parts.house_b = () => lods(q => {
  // Two floors of brick under a timber front, burnt from within: no roof, the joists of the upper floor like ribs, soot
  // above every window. What is left of the stair goes up to nothing.
  const s = new Shape(), rnd = rng(211), W = 6.4, D = 8.6, t = .34, DD = D - 2 * t, FL = 3.02, H = 7.2;
  const F = [[0, 1.3, 0, 2.2], [-2.05, .95, .9, 2.15], [2.05, .95, .9, 2.15], [-2.05, .95, 3.95, 5.1], [2.05, .95, 3.95, 5.1]], R = [[-2.1, .95, .9, 2.15], [2.1, .95, .9, 2.15], [-2.1, .95, 3.95, 5.1]], L = [[2.1, .95, .9, 2.15], [-2.1, .95, 3.95, 5.1], [2.1, .95, 3.95, 5.1]], B = [[1.35, 1.1, 0, 2.1], [-1.3, .95, .9, 2.15], [-1.3, .95, 3.95, 5.1]];
  const brick = hue([.78, .68, .6], grain(.45, .5), foot(.9, .6, [.3, .28, .2]), moss(.6), streak(.35, [.34, .3, .26]), bleach(.25, 3.5, 7)), wash = hue([1.3, 1.24, 1.08], grain(.35, .8), foot(1, .8, [.36, .35, .27]), streak(.5, [.4, .38, .32]));
  const core = { layer: 'brick', tint: brick, inner: { layer: 'brick', tint: hue(brick, [1.35, 1.35, 1.35]) } }, stained = (H1, holes, k = 1) => (u, v, side) => dab(SOOT, max(sooted(holes, side < 0 ? .75 : .95, side < 0 ? 1.1 : 1.7)(u, v), side < 0 ? .3 * smooth(2.2, 3.4, v) * k : side === 0 && holes.some(o => abs(u - o[0]) < o[1] / 2 + .01) ? .4 : 0));
  const o = { h: H, t, step: .74, q, core, inside: 2.9 }, rag = (seed, base, f) => u => base + f(u) + .55 * fbm(u * 1.1, seed, 0, seed, 3), limed = (seed, k) => ({ layer: 'wall', tint: wash, field: (u, v) => max(fbm(u * .7, v * .7, seed, seed, 3) + k, v - 5.4) });
  const front = wall(s, { ...o, z: D / 2 - t / 2, len: W, holes: F, seed: 2, top: rag(3, 5.75, u => -1.5 * smooth(.9, 3.2, u) + .25 * smooth(-1, -3, u)), col: stained(H, F), lining: limed(4, .1) });
  const back = wall(s, { ...o, yaw: Math.PI, z: -D / 2 + t / 2, len: W, holes: B, seed: 3, top: rag(5, 5.4, u => 1.75 * smooth(2.6, .1, abs(u - .5)) - 1.2 * smooth(-1.6, -3, u)), col: stained(H, B), lining: limed(6, .06) });
  const right = wall(s, { ...o, yaw: Math.PI / 2, x: W / 2 - t / 2, len: DD, holes: R, seed: 4, top: rag(7, 5.3, u => -2.7 * smooth(-.4, 1.6, u) + 1.4 * smooth(2.6, 3.9, u)), col: stained(H, R), lining: limed(8, .16) });
  const left = wall(s, { ...o, yaw: -Math.PI / 2, x: -W / 2 + t / 2, len: DD, holes: L, seed: 5, top: rag(9, 5.7, u => .35 * sin(u * 1.4)), col: stained(H, L), lining: limed(10, .02) });
  for (const [w, l] of [[front, F], [back, B], [right, R], [left, L]]) l.forEach((h, k) => { if (h[2] > 0) { if (q < 2) s.add(beam(w.map(h[0] - h[1] / 2 - .14, h[3] + .09, t / 2 - .09), w.map(h[0] + h[1] / 2 + .14, h[3] + .08, t / 2 - .09), .2, .19, { rnd, caps: 0 }), 'planks', { tint: T.char }); if (!q) s.add(beam(w.map(h[0] - h[1] / 2 - .08, h[2] - .03, t / 2 - .01), w.map(h[0] + h[1] / 2 + .08, h[2] - .03, t / 2 - .01), .2, .09, { rnd, caps: 0 }), 'stone', { tint: hue(T.stone, [1.3, 1.25, 1.1]) }); if (!q && k % 2) { const g = k % 4 === 1 ? 1 : -1; s.add(beam(w.map(h[0] + g * (h[1] / 2 - .035), h[2], .02), w.map(h[0] + g * (h[1] / 2 - .035), h[3], .02), .07, .07, { rnd, caps: 0 }), 'planks', { tint: T.char }); s.add(beam(w.map(h[0] + g * h[1] / 2, h[3] - .04, .02), w.map(h[0] - g * h[1] * .1, h[3] - .16, .02), .06, .06, { rnd, chew: .15, caps: 2 }), 'planks', { tint: T.char }); } } });
  // The front's timber frame over the ground floor: a beam, studs that end in char, braces (no stud goes through the beam).
  const burnt = hue(T.char, [1.25, 1.2, 1.1]), z = D / 2 + .05; if (q === 2) s.add(beam([-3.26, FL + .05, z], [3.26, FL + .02, z], .16, .26, { rnd, caps: 0 }), 'planks', { tint: burnt }); if (q < 2) { s.add(beam([-3.26, FL + .05, z], [3.26, FL + .02, z], .16, .26, { rnd, seg: q ? 1 : 3, bow: -.03 }), 'planks', { tint: burnt });
    for (const [x, y1, e] of [[-3.1, 5.6, 0], [-1.32, 5.3, .03], [-.05, 5.15, .05], [1.3, 4.7, 0], [3.05, 3.75, -.04]]) s.add(beam([x, FL + .16, z - .02], [x + e, y1, z - .02], .15, .1, { rnd, chew: .22, caps: 2, bottom: true }), 'planks', { tint: burnt });
    for (const [a, b] of [[[-1.2, 3.3], [-.12, 4.85]], [[.05, 4.8], [1.2, 3.3]]]) s.add(beam([a[0], a[1], z - .03], [b[0], b[1], z - .03], .13, .08, { rnd, caps: 0 }), 'planks', { tint: burnt });
    for (const g of [-.74, .74]) s.add(beam([g, 0, D / 2 - .1], [g, 2.25, D / 2 - .1], .13, .22, { rnd, caps: 0 }), 'planks', { tint: burnt }); s.add(beam([-1, 2.32, D / 2 - .1], [1, 2.3, D / 2 - .1], .26, .22, { rnd }), 'planks', { tint: burnt }); s.add(chunk(1.55, .08, .5, .06, rnd, 'b'), 'stone', { at: [0, 0, D / 2 + .05], tint: T.stone }); }
  // Joists of the upper floor, burnt through on the right; some boards still lie on them.
  const n = [11, 5, 0][q]; for (let k = 0; k < n; k++) { const zz = lerp(-D / 2 + .7, D / 2 - .7, k / (n - 1)), cut = [0, 0, 0, .1, .45, .62, .7, .5, .3, 0, 0][q ? k * 2 : k], b = W / 2 - .3, e = lerp(b, -b, cut); s.add(beam([-b, FL, zz], [e, FL - cut * .35 - (cut ? .05 : 0), zz + cut * .1], .1, .2, { rnd, seg: q ? 1 : 2, bow: cut ? 0 : -.09, chew: cut ? .4 : 0, taper: cut ? .7 : 1, caps: cut ? 2 : 0 }), 'planks', { tint: hue(T.char, (c, x) => into(c, [.75, .68, .58], .7 * smooth(e - 1.2, -b, x) * (cut ? 1 : .8))) }); if (!q && cut > .4) s.add(beam([b, FL, zz], [b - .5 * rnd() - .2, FL - .03, zz], .1, .2, { rnd, chew: .3, caps: 2 }), 'planks', { tint: T.char }); }
  if (q < 2) { const f = skin(lines(-D / 2 + t, D / 2 - t, q ? 1.6 : .9), lines(-W / 2 + t, W / 2 - t, q ? 1.4 : .5), { field: (u, v) => max(.45 * noise(u * .4, Math.floor(v / .25) * 1.7, 3, 41) + 1.1 * smooth(-3.1, -1.5, u + v * .35) - .5 , -9) }), up = (u, v, w) => [v, w, u], ft = hue(T.timber, [.9, .88, .85], (c, x, y, zz) => into(c, SOOT, .85 * smooth(-3, -1.2, zz + x * .3))); s.add(sheetOf(f, up, FL + .14, { hard: 30 }), 'planks', { tint: ft }); s.add(sheetOf(f, up, FL + .1, { flip: true }), 'planks', { tint: ft }); if (!q) s.add(rimOf(f, up, FL + .1, FL + .14), 'planks', { tint: ft }); }
  // Its floor of ash and flags, the stair, the great beams that came down, and the heap in the corner.
  { const e = skin(lines(-W / 2 + t, W / 2 - t, [1.4, 3, 9][q]), lines(-D / 2 + t, D / 2 - t, [1.4, 3, 9][q])); s.add(sheetOf(e, (u, v, w) => [u, w, -v], (u, v) => q ? .02 : .02 + .05 * smooth(2.9, 1.6, W / 2 - abs(u) + D / 2 - abs(v)) * (1 + noise(u * 2, v * 2, 1, 6))), 'earth', { tint: hue([.72, .68, .62], grain(.5, .8), (c, x, y, zz) => into(c, [.24, .23, .22], .7 * smooth(-.1, .4, fbm(x * .6, 0, zz * .6, 44, 2)))) }); }
  if (q < 2) {
    const x0 = -W / 2 + t, sw = .9; for (const x of [x0 + .06, x0 + sw]) s.add(beam([x, .02, 1.75], [x, 1.62, -.25], .06, .26, { rnd, chew: .3, caps: 2 }), 'planks', { tint: hue(T.timber, (c, px, y) => into(c, SOOT, .8 * smooth(.6, 1.5, y))) });
    for (let k = 0; k < (q ? 3 : 7); k++) { const j = q ? k * 2 + .5 : k, y = .2 + j * .2, zz = 1.6 - j * .255; s.add(beam([x0 + .05, y, zz], [x0 + sw - (k === 5 ? .35 : 0), y - (k === 5 ? .06 : 0), zz], .27, .04, { rnd, chew: k === 5 ? .2 : 0, caps: 2 }), 'planks', { tint: hue(T.timber, (c, px, yy) => into(c, SOOT, .8 * smooth(.6, 1.5, yy))) }); if (!q && k < 5) s.add(beam([x0 + .05, y - .11, zz + .11], [x0 + sw, y - .11, zz + .11], .02, .18, { rnd, caps: 0 }), 'planks', { tint: hue(T.timber, [.7, .7, .7]) }); }
    if (!q) { s.add(beam([x0 + sw, .2, 1.72], [x0 + sw + .02, 1.25, 1.7], .1, .1, { rnd }), 'planks', { tint: T.timber }); s.add(beam([x0 + sw + .02, 1.18, 1.7], [x0 + sw - .03, 1.72, .72], .06, .08, { rnd, chew: .2, caps: 2 }), 'planks', { tint: T.timber }); for (const k of [1, 2, 4]) s.add(beam([x0 + sw, .32 + k * .2, 1.6 - k * .255], [x0 + sw + (k === 4 ? .14 : 0), 1.05 + k * .13, 1.6 - k * .255], .035, .035, { rnd, caps: 2 }), 'planks', { tint: T.timber });
      s.add(beam([x0 + .06, FL + .02, -2.0], [x0 + .5, FL - .85, -1.35], .06, .24, { rnd, chew: .25 }), 'planks', { tint: T.char }); }
    s.add(beam([-.6, 5.1, -D / 2 + .3], [1.75, .12, -.9], .22, .27, { rnd, seg: q ? 1 : 3, bow: -.08, chew: .3 }), 'planks', { tint: T.char }); s.add(beam([W / 2 - .3, 3.4, .5], [.9, .1, 2.0], .17, .21, { rnd, seg: q ? 1 : 2, bow: -.06, chew: .3 }), 'planks', { tint: T.char }); if (!q) s.add(beam([1.2, .12, 1.0], [2.75, .5, 3.4], .15, .18, { rnd, chew: .3 }), 'planks', { tint: T.char });
    const heap = [[2.3, 3.2, .34], [2.65, 2.6, .3], [1.75, 3.5, .26], [2.6, 3.6, .4], [2.1, 2.55, .2], [1.5, 3.1, .18], [2.75, 1.9, .22], [1.2, 3.6, .16], [2.35, 3.7, .5], [2.85, .9, .2], [-2.5, -3.6, .3], [-2.0, -3.75, .22], [-2.7, -3.0, .2]];
    heap.slice(0, q ? 5 : 13).forEach(([x, zz, h]) => s.add(chunk(h * 1.7 + .1, h, h * 1.4 + .1, .3, rnd, 'b'), 'brick', { at: [x, -.02, zz], rot: [(rnd() - .5) * .5, rnd() * 6, (rnd() - .5) * .5], tint: hue(tone(C.brick, .6 + rnd() * .5), grain(.4, .3)) }));
    if (!q) for (let k = 0; k < 16; k++) { const out = k > 9, x = out ? 3.45 + rnd() * .5 : 1 + rnd() * 1.9, zz = out ? -1.8 + rnd() * 2.4 : 1.2 + rnd() * 2.7; s.add(chunk(.24, .08, .115, .1, rnd, 'b'), 'brick', { at: [x, .01, zz], rot: [(rnd() - .5) * .4, rnd() * 6, (rnd() - .5) * .4], tint: tone(C.brick, .6 + rnd() * .7) }); }
    // Loose bricks along the broken tops.
    if (!q) for (const w of [front, back, right, left]) w.cut.forEach(([u, v], k) => { if (k % 2 && rnd() < .8) { const [x, y, zz] = w.map(u, v, (rnd() - .5) * .12), a = w === right || w === left ? Math.PI / 2 : 0; s.add(chunk(.25, .085 + (rnd() < .4 ? .085 : 0), .3, .12, rnd, 'b'), 'brick', { at: [x, y - .03, zz], rot: [(rnd() - .5) * .2, a + (rnd() - .5) * .5, (rnd() - .5) * .2], tint: hue(tone(C.brick, .6 + rnd() * .5), moss(.6)) }); } });
  }
  return s.shade({ reach: 3, dark: .46, rays: 56 });
});
// Dead ivy on a wall, w metres from its middle: stems [where it rises, how high], each throwing thin side shoots.
function creeper(s, { map, on }, w, stems, rnd) {
  const tint = hue([.95, .85, .72], grain(.3, .3), foot(.3, .4)), g = Math.sign(w), line = (u, v, du, dv, n, r) => { const p = []; for (let k = 0; k <= n; k++) { if (!on(u, max(.01, v))) break; p.push([...map(u, v, w + g * rnd() * .025), lerp(r, r * .3, k / n)]); u += du * (.6 + rnd() * .8) + (rnd() - .5) * .16; v += dv * (.7 + rnd() * .6); } if (p.length > 1) s.add(tube(p, 3, { cap: false }), 'bark', { tint }); };
  for (const [u, h] of stems) { let a = u; for (let k = 0; k < 3; k++) { const lean = (k - 1) * .13 + (rnd() - .5) * .1, top = h * (.65 + rnd() * .4); line(a + (k - 1) * .06, 0, lean, top / 5, 5, .026 - k * .004); for (let j = 1; j < 5; j++) line(a + (k - 1) * .06 + lean * j, top * j / 5, (rnd() < .5 ? -1 : 1) * (.12 + rnd() * .1), .1 + rnd() * .1, 2, .012); } }
}
parts.house_c = () => lods(q => {
  // What a shell leaves: the back wall with the sky in its window, half a side, a stump, and a doorway standing alone.
  const s = new Shape(), rnd = rng(307), t = .34, core = { layer: 'brick', uv: .5, tint: hue(q === 2 ? [1, 1.2, 1.3] : [.76, .96, 1.08], grain(.4, .35), foot(.8, .6, [.24, .25, .18]), moss(.8), streak(.35, [.3, .3, .27])) }, white = hue(C.plaster, grain(.35, .9), foot(1.2, .8, [.4, .4, .3]), streak(.6, [.5, .48, .4]), moss(.4));
  const coat = (seed, k) => ({ layer: 'wall', tint: white, field: (u, v) => 1.25 * fbm(u * .8 + seed, v * .8, seed, seed, 4) + k + .9 * smooth(.8, 0, v), far: () => 1 }), rag = (seed, f) => u => f(u) + .45 * fbm(u * 1.2, seed, 0, seed, 3), o = { t, step: .64, q, core, through: true }, inside = (seed, k) => ({ ...coat(seed, k), tint: hue(white, [.9, .92, .86]) });
  const B = [[-1.7, 1, .95, 2.1], [2.1, 1, .95, 2.1]], D = [[1.1, 1.15, 0, 2.1]];
  const back = wall(s, { ...o, yaw: Math.PI, z: -3.3, len: 9, h: 3.5, holes: B, seed: 2, top: rag(3, u => 2.95 + .45 * smooth(-2.6, -1.4, u) * smooth(.4, -.8, u) - 1.9 * smooth(3.1, 4.4, u) - .95 * smooth(-3.3, -4.4, u) - .75 * smooth(-.4, .5, u) * smooth(1.6, .9, u)), coat: coat(4, .04), lining: inside(5, .02) });
  const left = wall(s, { ...o, yaw: -Math.PI / 2, x: -4.33, len: 6.7, h: 2.8, seed: 3, top: rag(6, u => 2.3 - 1.75 * smooth(-1.6, 2.4, u) + .5 * smooth(2.6, 3.3, u)), coat: coat(7, .1), lining: inside(8, .02) });
  const stump = wall(s, { ...o, z: 3.3, x: -3.15, len: 2.7, h: 1.8, seed: 4, top: rag(9, u => 1.35 - 1.0 * smooth(-.1, 1.35, u)), coat: coat(10, .15), lining: inside(11, .1) });
  const gate = wall(s, { ...o, z: 3.3, x: 1.1, len: 2.9, h: 3.3, holes: [[0, 1.15, 0, 2.1]], seed: 5, step: .7, top: rag(12, u => 3.0 - 1.35 * smooth(.62, 1.4, u) - .5 * smooth(-.8, -1.4, u)), coat: coat(13, .1), lining: inside(14, .08), bulge: .02 }); void D;
  // Dressed stones round the doorway and at the broken ends: long and short, as masons set them.
  if (q < 2) { const st = () => hue(tone(C.stone, 1.1 + rnd() * .5), grain(.3, .3), foot(.5, .5, [.3, .31, .22]), moss(.6)), m = q ? 2 : 5; for (const g of [-1, 1]) for (let k = 0; k < m; k++) { const h = 2.1 / m, w = k & 1 ? .22 : .36; s.add(chunk(w, h - .015, t + .07, .04, rnd, ''), 'stone', { at: [1.1 + g * (.575 - .03 + w / 2), k * h, 3.3], tint: st() }); }
    s.add(chunk(1.75, .3, t + .09, .05, rnd), 'stone', { at: [1.1, 2.1, 3.3], rot: [0, 0, .015], tint: st() }); s.add(chunk(1.3, .09, .55, .06, rnd, 'b'), 'stone', { at: [1.1, 0, 3.36], tint: T.stone });
    B.forEach((h, k) => casement(s, back.map, h, t, q, rnd, { bar: k ? 0 : 1, tint: T.old }));
    if (!q) { s.add(beam([.62, 0, 3.2], [.62, 2.1, 3.2], .09, .1, { rnd, caps: 0 }), 'planks', { tint: T.old }); for (let k = 0; k < 3; k++) s.add(beam([.72 + k * .02, .1 + k * .05, 3.12 - k * .24], [.7, [1.1, .7, 1.45][k], 3.1 - k * .24], .035, .22, { rnd, chew: .22, caps: 2 }), 'planks', { tint: T.old }); s.add(beam([.7, .35, 3.2], [.72, .37, 2.5], .1, .03, { rnd }), 'planks', { tint: T.old }); } }
  // The right side is only its footings; stones have rolled everywhere; one rafter leans where it fell.
  const e = skin(lines(-4.15, 4.2, [1.5, 3, 9][q]), lines(-3.1, 3.1, [1.5, 3, 9][q]), { field: q ? null : (u, v) => u - 3.6 - noise(v, 0, 0, 3) * .5 }); s.add(sheetOf(e, (u, v, w) => [u, w, -v], (u, v) => q ? .02 : .025 + .03 * noise(u * 1.5, v * 1.5, 0, 5)), 'earth', { tint: hue([.8, .74, .62], grain(.5, .7), moss(.5)) });
  const far = [[4.3, -2.6, .46], [4.25, -1.9, .36], [4.35, -.9, .24], [4.2, .3, .3], [4.35, 1.5, .22], [4.3, 2.7, .3], [3.6, 3.35, .34], [-1.4, 3.4, .3], [-.9, 2.9, .2], [3.4, -2.5, .34], [2.9, -2.8, .26], [3.7, -2.0, .24], [-3.7, 1.6, .3], [-3.5, 2.3, .22], [-4.75, 1.9, .3], [-4.9, .9, .22], [.2, -2.8, .24], [2.6, 3.9, .24], [3.1, 2.7, .3], [-2.3, 2.6, .18], [4.7, .9, .18], [2.2, -1.9, .16]];
  far.slice(0, [22, 9, 4][q]).forEach(([x, z, h]) => s.add(chunk(h * 1.7, h, h * 1.35, .3, rnd, 'b'), 'stone', { at: [x, -.03, z], rot: [(rnd() - .5) * .4, rnd() * 6, (rnd() - .5) * .4], tint: hue(tone(C.stone, .85 + rnd() * .5), grain(.4, .3), foot(.2, .5), moss(.8)) }));
  if (q < 2) { s.add(beam([-4.05, 2.35, -.9], [-1.5, .1, 1.1], .14, .17, { rnd, seg: q ? 1 : 3, bow: -.1, chew: .2 }), 'planks', { tint: T.old }); s.add(beam([-3.9, 1.9, -2.2], [-2.1, .08, -.1], .11, .13, { rnd, chew: .2 }), 'planks', { tint: T.old }); s.add(beam([.6, .08, -1.5], [2.9, .14, -.4], .14, .16, { rnd, chew: .25 }), 'planks', { tint: T.old }); }
  if (!q) { for (const w of [back, left, stump, gate]) w.cut.forEach(([u, v], k) => { if (k % 2 && rnd() < .7) { const [x, y, z] = w.map(u, v, (rnd() - .5) * .05), a = w === left ? Math.PI / 2 : 0; s.add(chunk(.24 + rnd() * .16, .14 + rnd() * .08, .33, .25, rnd, 'b'), 'stone', { at: [x, y - .09, z], rot: [0, a + (rnd() - .5) * .3, (rnd() - .5) * .3], tint: hue(tone(C.stone, .6 + rnd() * .4), grain(.4, .3), moss(.8)) }); } });
    creeper(s, back, t / 2 + .035, [[-3.3, 2.6], [-.3, 2.3], [.5, 2.0]], rnd); creeper(s, back, -t / 2 - .035, [[2.9, 2.2], [-3.9, 1.9]], rnd); creeper(s, gate, t / 2 + .035, [[-1.05, 2.5]], rnd);
    const bit = slateBit(s, rnd, hue(C.slate, moss(.5))); litter(s, 10, rnd, () => [-3 + rnd() * 6, -2.4 + rnd() * 4.6, .02], bit); }
  return s.shade({ reach: 2.2, dark: .34, rays: 56 });
});

/* ---------------------------------------------------------------- the farm's tall things */
parts.barn = () => lods(q => {
  const s = new Shape(), rnd = rng(401), W = 10, D = 15, H = 5, RISE = 3.5, ridge = H + RISE, X = W / 2 - .06, Z = D / 2 - .06, roofY = x => ridge - abs(x) * RISE / (W / 2);
  const wood = hue(C.timber, grain(.35, .7), foot(1, .6), streak(.3)), weather = k => hue(tone(C.old, k), grain(.35, .9), streak(.55, [.5, .5, .44]), foot(1.1, .75, [.34, .34, .24]), bleach(.35, 2.5, 6), moss(.4));
  // Its open side: the big door toward +z, and a hole in the left wall wide enough to slip out of.
  const door = 2, high = 3.9, hole = [-1.5, 1.5, 2.4], gap = (side, a, y) => side === 'l' && abs(a - hole[0]) < hole[1] / 2 && y < hole[2];
  if (q < 2) {
    const bents = [-7.3, -3.65, 0, 3.65, 7.3]; bents.forEach((z, k) => {
      if (q && k % 2) return;
      for (const g of [1, -1]) { s.add(beam([g * 4.78, 0, z], [g * 4.78, H, z], .24, .24, { rnd, caps: 0 }), 'planks', { tint: wood }); if (k && k < 4 || k === 0) s.add(beam([g * 4.7, 3.7, z], [g * 3.55, H - .12, z], .13, .16, { rnd, caps: 0 }), 'planks', { tint: wood });
        s.add(beam([g * 4.95, H - .05, z], [g * .06, ridge - .3, z], .16, .22, { rnd, seg: q ? 1 : 2, bow: -.08, caps: 0 }), 'planks', { tint: wood }); }
      if (k < 4 || q) s.add(beam([-4.9, H - .02, z], [4.9, H - .02 - (k === 3 ? .12 : 0), z], .22, .28, { rnd, seg: q ? 1 : 3, bow: -.1, caps: 0 }), 'planks', { tint: wood });
      if (k === 1 || k === 2) s.add(beam([0, H + .1, z], [0, ridge - .3, z], .18, .18, { rnd, caps: 0 }), 'planks', { tint: wood });
    });
    for (const g of [1, -1]) { s.add(beam([g * 4.85, H + .02, -Z], [g * 4.85, H - .02, Z], .22, .2, { rnd, seg: q ? 1 : 3, bow: -.05, caps: 0 }), 'planks', { tint: wood }); s.add(beam([g * 2.45, roofY(2.45) - .28, -Z], [g * 2.45, roofY(2.45) - .28, Z], .16, .2, { rnd, seg: q ? 1 : 3, bow: -.12, caps: 0 }), 'planks', { tint: wood });
      if (!q) for (const y of [1.15, 2.95]) { const l = g < 0 ? [[-Z, hole[0] - hole[1] / 2 + (y > 2 ? .5 : .1)], [hole[0] + hole[1] / 2 - .12, Z]] : [[-Z, Z]]; for (const [a, b] of l) s.add(beam([g * 4.84, y, a], [g * 4.84, y, b], .1, .16, { rnd, caps: g < 0 ? 3 : 0, chew: g < 0 ? .1 : 0 }), 'planks', { tint: wood }); }
      s.add(beam([g * 2.13, 0, Z - .06], [g * 2.13, 4.05, Z - .06], .22, .22, { rnd, caps: 0 }), 'planks', { tint: wood }); }
    s.add(beam([-2.4, 4.06, Z - .06], [2.4, 4.0, Z - .06], .22, .28, { rnd, seg: q ? 1 : 2, bow: -.05 }), 'planks', { tint: wood }); s.add(beam([0, ridge - .16, -Z], [0, ridge - .16, Z], .14, .24, { rnd, seg: q ? 1 : 4, bow: -.22 }), 'planks', { tint: wood });
    if (!q) for (const y of [1.15, 2.95, 5.05]) s.add(beam([-4.8, y, -Z + .1], [4.8, y, -Z + .1], .1, .16, { rnd, caps: 0 }), 'planks', { tint: wood });
    // Boards. Where the weather got in, some are gone, some broken off, some hang by a nail.
    const core = { layer: 'planks', tint: hue(weather(.95), [.94, .94, .94]) }, gableTop = x => roofY(x) - .1, o = { h: ridge, t: .1, q, step: 1.5, core, bulge: 0, inside: 2.5, ribs: [0], crook: 0 }; if (q) { wall(s, { ...o, z: Z, len: W, holes: [[0, 4, 0, high]], top: gableTop }); wall(s, { ...o, yaw: Math.PI, z: -Z, len: W, top: gableTop }); }
    const wide = q ? .94 : .3, wallOf = (side, len, at, top) => { const n = Math.round(len / wide), w = len / n; for (let k = 0; k < n; k++) {
      const a = -len / 2 + (k + .5) * w, r = rnd(), r2 = rnd(), r3 = rnd(), r4 = rnd(), bad = noise(a * .5, 1, 0, side.charCodeAt(0)) + (r - .5) * .9; let y0 = r2 * .1, y1 = top(a) - .02 + r3 * .05, off = 0, chew = q ? 0 : .08;
      if (gap(side, a, 1)) { y0 = hole[2] + (r4 - .5) * .5; chew = .3; } else if (side === 'f' && abs(a) < door) { y0 = high; } else if (!q) { if (bad > .62) continue; if (bad > .5) { if (r4 < .5) y1 = lerp(1.4, 3.6, r3); else y0 = lerp(1.3, 3.1, r3); chew = .35; } else if (bad > .43) off = (r4 - .5) * .28; } else if (bad > .8 && y1 > 3) y1 -= 1.3 * r4;
      if (y1 - y0 < .25) continue; const [p, m] = [at(a, y0), at(a + off, y1)]; s.add(beam(p, m, w - (q ? .02 : .012 + r4 * .022), q ? .05 : .03, { rnd, roll: side === 'l' || side === 'r' ? Math.PI / 2 : 0, chew, caps: q ? 0 : y1 < top(a) - .3 ? 3 : 1, seg: 1 }), 'planks', { tint: weather(.72 + r3 * .55) }); } };
    wallOf('l', D, (a, y) => [-W / 2 + .02 + (y > 1 ? 0 : .01), y, a], () => H); wallOf('r', D, (a, y) => [W / 2 - .02, y, a], () => H); if (!q) wallOf('b', W, (a, y) => [a, y, -D / 2 + .02], gableTop); if (!q) wallOf('f', W, (a, y) => [a, y, D / 2 - .02], gableTop);
    // The rafters and what they still carry.
    const n = q ? 5 : 13; for (let k = 0; k < n; k++) for (const g of [1, -1]) { const z = lerp(-Z + .15, Z - .1, k / (n - 1)), cut = !q && (g > 0 && k === 8 || g < 0 && k === 4), a = [g * 5.28, roofY(5.28) + .04, z], b = [g * .03, ridge + .0 - .2 * cos(z / D * Math.PI), z + (rnd() - .5) * .08]; s.add(beam(a, cut ? mix3(a, b, .45) : b, .09, .13, { rnd, seg: q ? 1 : 2, bow: -.07, chew: cut ? .4 : 0, caps: 1 }), 'planks', { tint: wood }); }
    if (!q) for (let k = 0; k < 13; k++) { const g = k % 3 ? 1 : -1, x = .5 + (k * .77 % 4.6), c = rnd() * 9 - 2, l = 1.2 + rnd() * 2.6; s.add(beam([g * x, roofY(x) + .14 - .1 * (1 - x / 5), c - l / 2], [g * x, roofY(x) + .12 - rnd() * .1, min(Z, c + l / 2)], .05, .03, { rnd, bottom: false, chew: .12 }), 'planks', { tint: wood }); }
  } else {
    const core = { layer: 'planks', tint: hue(weather(.92), [.92, .92, .92]) }, o = { h: ridge, t: .1, q, step: 1.5, core, bulge: 0, inside: 2.5, ribs: [0] }; wall(s, { ...o, z: Z, len: W, holes: [[0, 4, 0, high]], top: u => roofY(u) - .1 }); wall(s, { ...o, yaw: Math.PI, z: -Z, len: W, top: u => roofY(u) - .1 }); for (const g of [1, -1]) wall(s, { ...o, yaw: g * Math.PI / 2, x: g * X, len: D, h: H, ribs: [], holes: g < 0 ? [[hole[0], 1.5, 0, 2.4]] : [] });
    for (const z of [6.6, 4.4, 2.2, 0]) for (const g of [1, -1]) if (z > 2 || g > 0) s.add(beam([g * 5.2, roofY(5.2) + .04, z], [0, ridge - .15, z], .13, .15, { rnd, caps: 0, bottom: false }), 'planks', { tint: wood }); s.add(beam([0, ridge - .25, -1], [0, ridge - .16, Z], .14, .24, { rnd, caps: 0 }), 'planks', { tint: wood });
  }
  const run = W / 2 + .32, eave = roofY(run) + .13, L = Math.hypot(run, run * RISE / (W / 2)), shingle = hue(C.shingle, grain(.4, .35), grain(.35, 2.2, 12), moss(.6, [.52, .56, .32], .2), streak(.3, [.36, .34, .3])), torn = (u, v, k) => .45 * noise(Math.floor(u / .4) * 1.7, Math.floor(v / .3) * 1.3, k, 13) + 1.5 * fbm(u * .3, v * .42, k, 14, 3);
  const dip = (x, y, z) => [x, y - .2 * cos(clamp(z / D, -.5, .5) * Math.PI) * smooth(5, 0, abs(x)), z], r2 = new Shape();
  slope(r2, { O: [run, eave, 0], V: [-W / 2, RISE, 0], N: [RISE, W / 2, 0], len: D + .5, rise: L - .02, rows: 6, step: q === 2 ? 1.3 : 1.05, loose: .35, q, layer: 'slate', tint: shingle, seed: 3, field: (u, v) => max((-u - 2.2 + .5 * v) * .42 + torn(u, v, 1), .9 - Math.hypot((u - 4.6) / 1.2, (v - 3.6) / .9)) });
  slope(r2, { O: [-run, eave, 0], V: [W / 2, RISE, 0], N: [-RISE, W / 2, 0], len: D + .5, rise: L - .02, rows: 6, step: q === 2 ? 1.3 : 1.05, loose: .35, q, layer: 'slate', tint: shingle, seed: 4, field: (u, v) => (u - 1.6 - .3 * v) * .42 + torn(u, v, 6) - .1 }); s.join(lean(r2, dip));
  // Inside: trodden earth and straw, a loft with old hay, a stall, a hook on its rope.
  { const e = skin(lines(-X + .1, X - .1, [1.3, 3, 10][q]), lines(-Z + .1, Z - .1, [1.5, 4, 15][q])); s.add(sheetOf(e, (u, v, w) => [u, w, -v], (u, v) => q ? .015 : .02 + .05 * smooth(1.2, 0, W / 2 - abs(u)) * (1 + noise(u * 2, v * 2, 1, 6))), 'earth', { tint: hue([.95, .85, .66], grain(.5, .9), (c, x, y, z) => into(c, [1.5, 1.35, .9], .6 * smooth(0, .5, fbm(x * .5, 0, z * .5, 71, 3)))) }); }
  if (q < 2) {
    const zb = -Z + .1, zf = -3.0, ly = 2.92; for (const g of [1, -1]) s.add(beam([g * 1.95, 0, zf - .1], [g * 1.95, ly - .1, zf - .1], .2, .2, { rnd, caps: 0 }), 'planks', { tint: wood }); s.add(beam([-4.8, ly - .2, zf - .1], [4.8, ly - .2, zf - .1], .2, .24, { rnd, caps: 0, seg: q ? 1 : 2, bow: -.06 }), 'planks', { tint: wood });
    if (!q) for (let k = 0; k < 8; k++) { const x = -4.3 + k * 1.23; s.add(beam([x, ly - .02, zb], [x, ly - .04, zf + .12 + rnd() * .2], .1, .16, { rnd, caps: 2 }), 'planks', { tint: wood }); }
    const f = skin(lines(-4.8, 4.8, q ? 2.4 : 1.2), lines(3.0, 7.3, q ? 2.2 : .72), { field: (u, v) => max(.35 * noise(Math.floor(u / .25) * 1.9, v * .3, 1, 81) + .8 * smooth(3.7, 2.7, v) - .5, .8 - Math.hypot(u + 3.1, (v - 5.2) * .8)) }), m2 = (u, v, w) => [u, w, -v]; s.add(sheetOf(f, m2, ly + .1, { hard: 30 }), 'planks', { tint: wood }); s.add(sheetOf(f, m2, ly + .06, { flip: true }), 'planks', { tint: hue(wood, [1.3, 1.3, 1.25]) }); if (!q) s.add(rimOf(f, m2, ly + .06, ly + .1), 'planks', { tint: wood });
    const hay = (cx, cz, y, a, b, h, seed) => { const m = facing(drape((u, v) => { const t = u * TAU, d = v, w = 1 + .22 * noise(cos(t) * 1.6, seed, sin(t) * 1.6, 12); return [cx + sin(t) * d * a * w, y + h * smooth(1.02, .15, d) * (1 + .3 * noise(sin(t) * d * 2, seed, cos(t) * d * 2, 9)), cz + cos(t) * d * b * w]; }, q ? 7 : 12, q ? 2 : 4, { double: false }), () => [0, 1, 0]); for (let k = 0; k < m.p.length; k += 3) { m.uv[k / 3 * 2] = m.p[k]; m.uv[k / 3 * 2 + 1] = m.p[k + 2] + m.p[k + 1] * .7; }
      s.add(m, 'straw', { tint: hue(C.hay, grain(.4, .6), topLight(.3)) }); if (!q) for (let k = 0; k < 9; k++) { const t = rnd() * TAU, d = .4 + rnd() * .6; s.add(tuft([cx + sin(t) * a * d, y + h * smooth(1.02, .15, d) + .02, cz + cos(t) * b * d], [sin(t), .5, cos(t)], 4, .4, .5, .016, rnd, .9), 'straw', { tint: tone(C.hay, .8 + rnd() * .6) }); } };
    hay(2.4, -5.4, ly + .1, 2.1, 1.5, 1.35, 1); hay(-3.6, 5.6, 0, 1.15, 1.3, .8, 2); if (!q) { hay(3.9, -5.9, 0, 1.0, 1.2, .6, 3); s.add(tuft([1.1, ly + .1, zf + .15], [0, -.8, .6], 10, .5, .4, .016, rnd, .9), 'straw', { tint: C.hay, sway: .2 }); s.add(tuft([2.9, ly + .1, zf + .1], [0, -.8, .6], 8, .45, .4, .016, rnd, .9), 'straw', { tint: C.hay, sway: .2 }); }
    for (const x of [-3.55, -3.0]) s.add(beam([x, .02, -2.0], [x, 3.5, zf + .1], .06, .09, { rnd }), 'planks', { tint: wood }); if (!q) for (let k = 1; k < 10; k++) if (k !== 3 && k !== 7) { const v = k / 10; s.add(beam([-3.58, 3.5 * v, lerp(-2.0, zf + .1, v)], [-2.96, 3.5 * v - (k === 6 ? .1 : 0), lerp(-2.0, zf + .1, v)], .045, .04, { rnd, caps: 0 }), 'planks', { tint: wood }); }
    const st = q ? 1 : 5; for (let k = 0; k < st; k++) if (k !== 3) s.add(beam([3.0, .2 + k * .26, -2.9], [3.0, .2 + k * .26 - (k === 4 ? .1 : 0), k === 4 ? -.9 : .55], q ? 1.0 : .24, .04, { rnd, roll: Math.PI / 2, chew: q ? 0 : .12 }), 'planks', { tint: wood }); for (const z of [-1.2, .5]) s.add(beam([3.07, 0, z], [3.07, 1.5, z], .12, .12, { rnd, caps: 2 }), 'planks', { tint: wood });
    if (!q) { s.add(tube([[.4, 4.86, 0, .02], [.43, 3.7, .02, .02], [.4, 2.75, .03, .02]], 4, { cap: false }), 'cloth', { tint: C.rope, sway: (x, y) => .25 * smooth(4.8, 2.7, y) }); s.add(tube([[.4, 2.78, .03, .016], [.4, 2.62, .03, .018], [.47, 2.5, .03, .018], [.42, 2.4, .03, .016], [.32, 2.46, .03, .01]], 5), 'iron', { tint: T.iron, sway: .25 }); }
    // One leaf of the door is folded back against the front, the other has come off and leans beside the opening.
    const leaf = (o, d, up, len, n) => { const nn = unit(cross3(d, up)); for (let k = 0; k < n; k++) { if (!q && k === 4) continue; const w = len / n, a = add3(o, d, (k + .5) * w), h = q ? 3.8 : 3.8 - rnd() * .12 - (k === 2 ? .9 : 0); s.add(beam(add3(a, up, q ? 0 : rnd() * .06), add3(a, up, h), w - .015, .04, { rnd, roll: Math.atan2(d[2], d[0]) + (d[0] < 0 ? Math.PI : 0), chew: q ? 0 : .1 }), 'planks', { tint: weather(.8 + rnd() * .4) }); }
      const P = (u, v) => add3(add3(add3(o, d, u), up, v), nn, .05); if (!q) for (const [a, b] of [[P(.05, .5), P(len - .05, .5)], [P(.05, 3.2), P(len - .05, 3.15)], [P(.15, .62), P(len - .2, 3.05)]]) s.add(beam(a, b, .05, .16, { rnd }), 'planks', { tint: wood }); };
    leaf([-2.08, .06, Z + .16], unit([-1, 0, .07]), unit([.015, 1, 0]), 1.95, q ? 1 : 7); leaf([4.35, .02, Z + .62], unit([-1, .02, .06]), unit([.05, 1, -.13]), 1.95, q ? 1 : 7);
  }
  return s.shade({ reach: 3.4, dark: .5, rays: 48 });
});
parts.chimney = () => lods(q => {
  // The house burnt down round it. Its hearth looks at the sky; a second hearth hangs where the upper room was.
  const s = new Shape(), rnd = rng(503), hw = y => lerp(lerp(.8, .5, smooth(2.35, 3.15, y)), .43, smooth(3.3, 6.4, y)), hd = y => lerp(lerp(.56, .38, smooth(2.35, 3.15, y)), .35, smooth(3.3, 6.4, y)), off = y => .1 * smooth(2.5, 6.4, y), F = [[0, .92, .12, 1.12], [.02, .4, 3.55, 4.05]];
  const holes = q === 2 ? F.slice(0, 1) : F, brick = hue([.8, .68, .6], grain(.45, .35), foot(.6, .6, [.28, .27, .2]), moss(.7), streak(.35, [.36, .32, .28]), (c, x, y, z, nx, ny, nz) => { if (nz > .5) into(c, SOOT, max(.9 * smooth(.75, .2, abs(x)) * smooth(.9, 1.2, y) * smooth(2.6, 1.3, y), .85 * smooth(.35, .12, abs(x - .05)) * smooth(3.7, 4.0, y) * smooth(5, 4.1, y))); into(c, SOOT, .6 * smooth(5.7, 6.4, y)); });
  const H = q ? 6.25 : 6.35, g = [.42, .9, 3][q], vs = (h = []) => lines(0, H, [.5, 1.1, 9][q], [2.35, 3.15, ...h]), ragged = side => u => H - .15 + .5 * noise(u * 2.6 + side * 3, side, 0, 7);
  for (let j = 0; j < 4; j++) {
    const a = j * Math.PI / 2, wide = j % 2 ? hd : hw, deep = j % 2 ? hw : hd, map = (u, v, w) => { const x = u * wide(v), d = deep(v) + w, lx = cos(a) * x + sin(a) * d, lz = -sin(a) * x + cos(a) * d; return [lx + off(v), v, lz - .05 + .02 * noise(lx * 3, v * 2, lz * 3, 9)]; };
    const mine = j ? [] : holes, w0 = mine.flatMap(h => [(h[0] - h[1] / 2) / hw(h[2]), (h[0] + h[1] / 2) / hw(h[2])]), inH = (u, v) => mine.some(h => abs(u * hw(h[2]) - h[0]) < h[1] / 2 && v > h[2] && v < h[3]);
    const k = skin(lines(-1, 1, g / .6, w0), vs(mine.flatMap(h => [h[2], h[3]])), { drop: q === 2 ? undefined : inH, field: q ? null : (u, v) => v - ragged(j)(u) }), m = sheetOf(k, map, 0, { only: q === 2 ? (u, v) => !inH(u, v) : null }); for (let e = 0; e < m.uv.length; e += 2) m.uv[e] *= .75; s.add(m, 'brick', { tint: brick });
    if (q === 2 && !j) s.add(sheetOf(k, map, 0, { only: inH }), 'brick', { tint: SOOT });
    if (q < 2) s.add(rimOf(k, map, -.4, 0, { only: (p, r) => p[1] + r[1] > .3 && inH((p[0] + r[0]) / 2, (p[1] + r[1]) / 2 + 1e-3) || inH((p[0] + r[0]) / 2, (p[1] + r[1]) / 2 - 1e-3) || inH((p[0] + r[0]) / 2 + 1e-3, (p[1] + r[1]) / 2) || inH((p[0] + r[0]) / 2 - 1e-3, (p[1] + r[1]) / 2) }), 'brick', { tint: hue(SOOT, [1.6, 1.5, 1.4], grain(.5, .3)) });
    if (q < 2 && !j) for (const h of holes) { const b = empty(), z = -.4; face(b, [map((h[0] - h[1] / 2) / hw(h[2]) , h[2], z), map((h[0] + h[1] / 2) / hw(h[2]), h[2], z), map((h[0] + h[1] / 2) / hw(h[2]), h[3], z), map((h[0] - h[1] / 2) / hw(h[2]), h[3], z)]); s.add(b, 'brick', { tint: SOOT }); }
    if (q < 2 && j === 0 || q === 2 && j === 0) { const y = q ? H : H - .4, c = empty(); face(c, [map(-1, y, 0), map(1, y, 0), map(1, y, -2 * hd(y)), map(-1, y, -2 * hd(y))]); s.add(c, 'brick', { tint: SOOT }); }
    if (!q) k.cut.forEach(([u, v]) => { const [x, y, z] = map(u, v, -.07); s.add(chunk(.23, .085 + (rnd() < .4 ? .085 : 0), .15, .12, rnd, 'b'), 'brick', { at: [x, y - .03, z], rot: [0, a + (rnd() - .5) * .5, (rnd() - .5) * .2], tint: tone(C.brick, .4 + rnd() * .5) }); });
  }
  if (q < 2) {
    s.add(beam([-.84, 1.24, .53], [.86, 1.2, .53], .2, .2, { rnd, seg: q ? 1 : 2, bow: -.02, chew: .05 }), 'planks', { tint: T.char }); s.add(chunk(1.5, .1, .62, .08, rnd, 'b'), 'stone', { at: [0, 0, .62], tint: hue([.5, .5, .46], (c, x) => into(c, SOOT, .7 * smooth(.6, .1, abs(x)))) });
    s.add(chunk(1.24, .1, .92, .06, rnd), 'stone', { at: [.05, 3.1, -.05], tint: hue(T.stone, [1.2, 1.2, 1.1]) });
    if (!q) { s.add(beam([-.62, 3.42, .4], [.66, 3.4, .4], .1, .07, { rnd }), 'stone', { tint: T.stone });
      // Stubs of the walls it stood in, toothed where they tore away.
      for (const [x, y, w, z] of [[-.86, 0, .3, -.32], [-.85, .34, .24, -.32], [-.87, .68, .34, -.32], [-.85, 1.02, .2, -.32], [-.86, 1.36, .28, -.32], [.88, 0, .36, -.32], [.87, .34, .22, -.32], [.86, .68, .26, -.32]]) s.add(chunk(w, .345, .3, .06, rnd, 'b'), 'brick', { at: [x, y, z], tint: hue(tone([.8, .68, .6], .8 + rnd() * .3), moss(.7)) });
      s.add(tube([[-.36, .95, .28, .014], [-.36, 1.0, .5, .014], [-.1, .98, .56, .012]], 4), 'iron', { tint: T.iron }); s.add(tube([[-.12, .98, .555, .008], [-.12, .62, .555, .008]], 3, { cap: false }), 'iron', { tint: T.iron }); s.add(lathe([[0, 0], [.1, .01], [.135, .1], [.115, .2], [.13, .22], [.118, .22], [.1, .19], [0, .05]], 8), 'iron', { at: [-.12, .42, .555], tint: [.3, .3, .3] }); }
    for (const [x, z, r] of [[1.0, .35, .2], [-.95, .3, .18], [.75, .75, .14], [-1.05, -.3, .16], [.3, 1.0, .1], [-.5, .9, .12]].slice(0, q ? 2 : 6)) s.add(chunk(r * 1.8, r, r * 1.3, .28, rnd, 'b'), 'brick', { at: [x, -.02, z], rot: [(rnd() - .5) * .4, rnd() * 6, (rnd() - .5) * .4], tint: hue(tone(C.brick, .55 + rnd() * .5), moss(.5)) });
  }
  return s.shade({ reach: 1.6 });
});
parts.windpump = () => lods(q => {
  const s = new Shape(), rnd = rng(601), H = 11.2, half = y => lerp(1.3, .2, y / H), bend = y => .28 * smooth(3, 11, y) ** 1.6, P = (gx, gz, y) => [gx * half(y) + bend(y), y, gz * half(y) - bend(y) * .3];
  const rust = hue([.62, .56, .52], grain(.5, .5), (c, x, y, z) => into(c, [.9, .62, .46], .6 * smooth(0, .5, noise(x * 2, y * .8, z * 2, 6))), foot(1, .5)), corner = [[1, 1], [-1, 1], [-1, -1], [1, -1]], bar = (a, b, r, seg = 3) => s.add(tube([[...a, r], [...b, r]], seg, { cap: false, tile: .5 }), 'iron', { tint: rust });
  const thick = [1, 1.15, 1.7][q]; for (const [x, z] of corner) { const n = [4, 2, 1][q]; for (let k = 0; k < n; k++) bar(P(x, z, H * k / n), P(x, z, H * (k + 1) / n), .036 * thick, q ? 3 : 4); }
  // Girts, and one brace a bay on each side, running to and fro: no crossed bracing on this plain. The lowest bay is open: one walks through.
  const ys = [0, 2.3, 4.4, 6.3, 8.0, 9.5, 10.8]; ys.forEach((y, k) => { if (!k || q === 2 && k % 3) return; corner.forEach(([x, z], j) => { const [X, Z] = corner[(j + 1) % 4]; if (!q && k === 3 && j === 1) return; bar(P(x, z, y), P(X, Z, y), .02 * thick); }); });
  if (q < 2) for (let k = 1; k < 6; k++) corner.forEach(([x, z], j) => { if (q && k % 2 || !q && (k === 1 && j === 0)) return; const [X, Z] = corner[(j + 1) % 4], f = (k + j) % 2; bar(f ? P(X, Z, ys[k]) : P(x, z, ys[k]), f ? P(x, z, ys[k + 1]) : P(X, Z, ys[k + 1]), .014 * thick); }); else corner.forEach(([x, z], j) => { const [X, Z] = corner[(j + 1) % 4]; bar(P(x, z, j % 2 ? 0 : 5.5), P(X, Z, j % 2 ? 6 : 10.8), .022); });
  if (q < 2) { const y = 10.3, n = q ? 2 : 6; for (let k = 0; k < n; k++) { if (!q && k === 4) continue; const u = (k + .5) / n * 1.5 - .75; s.add(beam([bend(y) - .75, y, u - bend(y) * .3], [bend(y) + (k === 1 ? .4 : .75), y - (k === 5 ? .08 : 0), u - bend(y) * .3], 1.5 / n - .02, .035, { rnd, chew: q ? 0 : .08 }), 'planks', { tint: T.old }); } bar([bend(9) + .02, .7, 0], [bend(10.8), 11.4, -.1], .016);
    if (!q) for (let k = 0; k < 16; k++) { const y0 = .5 + k * .6, a = P(1, 1, y0), b = P(1, -1, y0), c = [lerp(a[0], b[0], .1), y0, lerp(a[2], b[2], .1)], d = [lerp(a[0], b[0], .1), y0, lerp(a[2], b[2], .1) - .3]; if (k === 6 || k === 11) continue; s.add(tube([[...c, .012], [...d, .012]], 3, { cap: false }), 'iron', { tint: rust }); } }
  // The head has slewed and nods; the rotor is buckled, a third of its sails torn out; the tail hangs.
  const head = new Shape(), add = (m, l, tint) => head.add(m, l, { tint }); if (q < 2) { add(put(lathe([[0, -.3], [.1, -.3], [.13, -.1], [.13, .22], [.07, .3], [.05, .44], [0, .44]], q ? 5 : 8), { rot: [Math.PI / 2, 0, 0] }), 'iron', rust); }
  const N = q === 2 ? 9 : 18, R = 1.86, r0 = .52, lost = k => q === 2 ? k === 3 || k === 4 : [5, 6, 7, 8, 12, 16].includes(k), warp1 = (a, d) => .28 * smooth(.6, 2, d) * max(0, cos(a - 2.1)) + .05 * sin(a * 3) * d, at = (a, d, w = 0) => [sin(a) * d, cos(a) * d, .5 - warp1(a, d) + w], blade = hue([.95, .9, .84], grain(.45, .5), (c, x, y) => into(c, [.7, .46, .36], .6 * smooth(-.1, .5, noise(x * 2.2, y * 2.2, 1, 4))));
  for (let k = 0; k < N; k++) { if (lost(k)) continue; const a = k / N * TAU, w = TAU / N * .4, tilt = .15, bent = k === 9 ? .35 : k === 1 ? .22 : 0, m = empty(), f = [at(a - w * .75, r0, tilt * .5), at(a + w * .75, r0, -tilt * .5), at(a + w, R, -tilt + bent), at(a - w, R, tilt + bent)]; face(m, f, [sin(a), cos(a), 0]); face(m, f.slice().reverse(), [sin(a), cos(a), 0]); add(m, 'iron', blade); }
  if (q < 2) { for (const [d, r] of [[r0 + .1, .014], [R * .78, .014]]) { const p = [], n = q ? 9 : 20; if (q && d < 1) continue; for (let k = 0; k <= n; k++) { const a = (k / n * .86 + .47) * TAU; p.push([...at(a, d, -.03), r]); } add(tube(p, 3, { cap: false }), 'iron', rust); } for (let k = 0; k < (q ? 3 : 6); k++) { const a = (k + .5) / (q ? 3 : 6) * TAU + .3; add(tube([[0, 0, .42, .018], [...at(a, R * .78, -.03), .014]], 3, { cap: false }), 'iron', rust); } }
  // (its tail: a long vane on a boom, bent down)
  add(tube([[0, .05, -.2, .032 * thick], [.04, .0, -1.2, .028 * thick], [.12, -.22, -1.9, .024 * thick]], q === 2 ? 3 : 4, { cap: false }), 'iron', rust); { const pts = [[-1.05, .1], [-1.0, .34], [-1.55, .46], [-1.98, .4], [-1.9, .05], [-2.02, -.42], [-1.5, -.34]], Y = z => z > -1.2 ? 0 : (z + 1.2) * .3, m = empty(), f = (q ? [pts[0], pts[2], pts[3], pts[5], pts[6]] : pts).map(([z, y]) => [.06 + (z + 1) * -.09, y + Y(z), z]); face(m, f); face(m, f.slice().reverse()); add(m, 'iron', blade); }
  s.join(head, { at: [bend(H) + .02, H + .42, -bend(H) * .3], rot: [.1, .42, .07] }); bar([bend(H), H - .4, -bend(H) * .3], [bend(H) + .02, H + .4, -bend(H) * .3], .06 * thick, q === 2 ? 3 : 6);
  // At its foot the pump and a round stone trough.
  if (q < 2) { const o = q ? 8 : 12; s.add(lathe([[.56, 0], [.58, .5], [.55, .56], [.44, .56], [.42, .3], [0, .3]], o), 'stone', { at: [0, 0, 0], tint: T.stone }); s.add(put(lathe([[0, 0], [.42, 0]].reverse(), o), { at: [0, .34, 0] }), 'slate', { tint: [.02, .026, .022] }); s.add(lathe([[.07, 0], [.07, .9], [.1, .92], [.1, 1.0], [.05, 1.05], [0, 1.12]], q ? 5 : 8), 'iron', { at: [.02, .3, -.2], tint: rust }); s.add(tube([[.02, 1.1, -.2, .035], [.02, 1.12, .05, .035], [.02, .98, .14, .035]], q ? 4 : 6), 'iron', { tint: rust }); for (const [x, z] of corner) s.add(chunk(.36, .16, .36, .12, rnd, 'b'), 'stone', { at: [x * 1.3, 0, z * 1.3], tint: T.stone }); }
  else s.add(lathe([[.56, 0], [.56, .54], [0, .5]], 5), 'stone', { tint: hue(T.stone, [.8, .8, .8]) });
  return s.shade({ reach: 1.2 });
});
parts.silo = () => lods(q => {
  // A tall wooden silo in iron bands: staves sprung, its cap half fallen in, a ladder that begins too high.
  const s = new Shape(), rnd = rng(701), R = 2.36, H = 10.4, seg = [26, 14, 8][q], C2 = TAU * R, foot1 = .7;
  const tilt = (x, y, z) => [x + .22 * smooth(1, 13, y) ** 1.3 * (y / 13), y, z - .08 * (y / 13)], bulge = (a, v) => .05 * noise(cos(a) * 2, v * .5, sin(a) * 2, 5) + .05 * sin(clamp((v - foot1) / H) * Math.PI), round = (u, v, w) => { const a = u / R, r = R + w + bulge(a, v); return [sin(a) * r, v, cos(a) * r]; };
  const stave = hue(C.old, grain(.4, .8), streak(.6, [.42, .42, .36]), foot(2.4, .6, [.4, .4, .28]), (c, x, y, z) => { const k = .74 + .5 * noise(Math.floor(Math.atan2(x, z) * 9) * 1.7, 0, 0, 3) ; into(c, c.map(v => v * k), .8); }, moss(.4)), dents = [[2.4, 8.0, .8, 1.7], [-3.6, 5.2, .55, 1.3], [5.6, 2.9, .5, 1.0], [-1.2, 9.9, .7, 1.0]];
  const f = (u, v) => max(...dents.map(([a, b, w, h]) => 1 - Math.hypot((u - a) / w, (v - b) / h) + .5 * noise(Math.floor(u / .25) * 1.7, v * .7, 1, 9)), v - foot1 - H - .1 + 1.6 * max(0, 1 - abs((((u / R - 1.1 + Math.PI * 3) % TAU) - Math.PI) / 1.1)) * max(0, .4 + noise(u * 1.3, 0, 0, 14)));
  const k = skin(lines(-C2 / 2, C2 / 2, C2 / seg), lines(foot1, foot1 + H + .06, [1.1, 2.1, 4][q]), { field: f, crook: .2 }), far = q === 2;
  s.add(sheetOf(k, round, 0, { hard: 60 }), 'planks', { tint: stave }); s.add(sheetOf(k, round, -.09, { flip: true, hard: 60, only: far ? (u, v) => v > 8 : null }), 'planks', { tint: hue(stave, [.8, .8, .76]) }); if (!far) s.add(rimOf(k, round, -.09, 0, { only: (p, r) => p[1] + r[1] > 2 * foot1 + .02 && !(abs(abs(p[0]) - C2 / 2) < .01 && abs(abs(r[0]) - C2 / 2) < .01) }), 'planks', { tint: stave });
  s.add(lathe(far ? [[2.5, 0], [2.46, .76], [2.3, .8]] : [[2.5, 0], [2.5, .3], [2.47, .72], [2.42, .8], [2.24, .8], [2.22, .5]], seg), 'brick', { tint: hue([.7, .84, .92], grain(.4, .4), foot(.6, .6, [.28, .29, .2]), moss(.7)) }); if (!far) s.add(lathe([[0, .72], [2.3, .7]].reverse(), 8), 'earth', { tint: [.4, .37, .3] });
  // Its bands: some have slipped, one has burst and hangs.
  const bands = [1.0, 2.1, 3.4, 4.7, 6.1, 7.5, 9.0, 10.5]; if (!far) bands.forEach((y, b) => { if (q && b % 2) return; const slip = b === 3 ? .16 : b === 6 ? -.12 : 0, n = q ? 14 : 26, m = empty(), from = b === 4 ? 4 : 0, P = (j, w, dy) => { const u = j / n * C2 - C2 / 2, v = y + slip * sin(u / R + b) + dy; return round(u, v, w); }; for (let j = from; j < n; j++) { const w = q ? .045 : .028; face(m, [P(j, w, -.045), P(j + 1, w, -.045), P(j + 1, w, .045), P(j, w, .045)]); if (!q) face(m, [P(j, w, .045), P(j + 1, w, .045), P(j + 1, -.01, .05), P(j, -.01, .05)]); } s.add(normals(m, 50), 'iron', { tint: T.iron });
    if (from && !q) { const a = P(from, .03, 0); s.add(tube([[...a, .02], [a[0] * 1.03 - .1, a[1] - .5, a[2] * 1.05, .02], [a[0] * 1.02, a[1] - 1.5, a[2] * 1.03, .02]], 3), 'iron', { tint: T.iron }); } });
  // The cap: a cone of boards on rafters, stove in on one side.
  const e = foot1 + H, peak = 12.85, rr = R + .22, sl = Math.hypot(rr, peak - e), cone = (u, v, w) => { const a = u, d = rr * (1 - v), sagY = -.1 * v * (1 - v) * 4 * (1 + sin(a * 2)); return [sin(a) * (d + w * .7), e - .12 + (peak - e) * v + w * .7 + sagY, cos(a) * (d + w * .7)]; }, gone = (a, v) => .95 - Math.hypot((((a - 1.1 + Math.PI * 3) % TAU) - Math.PI) / 1.25, (v - .55) / .62) + .35 * noise(Math.floor(a / .24) * 1.9, v * 2, 1, 23);
  const cs = skin(lines(-Math.PI, Math.PI, TAU / [22, 12, 8][q]), [0, .3, .62, .97].filter((v, j) => q < 2 || j !== 1), { field: gone, crook: .12 }), roof = hue(C.shingle, grain(.4, .4), moss(.6, [.5, .56, .34], .2), streak(.3)), uvs = m => { for (let j = 0; j < m.p.length / 3; j++) { m.uv[j * 2] = Math.atan2(m.p[j * 3], m.p[j * 3 + 2]) * 2; m.uv[j * 2 + 1] = m.p[j * 3 + 1] * sl / (peak - e); } return m; };
  s.add(uvs(sheetOf(cs, cone, .04, { hard: 40 })), 'slate', { tint: roof }); s.add(uvs(sheetOf(cs, cone, -.01, { flip: true, hard: 40 })), 'planks', { tint: hue(C.timber, [.8, .8, .8]) }); if (!far) s.add(rimOf(cs, cone, -.01, .04), 'planks', { tint: roof });
  const n = [12, 6, 0][q]; for (let j = 0; j < n; j++) { const a = j / n * TAU, snap = !q && (j === 2 || j === 3), A = cone(a, 0, -.06), B = cone(a, snap ? .4 : .96, -.08); s.add(beam(A, B, .08, .12, { rnd, chew: snap ? .3 : 0, caps: snap ? 2 : 0 }), 'planks', { tint: T.timber }); }
  if (!far) { // hatches one over the other, a ladder beside them that starts at three metres
    for (const y of q ? [1.2, 7.4] : [1.2, 4.3, 7.4]) { const M = (u, v, w) => round(u, v, w); s.add(beam(M(-.32, y + .4, .05), M(.32, y + .4, .05), .06, .84, { rnd }), 'planks', { tint: hue(T.timber, [.7, .68, .64]) }); if (!q) for (const d of [.18, .62]) s.add(beam(M(-.42, y + d, .1), M(.4, y + d - .02, .1), .03, .06, { rnd }), 'iron', { tint: T.iron }); }
    for (const u of [.62, 1.02]) s.add(beam(round(u, 3.1 + (u > 1 ? .5 : 0), .12), round(u, 11.0, .12), .05, .05, { rnd }), 'planks', { tint: T.old }); if (!q) for (let j = 0; j < 21; j++) if (j % 7 !== 4) s.add(beam(round(.62, 3.4 + j * .36, .12), round(1.02, 3.4 + j * .36 - (j % 5 === 3 ? .06 : 0), .12), .035, .035, { rnd, caps: 0 }), 'planks', { tint: T.old });
    for (const [x, z, a, l] of [[1.6, 2.6, .3, 1.9], [2.7, 1.2, 1.4, 1.5], [-2.4, 1.9, 2.4, 1.3]].slice(0, q ? 1 : 3)) s.add(beam([x - cos(a) * l / 2, .03, z - sin(a) * l / 2], [x + cos(a) * l / 2, .07, z + sin(a) * l / 2], .24, .04, { rnd, chew: .15, roll: (rnd() - .5) * .2 }), 'planks', { tint: hue(T.old, moss(.7)) }); }
  s.shade({ reach: 2.4, dark: .34 }); return lean(s, tilt);
});

await build(parts);
