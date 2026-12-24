// The Hollow: the Dry Harbour of Helion. Quays with nothing below them, ships lying on their sides, chains as thick as a man.
//   /home/user/helion-tools/build harbour [name ...]        names may end in *
//
// How a ship is made. hullForm() turns a few curves (sheer, keel, plan, two cross sections) into a surface at(t, v): t runs
// from the stern (0) to the bow (1), v along the ribs from the keel (0) to the rail (1). Planks (strakes), ribs (frames),
// decks and rails all hang on that surface, in the ship's own space: x along her, y up, z across. A field, gone(t, v, side),
// says where the sea has taken the planks; it is the same at every level of detail, so a hole stays where it is. Then the
// ship is rolled over, sunk into the ground and given what the sea floor gives: a bank of salt, coral, bleaching.
// What is solid stands in public/helion/parts-harbour.js: keep the two in step.
// No mast here carries a yard, no brace crosses another: nothing may read as a cross.
import { Shape, box, lathe, cylinder, tube, sheet as kitSheet, face, extrude, carve, S, rng, noise, fbm, warp, split, normals, put, thin, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, PI, sqrt, hypot, floor, round } = Math;
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => add(a, b, -1), mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[min(l, v.length - 1)], span = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => lerp(a, b, k / n));
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const k of ['p', 'n', 'uv']) for (const v of q[k]) m[k].push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
// Where a point goes when its ship is moved (as kit's put does it).
const moved = (p, o) => put({ p: [...p], n: [0, 1, 0], uv: [0, 0], i: [] }, o).p;
const turned = (n, o) => unit(sub(moved(n, { rot: o.rot }), [0, 0, 0]));

/* ---------------------------------------------------------------- colours */
const TAR = [.72, .72, .74], LIME = [1.98, 1.92, 1.76], OLD = [1.3, 1.24, 1.12], GREY = [1.05, 1, .92], IVORY = [1, .97, .9], SALT = [1.12, 1.1, 1.07], GILT = [1.1, 1, .85], RUST = [1.15, .95, .8];
// The years, over a whole finished shape, in the world's own space: a crust at the foot, streaks down upright faces, tops
// bleached, a slow unevenness everywhere, so that no two planks have one colour.
function age(s, { foot = 1, crust = .55, streak = .3, top = .22, patch = .22, seed = 3, size = 1 } = {}) {
  for (const [layer, g] of s.groups) {
    if (layer === 'salt' || layer === 'coral') continue; const pale = layer === 'marble' || layer === 'bone' || layer === 'plaster' || layer === 'glyph';
    for (let v = 0; v < g.p.length / 3; v++) {
      const x = g.p[v * 3], y = g.p[v * 3 + 1], z = g.p[v * 3 + 2], ny = g.n[v * 3 + 1]; let k = 1 + fbm(x / (2.2 * size), y / (1.6 * size), z / (2.2 * size), seed, 3) * patch * 2;
      k *= 1 - streak * smooth(.05, .55, noise(x * 1.9 / size, y * .16, z * 1.9 / size, seed + 5)) * (1 - abs(ny)); k *= 1 + top * max(0, ny);
      const f = crust * smooth(foot, 0, y + noise(x * .9, 0, z * .9, seed + 8) * foot * .6), to = pale ? [.8, .76, .7] : [1.75, 1.72, 1.66];
      for (let j = 0; j < 3; j++) g.c[v * 4 + j] = lerp(g.c[v * 4 + j] * k, to[j] * (pale ? g.c[v * 4 + j] : 1), f);
    }
  }
  return s;
}

/* ---------------------------------------------------------------- timber */
const SEAMS = [0, .25, .489, .7, .917, 1.128, 1.328, 1.556, 1.772, 2];     // where the joints of the board texture run, metres
// Four corners as a face that looks toward `out`, each with its place in the texture.
function quad(m, a, b, c, d, out, uv) {
  let f = cross(sub(b, a), sub(c, a)); if (hypot(...f) < 1e-9) f = cross(sub(c, a), sub(d, a)); const o = m.p.length / 3, n = dot(f, out) < 0 ? mul(unit(f), -1) : unit(f);
  [a, b, c, d].forEach((p, k) => { m.p.push(p[0], p[1], p[2]); m.n.push(...n); m.uv.push(...uv[k]); }); dot(f, out) < 0 ? m.i.push(o, o + 2, o + 1, o, o + 3, o + 2) : m.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
}
// A squared timber along points, w wide and d deep, `outs` the way its depth looks at each point (one vector, or one a point).
// Its grain runs along it. ends: how far each end is splintered. back: false leaves out the side that lies against a plank.
function timber(points, w, d, outs = [0, 1, 0], { back = true, ends = [0, 0], taper = 1, caps = true, seam = 3, soft = false, m = blank() } = {}) {
  const n = points.length, ring = [], many = Array.isArray(outs[0]), u0 = SEAMS[seam] + .015, room = SEAMS[seam + 1] - SEAMS[seam] - .03; let run = 0; const runs = [0];
  const r = rng(seam * 7 + round(points[0][0] * 31 + points[0][1] * 17 + 900));
  for (let k = 0; k < n; k++) {
    const p = points[k], T = unit(sub(points[min(n - 1, k + 1)], points[max(0, k - 1)])); let N = many ? outs[k] : outs; if (abs(dot(N, T)) > .97) N = abs(T[1]) > .9 ? [0, 0, 1] : [0, 1, 0]; N = unit(add(N, T, -dot(N, T))); const B = cross(T, N), q = lerp(1, taper, k / (n - 1));
    ring.push([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([b, e]) => { let c = add(add(p, B, b * w / 2 * q), N, e * d / 2 * q); if (k === 0 && ends[0]) c = add(c, T, r() * ends[0]); if (k === n - 1 && ends[1]) c = add(c, T, -r() * ends[1]); return c; }));
    if (k) { run += hypot(...sub(p, points[k - 1])); runs.push(run); }
  }
  for (let k = 0; k + 1 < n; k++) for (let j = back ? 0 : 1; j < 4; j++) {
    const a = ring[k], b = ring[k + 1], e = (j + 1) % 4, mid = mul(add(add(a[j], a[e]), add(b[j], b[e])), .25), out = sub(mid, mul(add(points[k], points[k + 1]), .5)), wd = min(j % 2 ? d : w, room);
    quad(m, a[j], a[e], b[e], b[j], out, [[u0, runs[k]], [u0 + wd, runs[k]], [u0 + wd, runs[k + 1]], [u0, runs[k + 1]]]);
  }
  if (caps) for (const k of [0, n - 1]) { const a = ring[k], T = sub(points[k], points[k ? k - 1 : 1]); quad(m, a[0], a[1], a[2], a[3], T, [[0, 0], [w, 0], [w, d], [0, d]].map(q => [u0 + q[0] * .5, q[1] * .5])); }
  return soft ? normals(m, 50) : m;
}
const beam = (a, b, w, d, o) => timber([a, b], w, d, o?.up || [0, 1, 0], o);
// A round pole: points [x, y, z, r]; the grain of 'planks' runs along it. A broken end is drawn to a splinter.
const pole = (pts, seg = 7, o) => tube(pts, seg, { tile: 2, cap: true, ...o });

/* ---------------------------------------------------------------- the ship's surface */
const catmull = (P, u) => { const n = P.length - 1, x = clamp(u) * n, k = min(n - 1, floor(x)), t = x - k, a = P[max(0, k - 1)], b = P[k], c = P[k + 1], d = P[min(n, k + 2)]; return [0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)); };
// beam(t): half her breadth; sheer(t), keel(t): heights; full(t): 1 the middle section, 0 the end one; stern(h), bow(h): the
// profile of her two posts, x at a share h of the height; mid, end: sections [[share of half breadth, share of height], ...].
function hullForm({ beam, sheer, keel, full, stern, bow, mid, end }) {
  const N = 30, made = new Map();
  const section = t => {
    const id = round(t * 4096); let s = made.get(id); if (s) return s; t = id / 4096;
    const f = full(t), b = beam(t), y0 = keel(t), y1 = sheer(t), pts = [], run = [0];
    for (let k = 0; k <= N; k++) { const a = catmull(mid, k / N), e = catmull(end, k / N), h = lerp(e[1], a[1], f); pts.push([lerp(stern(h), bow(h), t), lerp(y0, y1, h), max(.02, lerp(e[0], a[0], f) * b)]); if (k) run.push(run[k - 1] + hypot(pts[k][1] - pts[k - 1][1], pts[k][2] - pts[k - 1][2])); }
    made.set(id, s = { pts, run, girth: run[N] }); return s;
  };
  const at = (t, v) => { const s = section(t), g = clamp(v) * s.girth; let k = 0; while (k < N - 1 && s.run[k + 1] < g) k++; return mix3(s.pts[k], s.pts[k + 1], (g - s.run[k]) / (s.run[k + 1] - s.run[k] || 1)); };
  const normal = (t, v) => { const e = .02, a = at(max(0, t - e), v), b = at(min(1, t + e), v), c = at(t, max(0, v - .05)), d = at(t, min(1, v + .05)), n = unit(cross(sub(b, a), sub(d, c))); return n[2] < 0 ? mul(n, -1) : n; };
  // The share of the girth at which she is `y` high; half her breadth there.
  const vAt = (t, y) => { const s = section(t); let k = 0; while (k < N - 1 && s.pts[k + 1][1] < y) k++; return clamp(lerp(s.run[k], s.run[k + 1], clamp((y - s.pts[k][1]) / (s.pts[k + 1][1] - s.pts[k][1] || 1))) / s.girth); };
  return { at, normal, vAt, girth: t => section(t).girth, side: (p, g) => [p[0], p[1], p[2] * g] };
}
// Planks. rows of them between v0 and v1 on both sides, n stations long; gone(t, v, g): the sea has it; skin(v, g, inside) ->
// { layer, tint }. Every plank lies over the one below (lap), has its thickness where it shows, breaks off crooked, and a few
// have sprung from the ribs at their ends (spring: metres).
function strakes(s, H, { l = 0, rows, n, v0 = 0, v1 = 1, from = 0, to = 1, thick = .08, lap = .035, gone = () => false, skin, seed = 1, spring = .3, sides = [1, -1], inner = true, laps = l < 1, least = .014, fine = by(l, 96, 48, 24) }) {
  const dv = (v1 - v0) / rows;
  for (const g of sides) for (let r = 0; r < rows; r++) {
    const a = v0 + dv * r, b = a + dv, vm = (a + b) / 2, runs = [], rnd = rng(seed * 97 + r * 13 + (g > 0 ? 7 : 0)); let at = -1;
    for (let k = 0; k <= fine; k++) { const here = k < fine && !gone(lerp(from, to, (k + .5) / fine), vm, g); if (here && at < 0) at = k; if (!here && at >= 0) { runs.push([at, k]); at = -1; } }
    for (const [k0, k1] of runs) {
      const t0 = lerp(from, to, k0 / fine), t1 = lerp(from, to, k1 / fine); if (t1 - t0 < least) continue;
      const ts = [t0]; for (let k = Math.ceil(t0 * n); k <= t1 * n; k++) { const t = k / n; if (t > t0 + .3 / n && t < t1 - .3 / n) ts.push(t); } ts.push(t1);
      const cut = [k0 > 0, k1 < fine], loose = cut.map(c => c && l < 2 && rnd() < .5 ? rnd.range(.4, 1) * spring : 0), jag = () => l < 2 ? (rnd() - .5) * .018 : 0, tone = rnd.range(.8, 1.16);
      const st = ts.map((t, k) => {
        const e = k === 0 && cut[0] || k === ts.length - 1 && cut[1], N = H.normal(t, vm), tl = clamp(t + (e ? jag() : 0)), tu = clamp(t + (e ? jag() : 0)), off = loose[0] * smooth(t0 + .13, t0, t) ** 2 + loose[1] * smooth(t1 - .13, t1, t) ** 2;
        const p = H.at(tl, a), q = H.at(tu, b), w = o => (pt, j) => H.side(add(pt, N, o + off * (1 + j * .3)), g);
        return { t, N: H.side(N, g), A: w(lap)(p, 1), B: w(0)(q, 0), a: w(-thick)(p, 1), b: w(-thick)(q, 0), x: (p[0] + q[0]) / 2 };
      });
      const G = H.girth((t0 + t1) / 2), seam = r * 2 % 8, out = blank(), back = blank(), edge = blank(), look = skin(vm, g, false), lin = skin(vm, g, true), wood = look.layer === 'planks';
      const uv = (layer, x, up) => layer === 'planks' ? [lerp(SEAMS[seam] + .01, SEAMS[seam + 2] - .01, up), x] : [x, (a + dv * up) * G];
      for (let k = 0; k + 1 < st.length; k++) {
        const p = st[k], q = st[k + 1], tm = (p.t + q.t) / 2, U = (la) => [uv(la, p.x, 0), uv(la, q.x, 0), uv(la, q.x, 1), uv(la, p.x, 1)], thin = [[p.x, 0], [q.x, 0], [q.x, .1], [p.x, .1]].map(e => wood ? [SEAMS[seam] + .05 + e[1], e[0]] : e), up = sub(p.B, p.A);
        quad(out, p.A, q.A, q.B, p.B, p.N, U(look.layer)); if (inner) quad(back, p.a, q.a, q.b, p.b, mul(p.N, -1), U(lin.layer));
        if (l < 2 && (laps || r === 0 && v0 > 0 || gone(tm, vm - dv, g))) quad(edge, p.A, q.A, q.a, p.a, mul(up, -1), thin);
        if (l < 2 && (r === rows - 1 || gone(tm, vm + dv, g))) quad(edge, p.B, q.B, q.b, p.b, up, thin);
      }
      if (l < 2) st.forEach((p, k) => { if (k === 0 || k === st.length - 1) quad(edge, p.A, p.B, p.b, p.a, sub(p.A, st[k ? k - 1 : 1].A), [[0, 0], [.2, 0], [.2, .1], [0, .1]].map(e => [SEAMS[seam] + .03 + e[0], e[1]])); });
      const t3 = c => mul(c, tone); s.add(normals(out, 38), look.layer, { tint: t3(look.tint) }); if (inner) s.add(normals(back, 38), lin.layer, { tint: t3(lin.tint) }); if (edge.i.length) s.add(edge, look.layer, { tint: mul(t3(look.tint), .8) });
    }
  }
}
// Ribs: frames at each t from v0 to v1, w along the ship, d deep, lying against the inside of the planks. top(t, g): how far
// up it still stands (a share of its length).
function frames(s, H, { l = 0, ts, v0 = .03, v1 = .98, w = .24, d = .2, inset = .08, seg = by(l, 6, 4, 3), sides = [1, -1], top = () => 1, tint = GREY, layer = 'planks', back = false, seed = 3 }) {
  const m = blank(), r = rng(seed);
  for (const t of ts) for (const g of sides) {
    const k = top(t, g), e = v0 + (v1 - v0) * k; if (k <= .06) continue; const vs = span(v0, e, max(2, round(seg * k + .4)));
    timber(vs.map(v => H.side(add(H.at(t, v), H.normal(t, v), -inset - d / 2), g)), w, d, vs.map(v => H.side(H.normal(t, v), g)), { back, caps: l < 2, ends: [0, k < 1 ? .3 : 0], seam: floor(r() * 8), m });
  }
  s.add(m, layer, { tint });
}
// A rail along her side at v, from t0 to t1 (a wale, a gunwale, a gilded strake).
function rail(s, H, { t0 = 0, t1 = 1, v = 1, n = 10, w = .16, d = .14, off = .05, sides = [1, -1], tint = TAR, layer = 'planks', gone = () => false }) {
  for (const g of sides) { let run = []; const end = () => { if (run.length > 1) s.add(timber(run.map(q => q[0]), w, d, run.map(q => q[1]), { ends: [.1, .1], seam: 5 }), layer, { tint }); run = []; }; for (const t of span(t0, t1, n)) { if (gone(t, min(.99, v), g)) end(); else run.push([H.side(add(H.at(t, v), H.normal(t, v), off), g), H.side(H.normal(t, v), g)]); } end(); }
}

/* ---------------------------------------------------------------- what the ships of the city carry */
// The bronze sun, looking to +z, radius r with its rays: rings, a gilded boss, wavy rays and straight ones in turn. Fifteen, so
// that no two of them stand square to each other. lost: rays broken off.
function sun(r, l = 0, { rays = 15, lost = [4, 9], boss = GILT, tint = [1.15, 1.1, 1] } = {}) {
  const s = new Shape(), seg = by(l, 26, 14, 8), P = by(l, [[0, -.07], [.55, -.07], [.66, -.03], [.68, .03], [.63, .08], [.57, .08], [.53, .03], [.47, .04], [.44, .1], [.38, .11]], [[0, -.07], [.66, -.05], [.68, .03], [.6, .08], [.38, .1]], [[0, -.07], [.68, 0], [.38, .1]]);
  s.add(lathe(P.map(p => [p[0] * r, p[1] * r]), seg, { hard: 35 }), 'verdigris', { rot: [PI / 2, 0, 0], tint: (x, y, z) => mul(tint, 1 + .3 * noise(x * 4 / r, y * 4 / r, 1, 6)) });
  s.add(lathe(by(l, [[.38, .11], [.33, .15], [.22, .2], [.1, .225], [0, .23]], [[.38, .1], [.24, .19], [0, .23]], [[.38, .1], [0, .22]]).map(p => [p[0] * r, p[1] * r]), seg, { hard: 50 }), 'gold', { rot: [PI / 2, 0, 0], tint: boss });
  const m = blank();
  for (let k = 0; k < rays; k++) {
    if (lost.includes(k) && l < 2) continue; if (l > 1 && k % 2) continue;
    const a = (k + .25) / rays * TAU, long = k % 2 === 0, R = r * (long ? 1 : .86), w = r * (l > 1 ? .2 : long ? .085 : .075), pt = (q, side, z) => { const wave = long && l < 1 ? sin((q - .6) * 15) * .035 * r : 0, c = side * w * (1 - smooth(.62, 1, q / (R / r)) * .92) + wave, d = q * r; return [cos(a) * d - sin(a) * c, sin(a) * d + cos(a) * c, z * r]; };
    const qs = long && l < 1 ? [.62, .76, .9, 1] : [.62, R / r];
    for (let j = 0; j + 1 < qs.length; j++) { const q = qs[j], e = qs[j + 1], z0 = .05 * (1 - j / 4), z1 = j + 2 === qs.length ? .01 : .05 * (1 - (j + 1) / 4), U = [[0, 0], [.1, 0], [.1, .2], [0, .2]];
      quad(m, pt(q, 0, z0), pt(e, 0, z1), pt(e, 1, 0), pt(q, 1, 0), [-sin(a), cos(a), 1], U); quad(m, pt(q, 0, z0), pt(e, 0, z1), pt(e, -1, 0), pt(q, -1, 0), [sin(a), -cos(a), 1], U); if (l < 2) quad(m, pt(q, 1, 0), pt(q, -1, 0), pt(e, -1, 0), pt(e, 1, 0), [0, 0, -1], U); }
  }
  s.add(m, 'verdigris', { tint: mul(tint, .95) }); return s;
}
// A torn sheet: fn(u, v) -> [x, y, z]; hole(u, v): torn away. Both sides show; the wind has what hangs free.
function skin(s, fn, nu, nv, { hole = () => false, width = 3, height = 3, tint = [1.05, 1, .88], sway = 0, layer = 'cloth' } = {}) {
  const m = kitSheet(fn, nu, nv, { width, height, double: false }), i = [];
  for (let q = 0; q < m.i.length; q += 6) { const c = q / 6, u = (c % nu + .5) / nu, v = (floor(c / nu) + .5) / nv, h = (a, b) => hole(clamp(a), clamp(b)); if (h(u, v)) continue; const A = m.i.slice(q, q + 6), e = .5 / nu, f = .5 / nv; if (!h(u - 2 * e, v) || !h(u, v - 2 * f)) i.push(...A.slice(0, 3)); if (!h(u + 2 * e, v) || !h(u, v + 2 * f)) i.push(...A.slice(3)); }
  const t = normals({ ...m, i }, 180); s.add(merge(t, flip(t)), layer, { tint, sway });
}

/* ---------------------------------------------------------------- what the sea floor adds */
// A bank of salt along a path on the ground [[x, z], ...]: h high at the thing it leans on, d wide; `side` 1: it falls away to
// the right of the way the path runs. Its foot is feathered into the ground.
function bank(s, path, { h = .5, d = 1.4, side = 1, closed = false, seed = 2, l = 0, inn = .3, layer = 'salt', tint = SALT } = {}) {
  let mid = null; if (closed) {                               // (a closed path falls away outward, whichever way it runs; a small one is a heap, filled to its middle)
    let e = 0; path.forEach((p, k) => { const q = path[(k + 1) % path.length]; e += p[0] * q[1] - q[0] * p[1]; }); side = e > 0 ? -1 : 1; if (abs(e) < 24) { mid = [0, 1].map(j => path.reduce((s, p) => s + p[j], 0) / path.length); d *= .72; } }
  const m = blank(), n = path.length, prof = by(l, [[-inn, 1.02], [.1, .92], [.42, .4], [1, -.05]], [[-inn, 1], [.3, .6], [1, -.05]], [[-inn, 1], [1, -.05]]), rows = [];
  path.forEach((p, k) => {
    const a = path[closed ? (k + n - 1) % n : max(0, k - 1)], b = path[closed ? (k + 1) % n : min(n - 1, k + 1)], T = unit([b[0] - a[0], 0, b[1] - a[1]]), N = [-T[2] * side, 0, T[0] * side], e = closed ? 1 : smooth(0, .12, k / (n - 1)) * smooth(1, .88, k / (n - 1)), hh = h * (.62 + .75 * abs(noise(p[0] * .45, 2, p[1] * .45, seed))) * lerp(.25, 1, e), dd = d * (.6 + .8 * abs(noise(p[0] * .38, 7, p[1] * .38, seed + 3))) * lerp(.5, 1, e);
    rows.push(prof.map(([q, y]) => { const o = q < 0 ? q : q * dd; if (q < 0 && mid) return [lerp(p[0], mid[0], .92), h * 1.02, lerp(p[1], mid[1], .92)]; return [p[0] + N[0] * o, max(-.06, y * hh + (q > .05 && q < 1 ? noise(p[0] * 1.7 + q * 3, 3, p[1] * 1.7, seed + 6) * .16 * hh : 0)), p[1] + N[2] * o]; }));
  });
  for (let k = 0; k < (closed ? n : n - 1); k++) for (let j = 0; j + 1 < prof.length; j++) { const A = rows[k], B = rows[(k + 1) % n], q = [A[j], B[j], B[j + 1], A[j + 1]]; quad(m, ...q, [0, 1, 0], q.map(p => [p[0], p[2]])); }
  if (!closed && l < 1) for (const k of [0, n - 1]) for (let j = 1; j + 1 < prof.length; j++) { const A = rows[k], q = [A[0], A[j], A[j + 1]]; face(m, k ? q : q.slice().reverse()); }
  s.add(normals(m, 75), layer, { tint: (x, y, z, nx, ny) => mul(tint, .86 + .14 * ny + .12 * noise(x * 1.3, y, z * 1.3, seed + 9)) });
}
// Growths: low domes and clumps of blunt fingers, at places { p, n, r, kind } (kind 1: fingers). Coral or salt.
function growth(s, spots, l = 0, layer = 'coral', tint = [1, .97, .9]) {
  if (l > 1) return; const r = rng(77);
  for (const { p, n, r: R, kind = 0 } of spots) {
    if (l && R < .28) continue; const N = unit(n), T = unit(cross(N, abs(N[1]) < .9 ? [0, 1, 0] : [1, 0, 0])), B = cross(T, N), place = m => { const o = { ...m, p: [], n: m.n.slice() }; for (let v = 0; v < m.p.length; v += 3) o.p.push(...add(add(add(p, T, m.p[v]), N, m.p[v + 1]), B, m.p[v + 2])); return normals(o, 70); };
    if (kind) { const k = l ? 3 : 6; for (let j = 0; j < k; j++) { const a = j / k * TAU + r(), q = R * r.range(.7, 1.3), e = r.range(.25, .6), b = [cos(a) * R * .22, 0, sin(a) * R * .22]; s.add(place(tube([[...b, R * .17], [b[0] + cos(a) * q * e * .5, q * .55, b[2] + sin(a) * q * e * .5, R * .13], [b[0] + cos(a) * q * e, q, b[2] + sin(a) * q * e, R * .06]], l ? 3 : 4, { cap: false })), layer, { tint: (x, y, z) => mul(tint, .75 + r() * .15) }); } continue; }
    const seg = l ? 5 : 8, m = warp(lathe(l ? [[R, -.1 * R], [R * .7, R * .42], [0, R * .6]] : [[R, -.12 * R], [R * .96, R * .16], [R * .66, R * .46], [0, R * .6]], seg, { tile: .5 }), (x, y, z) => { const k = 1 + .5 * noise(x / R * 1.4 + p[0] * 3, y / R, z / R * 1.4 + p[2] * 3, 5); return [x * k, y * (.7 + .5 * k), z * k]; }, 70); s.add(place(m), layer, { tint: mul(tint, r.range(.8, 1.05)) });
  }
}
// Points of a hull near the ground, for its bank of salt: where it passes height y, station by station, once it has been moved
// (or the point under its lowest plank, where it hangs over the ground).
const waterline = (H, X, g, ts, y = .12, first = false) => ts.map(t => { let best = null, last = null, low = [0, 1e9, 0]; for (let k = 0; k <= 40; k++) { const p = moved(H.side(H.at(t, k / 40), g), X); if (last && !(first && best) && (p[1] - y) * (last[1] - y) <= 0) { best = mix3(last, p, (y - last[1]) / (p[1] - last[1] || 1)); } if (p[1] < low[1]) low = p; last = p; } const q = best || low; return [q[0], q[2]]; });
// Sets a finished shape in the middle of its place (x and z), so that the row in parts-harbour.js is half its size each way.
function centre(list) { const b = list[0].bounds, dx = -(b.min[0] + b.max[0]) / 2, dz = -(b.min[2] + b.max[2]) / 2; for (const s of list) for (const g of s.groups.values()) for (let k = 0; k < g.p.length; k += 3) { g.p[k] += dx; g.p[k + 2] += dz; } if (process.env.HARBOUR_AT) console.log('moved by', dx.toFixed(3), dz.toFixed(3)); return list; }
// Whatever lies wholly under the ground is nobody's business.
function buried(s, y = -.08) { for (const g of s.groups.values()) { const i = []; for (let k = 0; k < g.i.length; k += 3) if (max(g.p[g.i[k] * 3 + 1], g.p[g.i[k + 1] * 3 + 1], g.p[g.i[k + 2] * 3 + 1]) > y) i.push(g.i[k], g.i[k + 1], g.i[k + 2]); g.i = i; const at = new Map(), o = { p: [], n: [], uv: [], c: [], w: [], i: [] }; for (const v of i) { let j = at.get(v); if (j === undefined) { at.set(v, j = o.w.length); for (const [k, n] of [['p', 3], ['n', 3], ['uv', 2], ['c', 4], ['w', 1]]) for (let q = 0; q < n; q++) o[k].push(g[k][v * n + q]); } o.i.push(j); } Object.assign(g, o); } return s; }
const ship = fn => () => centre([fn(0), fn(1), fn(2)].map(s => buried(s)));

const parts = {};

/* ================================================================ the ships */
// A long cog of the city, 24 m, thrown on her side: the deck looks at you (+z), most of it gone, so that her hold is a cave
// under the upper side with the deck beams for columns. She lies a man's knee deep in salt, bow to +x.
const COG = hullForm({
  beam: t => 3.75 * max(.018, 1 - abs(2 * t - 1) ** (t > .5 ? 2.5 : 3)) ** .8, sheer: t => 4.2 + (t > .5 ? 3.9 * (2 * t - 1) ** 2.5 : 1.9 * (1 - 2 * t) ** 2.2), keel: t => .55 * abs(2 * t - 1) ** 5, full: t => 1 - abs(2 * t - 1) ** 1.9,
  stern: h => -12 + 1.5 * (1 - h), bow: h => 12 - 3.7 * (1 - h) ** 1.8,
  mid: [[0, 0], [.48, .015], [.82, .09], [.95, .3], [.985, .62], [1, 1]], end: [[0, 0], [.28, .2], [.52, .42], [.76, .68], [1, 1]]
});
// White above the wale, tarred below: every ship of the city.
const livery = (wale, inTint = [.72, .68, .62]) => (v, g, inside) => inside ? { layer: 'planks', tint: inTint } : v > wale ? { layer: 'planks', tint: LIME } : { layer: 'hull', tint: TAR };
parts.wreck_cog = ship(l => {
  const s = new Shape(), w = new Shape(), H = COG, wale = .62;
  const gone = (t, v, g) => {
    const x = t * 24, y = v * 7, a = fbm(x / 3.4, y / 1.7, g * 3, 12, 3), b = noise(x / 1.1, y / .5, g, 5) * .16;
    if (g < 0) return a + b > lerp(.44, .16, smooth(.5, .95, v)) + .5 * smooth(.32, .1, abs(t - .5) < .3 ? 1 : 0) || v > .84 && t > .33 && t < .62 && a + b > -.32;   // the side that is the roof: light falls in
    return v > .8 ? a + b > .02 : v < .4 && a + b > .4;                                                                                                     // the side she lies on
  };
  strakes(s, H, { l, rows: by(l, 12, 6, 3), n: by(l, 13, 8, 4), gone, skin: livery(wale), seed: 4, spring: .45 });
  const ts = by(l, span(.06, .95, 16), span(.08, .93, 8), []);
  frames(s, H, { l, ts, top: (t, g) => g > 0 ? 1 : .72 + .5 * abs(noise(t * 31, 2, g, 8)), tint: GREY });
  if (l < 2) for (const v of [wale, .985]) rail(s, H, { v, n: by(l, 13, 8), w: v < .9 ? .3 : .2, d: .16, tint: v < .9 ? [.5, .48, .45] : OLD, gone: (t, q, g) => v < .9 ? gone(t, v + .04, g) && gone(t, v - .04, g) : gone(t, q, g) });
  // stem, keel and sternpost: one long bent timber from the prow to the rudder
  { const st = [H.at(.94, 0), ...span(0, 1, by(l, 9, 5, 2)).map(v => H.at(1, v))].map((p, k) => [p[0] + .1, p[1] - (k ? 0 : .16), 0]), top = st[st.length - 1], prow = [...st, [top[0] + .32, top[1] + .75, 0], [top[0] + .4, top[1] + 1.45, 0]], outs = prow.map((p, k) => { const a = prow[max(0, k - 1)], b = prow[min(prow.length - 1, k + 1)]; return unit([b[1] - a[1], a[0] - b[0], 0]); });
    s.add(timber(prow, .34, .46, outs, { soft: true, taper: .7 }), 'planks', { tint: [.62, .6, .56] });
    s.add(timber(span(0, 1, by(l, 6, 3, 1)).map(t => [...H.at(t, 0).slice(0, 2), 0]).map(p => add(p, [0, -.16, 0])), .36, .4, [0, 1, 0]), 'planks', { tint: [.5, .48, .45] });
    const a = H.at(0, 0), b = H.at(0, 1); s.add(beam([a[0] - .12, a[1] - .2, 0], [b[0] - .3, b[1] + .5, 0], .32, .4, { up: [1, 0, 0] }), 'planks', { tint: [.62, .6, .56] });
    if (l < 2) { const q = 1.05; s.add(put(box(1.05, 3.5, .13, .03), { at: [a[0] - .72, -.05, .06], rot: [0, .12, .04 * q] }), 'planks', { tint: [.7, .66, .6] }); for (const y of [.7, 2.3]) s.add(box(1.3, .12, .2), 'verdigris', { at: [a[0] - .62, y, .03], rot: [0, .12, .04], tint: [.9, .9, .85] }); }
    s.join(sun(.95, l, { lost: [2, 3, 9] }), { at: [top[0] + .72, top[1] + 1.5, 0], rot: [-.5, PI / 2 - .3, 0] });
  }
  // the deck: its beams run from side to side and are the columns of the cave now; a third of the planks is left, aft and overhead
  const yd = t => lerp(3.15, H.at(t, 1)[1] - 1.1, smooth(.25, .5, abs(t - .5))), beams = by(l, [.13, .21, .3, .41, .52, .63, .73, .83], [.13, .3, .41, .63, .83], [.3, .63]);
  for (const t of beams) { const y = yd(t), p = H.at(t, H.vAt(t, y)), z = p[2] - .05, cut = t === .41 ? .1 : t === .63 ? -.35 : 1; if (cut === 1) s.add(beam([p[0], y, z], [p[0], y, -z], .34, .3, { seam: 2 }), 'planks', { tint: GREY }); else { s.add(beam([p[0], y, z], [p[0], y, -z * -cut], .34, .3, { ends: [0, .6] }), 'planks', { tint: GREY }); s.add(beam([p[0], y, -z], [p[0] + .1, y - .1, -z * .35], .34, .3, { ends: [0, .7] }), 'planks', { tint: GREY }); } }
  { const r = rng(9), m = [blank(), blank(), blank()], w0 = by(l, .34, .68, 1.7);
    for (let z = -3.4; z < 3.5; z += w0) {
      const zc = z + w0 / 2, back = [.07, .3 + .09 * noise(z * .9, 1, 1, 4) + (l > 1 ? .02 : 0)], up = zc < -1.1 ? [.31 + .05 * r(), .5 + .17 * noise(z * 1.4, 3, 1, 7) + (zc < -2.3 ? .16 : 0)] : null, fore = [.76 + .05 * r(), .93];
      for (const run of [back, up, fore]) { if (!run || l > 1 && run !== back) continue; const ts = [run[0], (run[0] + run[1]) / 2, run[1]].filter(t => { const p = H.at(t, H.vAt(t, yd(t))); return p[2] > abs(zc) + w0 * .3; }); if (ts.length < 2) continue; const lift = r() < .2 ? .35 : 0; timber(ts.map((t, k) => [lerp(-12, 12, t) * .97, yd(t) + .2 + (k === ts.length - 1 ? lift : 0), zc]), w0 * .93, .07, [0, 1, 0], { seam: floor(r() * 8), ends: [.2, .7], m: m[floor(r() * 3)] }); }
    }
    m.forEach((q, k) => s.add(q, 'planks', { tint: mul(GREY, .9 + .22 * k) })); }
  // she is rolled over and sunk
  const X = { at: [0, 2.72, 0], rot: [1.38, .05, -.035] }; w.join(s, X);
  // her mast, broken: it still stands out of the deck, its upper half hangs to the ground, with the sail on it like a skin
  { const a = moved([.6, .3, 0], X), b = add(a, moved([.0, 8.4, .5], { rot: X.rot })), c = [b[0] + 2.9, .06, b[2] + 4.6];
    w.add(pole([[...a, .3], [...mix3(a, b, .55), .28], [...b, .25]], by(l, 9, 6, 4)), 'planks', { tint: GREY }); w.add(pole([[...add(b, [.05, .3, -.35]), .06], [...mix3(b, c, .06), .22], [...mix3(b, c, .5), .19], [...c, .12]], by(l, 9, 6, 4)), 'planks', { tint: GREY });
    const at = (u, v) => { const p = u < .55 ? mix3(mix3(a, b, .5), b, u / .55) : mix3(b, c, (u - .55) / .45 * .8), d = p[1] * v * (.86 + .1 * noise(u * 5, 0, 1, 3)), f = noise(u * 6, v * 2, 0, 6); return [p[0] - .3 * sin(v * 2.6) + f * .28 * v, p[1] - d + .02, p[2] - .55 * v + f * .5 * v + .1]; };
    skin(w, at, by(l, 14, 8, 4), by(l, 8, 5, 2), { width: 9, height: 4, sway: (x, y) => .25 * smooth(4.5, 1, y), hole: (u, v) => { const k = fbm(u * 5.5, v * 3, 1, 14, 3) + .5 * v; return k > (l > 1 ? .62 : .47) || v > .93 - .5 * abs(noise(u * 9, 1, 1, 3)); }, tint: (x, y, z) => mul([1.15, 1.06, .9], .72 + .3 * smooth(0, 4, y) + .25 * noise(x, y * .4, z, 3)) }); }
  // salt has drifted against her and into her
  const along = by(l, span(.1, .9, 13), span(.1, .9, 7), span(.1, .9, 3)); bank(w, waterline(H, X, 1, along, .05, true), { h: .75, d: 2.1, side: -1, l, seed: 3 }); if (l < 2) bank(w, waterline(H, X, 1, along, .05), { h: .34, d: 1.7, side: 1, l, seed: 8 });
  age(w, { foot: 1.1, seed: 4 });
  if (l < 1) { const r = rng(21), spots = []; for (let k = 0; k < 10; k++) { const t = r.range(.12, .85), v = r.range(.06, .4), g = r() < .75 ? -1 : 1; if (gone(t, v, g)) continue; spots.push({ p: moved(H.side(add(H.at(t, v), H.normal(t, v), .03), g), X), n: turned(H.side(H.normal(t, v), g), X), r: r.range(.14, .4), kind: r() < .3 ? 1 : 0 }); } growth(w, spots, l); }
  return w.shade({ reach: 3.2, dark: .2, rays: l ? 24 : 48 });
});

// A barge of the city, 30 m, upright, her back broken over a bar that is gone: both halves have settled apart and one walks
// through between them, 4 m wide, and some way into either hold under the deck. Bow to +x.
const BARGE = hullForm({
  beam: t => 3.9 * max(.016, 1 - abs(2 * t - 1) ** (t > .5 ? 3 : 4)) ** .75, sheer: t => 4.3 + (t > .5 ? 4.6 * (2 * t - 1) ** 3 : 2 * (1 - 2 * t) ** 2.6), keel: t => .9 * abs(2 * t - 1) ** 5, full: t => 1 - abs(2 * t - 1) ** 2.6,
  stern: h => -15 + 1.8 * (1 - h), bow: h => 15 - 4.6 * (1 - h) ** 1.7,
  mid: [[0, 0], [.55, .01], [.88, .06], [.98, .26], [1, .62], [.98, 1]], end: [[0, 0], [.28, .2], [.5, .42], [.74, .68], [1, 1]]
});
// The timber that runs up her stem to the prow, and the sun on it. Returns where the prow ends.
function stem(s, H, l, { over = 1.3, w = .36, d = .5, lean = .35, r = 1, tint = [.62, .6, .56], face: turn = [0, PI / 2, 0], lost } = {}) {
  const st = [H.at(.95, 0), ...span(0, 1, by(l, 9, 5, 2)).map(v => H.at(1, v))].map((p, k) => [p[0] + .12, p[1] - (k ? 0 : .12), 0]), top = st[st.length - 1], prow = [...st, ...(l < 2 ? [[top[0] + lean * .7, top[1] + over * .5, 0]] : []), [top[0] + lean, top[1] + over, 0]];
  s.add(timber(prow, w, d, prow.map((p, k) => { const a = prow[max(0, k - 1)], b = prow[min(prow.length - 1, k + 1)]; return unit([b[1] - a[1], a[0] - b[0], 0]); }), { soft: true, taper: .7 }), 'planks', { tint });
  const tip = [top[0] + lean + d * .45, top[1] + over, 0]; if (r) s.join(sun(r, l, { lost }), { at: tip, rot: turn }); return tip;
}
parts.wreck_barge = ship(l => {
  const w = new Shape(), H = BARGE, wale = .74, r = rng(31);
  const half = (from, to, X, fore) => {
    const s = new Shape(), edge = fore ? from : to, gone = (t, v, g) => {
      const a = fbm(t * 30 / 3, v * 7 / 1.6, g * 3 + (fore ? 9 : 0), 23, 3) + noise(t * 28, v * 15, g, 5) * .14, d = abs(t - edge) * 30;
      return d < 1.1 + 1.6 * noise(v * 9, g * 4, fore ? 1 : 5, 6) + (v > .62 ? 1.1 * v : 0) || v > .42 && a > lerp(.5, .3, smooth(.5, 1, v)) || v > .9 && a > .05;
    };
    strakes(s, H, { l, rows: by(l, 12, 6, 3), n: by(l, 15, 9, 5), from, to, gone, skin: livery(wale), seed: fore ? 5 : 6, spring: .5 });
    const ts = l > 1 ? [] : span(from + (fore ? .0 : .06), to - (fore ? .06 : .0), by(l, 9, 4)); frames(s, H, { l, ts, w: .26, d: .22, top: (t, g) => abs(t - edge) < .03 ? .55 + .35 * noise(t * 9, g, 3) : 1, tint: GREY });
    if (l < 2) for (const v of [wale, .985]) rail(s, H, { t0: from, t1: to, v, n: by(l, 9, 6), w: v < .9 ? .32 : .22, d: .17, tint: v < .9 ? [.5, .48, .45] : OLD, gone: (t, q, g) => v < .9 ? gone(t, v + .05, g) && gone(t, v - .05, g) : gone(t, q, g) });
    // keel and keelson stick out of the break like a bone
    s.add(timber(span(from - (fore ? .02 : 0), to + (fore ? 0 : .025), by(l, 6, 3, 1)).map(t => [H.at(clamp(t), 0)[0], H.at(clamp(t), 0)[1] - .1, 0]), .4, .5, [0, 1, 0], { ends: [.4, .4] }), 'planks', { tint: [.5, .48, .45] });
    if (fore) stem(s, H, l, { over: 1.7, lean: .2, r: 1.15, face: [-.12, PI / 2 + .1, 0], lost: [3, 10] });
    else { const a = H.at(0, 0), b = H.at(0, 1); s.add(beam([a[0] - .14, a[1] - .2, 0], [b[0] - .4, b[1] + 1.1, 0], .34, .46, { up: [1, 0, 0] }), 'planks', { tint: [.62, .6, .56] }); if (l < 2) s.add(put(box(1.2, 4.2, .15, .03), { at: [a[0] - .75, 0, .2], rot: [0, .3, .07] }), 'planks', { tint: [.7, .66, .6] }); }
    // the deck on its beams, broken off in steps towards the gap; a hatch
    const yd = t => lerp(3.35, H.at(t, 1)[1] - .95, smooth(.22, .5, abs(t - .5))), zd = t => H.at(t, H.vAt(t, yd(t)))[2] - .06, cols = by(l, 5, 3, 1), t0 = fore ? edge + .035 : from + .035, t1 = fore ? to - .035 : edge - .035;
    for (const t of span(t0, t1, by(l, 5, 3, 1))) if (l < 2 || t !== t0) { const x = H.at(t, H.vAt(t, yd(t)))[0], z = zd(t); if (l < 2) s.add(beam([x, yd(t), z], [x, yd(t), -z], .3, .28, { seam: 6 }), 'planks', { tint: GREY }); }
    const m = [blank(), blank()], w0 = by(l, .42, .86, 3.4), rows = round(7.4 / w0);
    for (let k = 0; k < rows; k++) {
      const z = (k + .5 - rows / 2) * w0, rag = l > 1 ? .03 : .012 + .1 * abs(noise(z * 1.3, 4, fore ? 1 : 2, 7)), a = fore ? edge + rag : from + .03, b = fore ? to - .03 : edge - rag, hatch = abs(z) < 1.1 ? (fore ? [.7, .8] : [.2, .32]) : null;
      for (const [p, q] of l < 2 && hatch ? [[a, hatch[0]], [hatch[1], b]] : [[a, b]]) {
        const ts = span(p, q, cols * 3).filter(t => zd(t) > abs(z) + w0 * .2); if (ts.length < 2) continue; const cut = l > 1 ? [ts[0], ts[ts.length - 1]] : ts.length > 4 ? [ts[0], ts[floor(ts.length / 2)], ts[ts.length - 1]] : ts;
        timber(cut.map((t, j) => [H.at(t, .8)[0], yd(t) + .2 - (l < 2 && r() < .3 && (fore ? j === 0 : j === cut.length - 1) ? .5 : 0), z]), w0 * .95, .09, [0, 1, 0], { seam: floor(r() * 8), ends: fore ? [.8, 0] : [0, .8], m: m[k % 2] });
      }
    }
    m.forEach((q, k) => s.add(q, 'planks', { tint: mul(GREY, .92 + .2 * k) }));
    if (l < 2 && !fore) { const y = yd(.24); for (const [x, z, ry] of [[-7.8, 1.25, 0], [-7.8, -1.25, 0]]) s.add(put(box(3.8, .4, .16, .02), { at: [x, y + .22, z], rot: [0, ry, 0] }), 'planks', { tint: OLD }); }
    // a mast that lost its head, and its shrouds
    if (fore) { const p = [H.at(.66, .5)[0], .2, .1]; s.add(pole([[...p, .34], [p[0] - .7, 6, .2, .3], [p[0] - 1.5, 11.2, .5, .22], ...(l < 2 ? [[p[0] - 1.72, 12.3, .62, .05]] : [])], by(l, 9, 6, 4)), 'planks', { tint: GREY }); }
    w.join(s, X);
    // what she carried: jars slid down against the break, half in salt
    if (l < 2) for (let k = 0; k < by(l, 7, 4); k++) { const q = moved([H.at(edge, .3)[0] + (fore ? 1 : -1) * r.range(3.4, 5.6), 0, r.range(-2.3, 2.3)], X), e = r.range(.85, 1.1); w.add(lathe(by(l, [[.03, 0], [.16, .12], [.31, .5], [.33, .72], [.22, .98], [.11, 1.08], [.12, 1.2], [.16, 1.24]], [[.03, 0], [.32, .5], [.2, 1], [.15, 1.22]]), by(l, 9, 5), { hard: 60 }), 'plaster', { at: [q[0], .14, q[2]], rot: [r.range(.9, 1.5), r() * 6, 0], scale: e, tint: [.95, .86, .72] }); }
    // salt: outside along both sides, and a heap within where the cave ends
    const tb = by(l, span(from + (fore ? .04 : .02), to - (fore ? .02 : .04), 8), span(from + .03, to - .03, 5), span(from + .03, to - .03, 2)); for (const g of [1, -1]) bank(w, waterline(H, X, g, tb, .1), { h: .7, d: 1.7, side: g, l, seed: fore ? 3 : 6 });
    if (l < 2) { const c = moved([H.at(edge, .3)[0] + (fore ? 6.6 : -6.6), 0, 0], X); w.add(warp(lathe([[3.4, -.1], [2.5, .5], [1.4, 1.05], [0, 1.3]], by(l, 12, 7), { squash: .92 }), (x, y, z) => [x, y * (1 + .35 * noise(x, y, z, 6)), z], 70), 'salt', { at: [c[0], 0, c[2]], tint: mul(SALT, .8) }); }
    if (l < 1) { const spots = []; for (let k = 0; k < 9; k++) { const t = r.range(from, to), v = r.range(.32, .6), g = r() < .5 ? -1 : 1; if (gone(t, v, g)) continue; const p = moved(H.side(add(H.at(t, v), H.normal(t, v), .03), g), X); if (p[1] > .2) spots.push({ p, n: turned(H.side(H.normal(t, v), g), X), r: r.range(.12, .34), kind: r() < .25 ? 1 : 0 }); } growth(w, spots, l); }
  };
  half(0, .5, { at: [-1.8, -.95, -.25], rot: [-.05, .05, -.055] }, false); half(.5, 1, { at: [1.9, -1.05, .2], rot: [.075, -.04, .07] }, true);
  age(w, { foot: 1, seed: 7 }); return w.shade({ reach: 3, dark: .2, rays: l ? 24 : 40 });
});

// The keel and the ribs of a ship, 18 m, standing out of the salt: one walks in between them as into a whale. Her length runs
// from the front (+z, the bow) to the back.
const BONES = hullForm({
  beam: t => 3.3 * max(.05, 1 - abs(2 * t - 1) ** 2.6) ** .7, sheer: t => 5 + (t > .5 ? 2.2 * (2 * t - 1) ** 2 : 1.4 * (1 - 2 * t) ** 2), keel: t => .7 * abs(2 * t - 1) ** 4, full: t => 1 - abs(2 * t - 1) ** 2,
  stern: h => -9 + 1.2 * (1 - h), bow: h => 9 - 2.6 * (1 - h) ** 1.8,
  mid: [[0, 0], [.5, .03], [.86, .14], [1.02, .4], [.96, .7], [.66, 1]], end: [[0, 0], [.3, .2], [.62, .45], [.9, .72], [.85, 1]]
});
parts.wreck_ribs = ship(l => {
  const s = new Shape(), w = new Shape(), H = BONES, r = rng(8), ts = span(.075, .925, by(l, 10, 10, 5)), m = [blank(), blank()];
  ts.forEach((t, k) => { for (const g of [1, -1]) {
    const h = clamp(.86 + .3 * noise(k * .9, g * 3, 1, 12) - (g > 0 && k === 4 ? .6 : 0) - (g < 0 && k === 7 ? .5 : 0), .2, 1), N = by(l, 7, 4, 3), vs = span(.02, h, N), P = vs.map(v => H.side(H.at(t, v), g)), O = vs.map(v => H.side(H.normal(t, v), g)), tw = noise(k * 2.1, g, 5, 3) * .5;
    P.forEach((p, j) => { p[0] += tw * (j / N) ** 2; }); timber(P, l > 1 ? .5 : .26, .3, O, { ends: [0, .5], taper: .62, seam: k * 3 % 8, m: m[k % 2], caps: l < 2 });
    // each rib is two timbers side by side, lapped where one is too short for the whole curve
    if (l < 1 && h > .5) { const v2 = span(.2, h * .74, 4); timber(v2.map((v, j) => { const p = H.side(H.at(t, v), g); p[0] += .25 + tw * (v / h) ** 2; return p; }), .22, .26, v2.map(v => H.side(H.normal(t, v), g)), { ends: [.2, .5], taper: .8, seam: (k * 3 + 1) % 8, m: m[(k + 1) % 2] }); }
  } });
  // the last planks still nailed to them
  const gone = (t, v, g) => v > .5 && !(g < 0 && v > .56 && v < .74 && t > .3 && t < .62) && !(g > 0 && v > .78 && v < .9 && t > .52 && t < .86) || fbm(t * 6, v * 9, g * 2, 41, 3) > -.02 + (v > .5 ? .5 : 0) || v < .16 || v < .6 && (g > 0 ? t > .32 && t < .6 : t > .56 && t < .8);
  if (l < 2) strakes(s, H, { l, rows: by(l, 11, 6), n: by(l, 13, 7), from: .04, to: .96, gone, skin: () => ({ layer: 'planks', tint: OLD }), seed: 12, spring: .6, lap: .19, thick: -.12, least: .16 });
  m.forEach((q, k) => s.add(q, 'planks', { tint: mul(OLD, k ? .95 : 1.12) }));
  s.add(timber(span(-.02, 1, by(l, 8, 5, 2)).map(t => [H.at(clamp(t), 0)[0], H.at(clamp(t), 0)[1] + .1, 0]), .42, .46, [0, 1, 0]), 'planks', { tint: OLD });
  stem(s, H, l, { over: 1.5, lean: .1, r: 0, w: .32, d: .44, tint: OLD }); { const a = H.at(0, 0), b = H.at(0, 1); s.add(beam([a[0], a[1], 0], [b[0] - .2, b[1] - .8, 0], .34, .42, { up: [1, 0, 0], ends: [0, .5] }), 'planks', { tint: OLD }); }
  const X = { at: [0, -.42, 0], rot: [.09, -PI / 2, 0] }; w.join(s, X);
  // salt lies along the foot of the ribs, and little cones of it round some
  for (const g of [1, -1]) bank(w, waterline(H, X, g, by(l, span(.02, .98, 15), span(.02, .98, 8), span(.02, .98, 4)), .02), { h: .34, d: 1.1, side: g, l, seed: 4 + g, inn: .75 });
  if (l < 1) { const spots = []; for (let k = 0; k < 12; k++) { const t = r.pick(ts), g = r() < .5 ? 1 : -1, v = r.range(.24, .5); spots.push({ p: moved(H.side(add(H.at(t, v), H.normal(t, v), .13), g), X), n: turned(H.side(H.normal(t, v), g), X), r: r.range(.1, .24), kind: r() < .3 ? 1 : 0 }); } growth(w, spots, l); }
  age(w, { foot: 1.2, crust: .7, seed: 9, top: .3 }); return w.shade({ reach: 1.6, dark: .3, rays: l ? 24 : 40 });
});

// A prow that comes up out of the ground, 9 m high, with its bronze sun: the rest of her is under the salt. Toward +z.
parts.wreck_bow = ship(l => {
  const s = new Shape(), w = new Shape(), H = COG, wale = .7, X = { at: [0, -5.1, -8.2], rot: [.12, -PI / 2, .5] };
  const gone = (t, v, g) => { const a = fbm(t * 24 / 2.6, v * 7 / 1.5, g * 5, 51, 3) + noise(t * 22, v * 15, g, 5) * .15; return v > .45 && a > lerp(.42, .2, smooth(.5, 1, v)) || v > .93 && a > 0; };
  strakes(s, H, { l, rows: by(l, 12, 6, 3), n: by(l, 26, 13, 7), from: .52, to: 1, gone, skin: livery(wale), seed: 14, spring: .4 });
  frames(s, H, { l, ts: by(l, span(.54, .94, 8), span(.56, .92, 4), []), tint: GREY, top: t => .9 + .2 * noise(t * 40, 1, 1, 2) });
  if (l < 2) for (const v of [wale, .985]) rail(s, H, { t0: .52, v, n: by(l, 10, 5), w: v < .9 ? .3 : .22, d: .16, tint: v < .9 ? [.5, .48, .45] : OLD, gone: (t, q, g) => v < .9 ? gone(t, v + .04, g) && gone(t, v - .04, g) : gone(t, q, g) });
  if (l < 2) for (const t of by(l, [.6, .7, .8, .89], [.65, .82])) { const y = H.at(t, 1)[1] - 1, z = H.at(t, H.vAt(t, y))[2] - .05, x = H.at(t, H.vAt(t, y))[0]; s.add(beam([x, y, z], [x, y, -z], .3, .28), 'planks', { tint: GREY }); }
  { const m = blank(); for (let z = by(l, -2.6, -2.6, -1.2); z < 2.7; z += by(l, .42, .9, 2.4)) { const ts = span(.55, .9 - .12 * abs(noise(z * 2, 1, 1, 3)), 3).filter(t => H.at(t, H.vAt(t, H.at(t, 1)[1] - 1))[2] > abs(z) + .15); if (ts.length > 1) timber(ts.map(t => [H.at(t, .85)[0], H.at(t, 1)[1] - .8, z]), by(l, .39, .84, 2.3), .08, [0, 1, 0], { seam: floor(abs(z) * 3) % 8, ends: [0, .6], m }); } s.add(m, 'planks', { tint: GREY }); }
  stem(s, H, l, { over: 1.5, lean: -.1, r: 1.25, w: .4, d: .56, face: [.5, PI / 2 - .08, 0], lost: [5] });
  w.join(s, X);
  const line = waterline(H, X, 1, by(l, span(.5, .99, 11), span(.5, .99, 6), span(.5, .99, 3)), .1), other = waterline(H, X, -1, by(l, span(.5, .99, 11), span(.5, .99, 6), span(.5, .99, 3)), .1);
  bank(w, [...line.slice(0, -1), ...other.reverse()], { h: 1.1, d: 2.2, side: 1, l, seed: 5, closed: true });
  if (l < 1) { const r = rng(5), spots = []; for (let k = 0; k < 16; k++) { const t = r.range(.6, .96), v = r.range(.08, .5), g = r() < .5 ? -1 : 1; if (gone(t, v, g)) continue; const p = moved(H.side(add(H.at(t, v), H.normal(t, v), .03), g), X); if (p[1] > .3) spots.push({ p, n: turned(H.side(H.normal(t, v), g), X), r: r.range(.12, .36), kind: r() < .3 ? 1 : 0 }); } growth(w, spots, l); }
  age(w, { foot: 1.6, seed: 13 }); return w.shade({ reach: 2.6, dark: .22, rays: l ? 24 : 40 });
});

/* ---------------------------------------------------------------- carving */
// One of the sun's servants as the shipwrights cut them: robed, hooded, a disc held to the breast, the legs a tapering
// pillar that ends in a scroll. Stands at the origin, 2 m, looking to +z.
const SERVANT = (() => {
  const both = (a, b, r0, r1) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)];
  const robe = S.blend(.1, S.limb([0, 1.2, 0], [0, .1, -.02], .24, .12), S.limb([-.16, 1.44, 0], [.16, 1.44, 0], .13), S.ellipsoid([.2, .2, .15], [0, 1.28, .04]));
  const folds = (x, y, z) => robe(x, y, z) + (1 - abs(sin(Math.atan2(x, z + .05) * 5 + noise(x * 3, y * 1.6, z * 3, 4) * 1.4))) * .035 * smooth(1.35, .9, y);
  const hood = S.carve(.03, S.blend(.07, S.ellipsoid([.16, .2, .18], [0, 1.74, .02]), S.limb([0, 1.9, -.06], [0, 1.5, -.12], .07, .17)), S.ellipsoid([.1, .14, .14], [0, 1.71, .17])), face = S.blend(.03, S.ellipsoid([.085, .12, .09], [0, 1.7, .09]), S.limb([0, 1.75, .17], [0, 1.68, .2], .016, .024));
  const arms = S.blend(.04, ...both([.27, 1.42, .02], [.3, 1.14, .1], .085, .075), ...both([.3, 1.14, .1], [.1, 1.2, .27], .075, .045)), disc = S.both((x, y, z) => hypot(x, y - 1.22) - .17, (x, y, z) => abs(z - .28) - .035), scroll = S.blend(.06, S.limb([0, .14, -.02], [0, .06, .16], .12, .1), S.ellipsoid([.12, .12, .12], [0, .1, .2]));
  return S.union(S.blend(.04, folds, arms, scroll), hood, face, disc);
})();
const carved = new Map();
// The figure meshed to about n triangles (kept: the same one serves many).
function servant(n) { if (!carved.has(n)) carved.set(n, carve(SERVANT, [-.45, -.08, -.35], [.45, 2, .42], n > 900 ? .024 : .036, n, { error: n > 200 ? .03 : .16, hard: 50 })); return carved.get(n); }
// The sleeping sun: a calm face with shut eyes on a disc, r = 1, looking to +z.
const SLEEPER = (() => {
  const pair = f => S.union(f(1), f(-1)), disc = S.blend(.05, S.ellipsoid([1, 1, .2]), S.move(S.torus(.97, .07), [0, 0, 0], 0, PI / 2));
  const head = S.blend(.09, S.ellipsoid([.56, .72, .34], [0, -.02, .08]), S.limb([0, .2, .4], [0, -.14, .54], .05, .1), pair(g => S.limb([g * .06, .24, .43], [g * .42, .25, .28], .075, .05)), pair(g => S.ellipsoid([.15, .13, .1], [g * .28, -.16, .3])), S.ellipsoid([.13, .1, .1], [0, -.5, .28]));
  const hollow = pair(g => S.ellipsoid([.17, .1, .12], [g * .25, .08, .47])), lids = pair(g => S.ellipsoid([.135, .075, .075], [g * .25, .06, .33])), lips = S.union(S.limb([-.12, -.3, .37], [.12, -.3, .37], .035), S.limb([-.09, -.36, .36], [.09, -.36, .36], .034));
  return S.carve(.02, S.blend(.025, disc, S.blend(.015, S.carve(.04, head, hollow), lids, lips)), pair(g => S.limb([g * .12, .02, .42], [g * .38, .03, .33], .022)), S.limb([-.14, -.33, .44], [.14, -.33, .44], .02));
})();
const sleeper = n => { const k = 's' + n; if (!carved.has(k)) carved.set(k, carve(SLEEPER, [-1.1, -1.1, -.3], [1.1, 1.1, .7], n > 700 ? .04 : .07, n, { error: n > 400 ? .02 : .12, hard: 45 })); return carved.get(k); };
// An arch-headed opening as an outline: its foot at (x, y), w wide, h to the springing.
const archway = (x, y, w, h, n = 6) => [[x - w / 2, y], [x + w / 2, y], ...Array.from({ length: n + 1 }, (_, k) => [x + cos(k / n * PI) * w / 2, y + h + sin(k / n * PI) * w / 2])];

/* ================================================================ the stern */
// The carved stern of one of the great ships, 10 m high, looking at you (+z): a gallery with arched windows, the sleeping
// sun in gold above it, servants of the sun at its corners. What is left of her goes back into the ground behind.
const GREAT = hullForm({
  beam: t => 3.5 * (1 - .16 * (1 - min(1, t * 3)) ** 2), sheer: t => 8 - 3.4 * smooth(0, .36, t), keel: () => 0, full: t => smooth(0, .3, t), stern: h => -12 + 1.1 * h - .5, bow: () => 12,
  mid: [[0, 0], [.6, .05], [1, .3], [.98, .6], [.84, 1]], end: [[0, 0], [.06, .16], [.8, .33], [1, .42], [.74, 1]]
});
parts.wreck_stern = ship(l => {
  const w = new Shape(), s = new Shape(), H = GREAT, r = rng(41), wale = .52, X = { at: [0, -1.5, -10.9], rot: [.1, PI / 2, .0] };
  // above the wale a board ends at its first break: what lay beyond it had nothing left to hang on
  const gone = (t, v, g) => { if (v > .5) for (let q = .02; q < t; q += .02) if (torn(q, v, g)) return true; return torn(t, v, g); };
  const torn = (t, v, g) => { const a = fbm(t * 24 / 2.6, v * 11 / 1.6, g * 5, 71, 3) + noise(t * 22, v * 18, g, 5) * .16; return t > .3 + .09 * noise(v * 8, g, 2, 3) || v > .5 && a > lerp(.38, .1, smooth(.05, .3, t)) || t > .1 && a > .5 - t; };
  strakes(s, H, { l, rows: by(l, 13, 6, 4), n: by(l, 18, 11, 8), from: 0, to: .4, gone, skin: livery(wale), seed: 24, spring: .5 });
  frames(s, H, { l, ts: by(l, span(.05, .36, 6), span(.08, .34, 3), []), tint: GREY, top: t => 1.05 - 1.6 * max(0, t - .12) + .2 * noise(t * 40, 1, 1, 2), seg: by(l, 7, 4, 3) });
  if (l < 2) for (const v of [wale, .74]) rail(s, H, { t0: 0, t1: .38, v, n: by(l, 9, 5), w: .3, d: .17, tint: v < .7 ? [.5, .48, .45] : [.62, .52, .3], layer: 'planks', gone: (t, q, g) => gone(t, v + .04, g) && gone(t, v - .04, g) });
  if (l < 2) { for (const [t, y] of [[.1, 4.5], [.2, 4.5], [.09, 6.6]]) { const p = H.at(t, H.vAt(t, y)); s.add(beam([p[0], y, p[2]], [p[0], y, -p[2]], .3, .3), 'planks', { tint: GREY }); } const m = blank(); for (let z = -3; z < 3.1; z += by(l, .5, 1)) timber([[-12, 4.7, z], [-12 + 24 * (.17 + .1 * abs(noise(z * 2, 1, 1, 3))), 4.7, z]], by(l, .46, .94), .1, [0, 1, 0], { seam: floor(abs(z) * 3) % 8, ends: [0, .7], m }); s.add(m, 'planks', { tint: GREY }); }
  if (l > 1) { const m = blank(); timber([[-12, 4.7, 0], [-7.2, 4.7, 0]], 5.6, .1, [0, 1, 0], { m }); s.add(m, 'planks', { tint: GREY }); }
  w.join(s, { rot: [0, PI / 2, 0] });                       // (from here on in the stern's own space: x across, y up, looking to +z)
  const f = new Shape(), half = y => H.at(0, H.vAt(0, y))[2], zAt = y => 12.5 - 1.1 * y / 8, lean = -Math.atan(1.1 / 8), Z = 12.5;   // the transom leans aft as it rises
  // the tuck below, black, plank over plank, and the rudder that hung there
  { const n = by(l, 6, 3, 2), m = blank(); for (let k = 0; k < n; k++) { const y0 = lerp(.9, 3.05, k / n), y1 = lerp(.9, 3.05, (k + 1) / n), a = max(.12, half(y0)), b = max(.12, half(y1)); quad(m, [-a, y0, .04], [a, y0, .04], [b, y1, 0], [-b, y1, 0], [0, 0, 1], [[-a, y0], [a, y0], [b, y1], [-b, y1]]); } f.add(m, 'hull', { tint: TAR });
    f.add(put(box(.26, 2.5, 1.15, l ? 0 : .05), { at: [.1, .1, .55], rot: [0, .32, .05] }), 'planks', { tint: [.7, .66, .6] }); if (l < 2) for (const y of [1.1, 2.6]) f.add(box(.42, .14, 1.0), 'verdigris', { at: [.1, y, .42], rot: [0, .32, 0] }); }
  // the white face, pierced for its windows
  const low = [-1, 0, 1].flatMap(k => [k * 1.9 - .47, k * 1.9 + .47]).map(x => x * .92), upper = [-2.12, -1.52, 1.52, 2.12];
  if (l < 2) {
    const side = [3, 3.8, 4.6, 5.4, 6.2, 7, 7.8].filter((_, k) => !l || k % 2 === 0), edge = side.map(y => half(y) + .04), out = [...side.map((y, k) => [edge[k], y]), ...side.map((y, k) => [-edge[k], y]).reverse()];
    const wins = [...low.map(x => archway(x, 3.55, .58, .95, by(l, 6, 3))), ...upper.map(x => archway(x, 5.75, .42, .75, by(l, 6, 3)))];
    f.add(extrude(out, .22, { holes: wins.map(h => h.slice().reverse()) }), 'planks', { at: [0, 0, .02], tint: (x, y, z, nx, ny, nz) => nz > .5 ? mul(LIME, .92 + .12 * noise(x * 2, y * .7, 1, 3)) : mul(GREY, .7) });
    const dark = blank(); quad(dark, [-3.1, 3, 0], [3.1, 3, 0], [2.5, 7.8, 0], [-2.5, 7.8, 0], [0, 0, 1], [[0, 0], [6, 0], [6, 5], [0, 5]]); f.add(dark, 'planks', { at: [0, 0, -.5], tint: [.1, .09, .08] });
    // frames about the windows, sills under them, a shutter left on one
    const m = blank(); for (const [k, h] of wins.entries()) { const big = k < 6, P = [h[1], ...h.slice(2), h[0]].map(p => [p[0], p[1], .17]), c = [(h[0][0] + h[1][0]) / 2, h[0][1] + (big ? .7 : .5), .17]; timber(P, .1, .13, P.map(p => unit(sub(p, c))), { m, caps: false, seam: k % 8 }); timber([[h[0][0] - .1, h[0][1] - .04, .2], [h[1][0] + .1, h[1][1] - .04, .2]], .2, .12, [0, 1, 0], { m }); }
    if (!l) f.add(m, 'planks', { tint: [.98, .82, .42] }); f.add(put(box(.56, 1.2, .05), { at: [low[4] + .52, 3.6, .42], rot: [0, 1.05, .06] }), 'planks', { tint: OLD });
  } else { const m = blank(); quad(m, [-half(3), 3, 0], [half(3), 3, 0], [half(5.3), 5.3, 0], [-half(5.3), 5.3, 0], [0, 0, 1], [[0, 0], [6, 0], [6, 2.3], [0, 2.3]]); quad(m, [-half(5.3), 5.3, 0], [half(5.3), 5.3, 0], [half(7.8), 7.8, 0], [-half(7.8), 7.8, 0], [0, 0, 1], [[0, 0], [6, 0], [6, 2.3], [0, 2.3]]); quad(m, [half(3), 3, -.05], [-half(3), 3, -.05], [-half(7.8), 7.8, -.05], [half(7.8), 7.8, -.05], [0, 0, -1], [[0, 0], [6, 0], [6, 5], [0, 5]]); f.add(m, 'planks', { at: [0, 0, .1], tint: (x, y) => mul(LIME, y < 5 ? 1 : 1.45) }); }
  // cornices: a heavy carved sill, one over the gallery, one under the crest; the frieze between is cut with sun signs
  const bar = (y, h, d, layer, tint, e = .18) => { const b = half(y) + e; layer === 'planks' ? f.add(beam([-b, y + h / 2, d / 2 - .12], [b, y + h / 2, d / 2 - .12], d, h), layer, { tint }) : f.add(box(b * 2, h, d), layer, { at: [0, y, d / 2 - .12], tint }); };
  bar(2.86, .3, .62, 'planks', [.98, .82, .42]); bar(5.14, .2, .5, 'planks', [.98, .82, .42]); if (l < 2) { bar(2.62, .22, .42, 'planks', TAR); bar(5.36, .3, .26, 'glyph', [1.05, 1, .9], .06); } bar(7.62, .26, .55, 'planks', [.98, .82, .42]);
  // the balcony: floor, turned balusters, a rail that has sagged where three of them are gone
  { const y0 = 3.14, z0 = .95, R = 2.95; f.add(box(R * 2 + .3, .16, 1.05), 'planks', { at: [0, y0, .55], tint: mul(LIME, .8) });
    if (l < 2) for (const x of [-2.6, -1.3, 0, 1.3, 2.6]) f.add(timber([[x, 2.55, .22], [x, 2.75, .62], [x, 3.12, .95]], .2, .24, [0, -1, 1]), 'planks', { tint: [.98, .82, .42] });
    const line = by(l, [-R, -1.6, -.2, .35, .9, 1.5, 2.2, R], [-R, .3, .9, 1.5, R], [-R, R]).map(x => [x, y0 + .98 - .22 * smooth(1.2, .1, abs(x - .85)), z0]); f.add(timber(line, .2, .13, [0, 1, 0]), 'planks', { tint: LIME }); for (const g of [1, -1]) f.add(timber([[g * R, y0 + .98, z0], [g * R, y0 + .98, .1]], .18, .13, [0, 1, 0]), 'planks', { tint: LIME });
    if (l < 2) for (let k = 0; k <= by(l, 17, 8); k++) { const x = lerp(-R, R, k / by(l, 17, 8)); if (x > .4 && x < 1.3) continue; f.add(lathe(by(l, [[.055, 0], [.04, .12], [.085, .32], [.04, .56], [.055, .86]], [[.06, 0], [.06, .86]]), by(l, 5, 3), { hard: 60 }), 'planks', { at: [x, y0 + .14, z0], tint: LIME }); } }
  // the sleeping sun, and the crest: half a sun rising over a wave of carved foam
  { const c = [0, 6.45, .2]; f.join(sun(1.55, l, { lost: [6, 11], tint: [.9, .9, .85] }), { at: c }); if (l < 2) f.add(sleeper(by(l, 640, 260)), 'gold', { at: [0, 6.45, .3], scale: .8, tint: (x, y, z) => mul(GILT, .55 + .75 * smooth(6.4, 7.2, y + z * .6)) }); }
  { const b = half(7.8), n = by(l, 26, 12, 4), top = x => 8.02 + (l > 1 ? .5 : .28) * (1 - (x / b) ** 2) + (l ? .06 : .13) * abs(sin(x * 4.1 + .4)), xs = span(-b, b, n), out = [[-b, 7.78], [b, 7.78], ...xs.slice().reverse().map(x => [x, x > 1.35 && x < 2.05 ? 7.95 + .1 * noise(x * 9, 1, 1, 3) : top(x)])]; f.add(extrude(out, .16), 'planks', { at: [0, 0, .06], tint: LIME });
    const q = by(l, 14, 8, 5), arc = Array.from({ length: q + 1 }, (_, k) => [cos(k / q * PI) * .72, sin(k / q * PI) * .72]); f.add(extrude(arc, .2), 'gold', { at: [-.05, 8.3, .1], rot: [0, 0, .04], tint: GILT }); const m = blank(); for (let k = 0; k < 7; k++) { if (k === 5 || l > 1 && k % 2) continue; const a = (k + .5) / 7 * PI, p = (d, e, z) => [cos(a) * d - sin(a) * e, sin(a) * d + cos(a) * e, z], e = .13; for (const g of [1, -1]) quad(m, p(.78, 0, .1), p(1.22, 0, .02), p(1.22, .01 * g, 0), p(.78, e * g, 0), [0, 0, 1], [[0, 0], [.1, 0], [.1, .3], [0, .3]]); quad(m, p(.78, e, 0), p(.78, -e, 0), p(1.22, -.01, 0), p(1.22, .01, 0), [0, 0, -1], [[0, 0], [.1, 0], [.1, .3], [0, .3]]); } f.add(m, 'gold', { at: [-.05, 8.3, .1], rot: [0, 0, .04], tint: mul(GILT, .9) }); }
  // servants of the sun at the corners of both storeys; one is gone
  if (l < 2) for (const [x, y, k] of [[-half(4.2) + .02, 3.32, 1], [half(4.2) - .02, 3.32, 1], [-half(6.4) + .06, 5.62, .98], [-1.02, 5.62, .8], [1.04, 5.62, .8]]) if (y < 5 || x < 0 || k < .9) f.add(servant(by(l, k > .9 ? 280 : 200, 70)), 'planks', { at: [x, y, .3], rot: [0, x * .1, 0], scale: k * (y < 5 ? .92 : 1), tint: (a, b, c) => mul(y < 5 ? LIME : [1.2, .98, .5], .8 + .25 * smooth(.3, .6, c)) });
  w.join(f, { at: [0, 0, Z], rot: [lean, 0, 0] });
  const t = new Shape(); t.join(w, { at: [.2, -1.55, -10.6], rot: [-.07, .0, -.085] });
  const base = [[-3.5, -7.4], [-3.5, -4.4], [-3.2, -1], [-1.9, 1.2], [.2, 2.1], [2.2, 1.2], [3.6, -1], [3.8, -4.4], [3.7, -7.4]], more = []; base.forEach((p, k) => { if (k && l < 1) more.push([(p[0] + base[k - 1][0]) / 2, (p[1] + base[k - 1][1]) / 2]); more.push(p); }); bank(t, l > 1 ? base.filter((_, k) => k % 2 === 0) : more, { h: 1, d: 2, side: -1, l, seed: 9, inn: .6 });
  if (l < 1) { const spots = []; for (let k = 0; k < 12; k++) { const a = r.range(.02, .28), v = r.range(.14, .45), g = r() < .5 ? -1 : 1; if (gone(a, v, g)) continue; const Y = { rot: [0, PI / 2, 0] }, Q = { at: [.2, -1.55, -10.6], rot: [-.07, 0, -.085] }, p = moved(moved(H.side(add(H.at(a, v), H.normal(a, v), .03), g), Y), Q); if (p[1] > .3) spots.push({ p, n: turned(turned(H.side(H.normal(a, v), g), Y), Q), r: r.range(.12, .36), kind: r() < .3 ? 1 : 0 }); } growth(t, spots, l); }
  age(t, { foot: 1.4, seed: 17, streak: .4 }); return t.shade({ reach: 2.2, dark: .2, rays: l ? 24 : 40 });
});

/* ================================================================ the steamers */
// Two iron ships that no city built: the sea carried them here from elsewhere. Plates on frames, rusted to lace; amidships
// the plates are gone on both sides and one walks through the hold. Long along x, bow to +x.
const IRON = { black: [.5, .52, .57], red: [1.9, .8, .58], rust: RUST, paint: [1.12, 1.1, 1.02], deck: [.85, .8, .75] };
// Rust runs down from every edge of white paint: `bone` for the paint (it flakes and stains by itself), browner toward the foot.
const painted = (y0, h, seed = 3) => (x, y, z, nx, ny) => { const k = smooth(.1, .5, noise(x * 1.7, y * .3, z * 1.7, seed) + .55 * smooth(h, 0, y - y0) - .1), d = ny > .6 ? .7 : 1; return mul(mix3([.95, .96, .95], [.42, .2, .1], k), d); };
// A house of plates: w x h x d, open at the bottom, its walls pierced by windows { side: 0 front (+z), 1 back, 2 right (+x), 3
// left; x, y, w, h, round }. Both sides of every wall are there.
function cabin(s, w, h, d, holes, o, { layer = 'bone', tint, roof = true, l = 0, eave = .18, gone = [] } = {}) {
  const walls = [[w, [0, 0, d / 2], 0], [w, [0, 0, -d / 2], PI], [d, [w / 2, 0, 0], PI / 2], [d, [-w / 2, 0, 0], -PI / 2]], c = new Shape();
  walls.forEach(([wide, at, yaw], k) => {
    if (gone.includes(k)) return; const out = [[-wide / 2, 0], [wide / 2, 0], [wide / 2, h], [-wide / 2, h]], hs = l > 1 ? [] : holes.filter(q => q.side === k).map(q => q.round ? span(0, TAU, by(l, 9, 6)).slice(1).map(a => [q.x + sin(a) * q.w / 2, q.y + cos(a) * q.w / 2]) : [[q.x - q.w / 2, q.y], [q.x - q.w / 2, q.y + q.h], [q.x + q.w / 2, q.y + q.h], [q.x + q.w / 2, q.y]]);
    if (l > 1) { const m = blank(); quad(m, [-wide / 2, 0, 0], [wide / 2, 0, 0], [wide / 2, h, 0], [-wide / 2, h, 0], [0, 0, 1], [[0, 0], [wide, 0], [wide, h], [0, h]]); c.add(m, layer, { at, rot: [0, yaw, 0] }); return; }
    c.add(extrude(out, .07, { holes: hs }), layer, { at, rot: [0, yaw, 0] });
  });
  if (roof) c.add(box(w + eave * 2, .09, d + eave * 2), layer, { at: [0, h, 0] });
  for (const g of c.groups.values()) for (let k = 0; k < g.c.length; k += 4) { const v = k / 4 * 3, t = tint ? tint(g.p[v], g.p[v + 1], g.p[v + 2], g.n[v], g.n[v + 1], g.n[v + 2]) : [1, 1, 1]; for (let j = 0; j < 3; j++) g.c[k + j] = t[j]; }
  s.join(c, o);
}
// A ventilator: a pipe with its cowl turned aside.
const cowl = (r, h, l) => l > 1 ? cylinder(r, h, 4) : tube([[0, 0, 0, r], [0, h * .62, 0, r], [0, h * .84, r * .5, r * 1.15], [0, h * .93, r * 1.7, r * 1.75]], by(l, 8, 5), { cap: false });
// A hand rail along points, its posts bent; `lost` stretches of it are gone.
function handrail(s, pts, l, { h = 1, tint = IRON.rust, seed = 1, sag = .3 } = {}) {
  if (l) return; const r = rng(seed), top = pts.map(p => [p[0] + (r() - .5) * sag * .6, p[1] + h - r() * sag * .4, p[2] + (r() - .5) * sag]), m = [];
  pts.forEach((p, k) => { if (r() < .12) return; m.push(tube([[...p, .035], [...top[k], .03]], 3, { cap: false })); if (k + 1 < pts.length && r() < .72) m.push(tube([[...top[k], .032], [...top[k + 1], .032]], 3, { cap: false })); });
  s.add(merge(...m), 'iron', { tint });
}
// The hull of either: plates, frames, deck edge. open(t): how wide the sea has opened her side (0 closed .. 1 open to the rail).
function ironHull(s, H, l, { L, open, rows = by(l, 11, 6, 3), n = by(l, 26, 13, 6), ts, water = .58, fine = by(l, 150, 60, 24), seed, from = 0, to = 1 }) {
  const gone = (t, v, g) => {
    const x = t * L, y = v * 9, a = fbm(x / 3.2, y / 1.7, g * 6, seed, 4), b = noise(x / .8, y / .5, g, seed + 5) * .16, o = open(t, g);
    if (o > 0 && v > .1 && v < o + b * .6) return true; return v > .3 && a + b > lerp(.5, .2, smooth(.3, .6, v) * smooth(1, .7, v));
  };
  strakes(s, H, { l, rows, n, from, to, gone, seed, thick: .05, lap: .025, spring: .22, least: .02, laps: false, fine, skin: (v, g, inside) => ({ layer: 'iron', tint: inside ? [.62, .5, .42] : v < water ? IRON.red : v < water + .07 ? [1.5, 1.45, 1.35] : IRON.black }) });
  frames(s, H, { l, ts, w: .09, d: .24, inset: .05, layer: 'iron', tint: [.8, .62, .5], seg: by(l, 6, 3, 2) });
  if (l < 2) rail(s, H, { t0: from, t1: to, v: .995, n: by(l, 22, 11), w: .2, d: .1, off: .02, layer: 'iron', tint: IRON.black, gone: (t, v, g) => gone(t, v, g) });
  return gone;
}
const STEAM = hullForm({
  beam: t => 4.1 * max(.03, 1 - (t > .5 ? abs(2 * t - 1) ** 4 : .97 * abs(2 * t - 1) ** 6)) ** .7, sheer: t => 6 + (t > .5 ? 1.7 * (2 * t - 1) ** 2.2 : .8 * (1 - 2 * t) ** 2.4), keel: t => t < .1 ? 2.6 * (1 - t / .1) ** 1.6 : 0, full: t => 1 - abs(2 * t - 1) ** (t > .5 ? 2.6 : 2.2),
  stern: h => -23 + 2.2 * (1 - h) ** 1.4, bow: h => 23 - 1.5 * (1 - h),
  mid: [[0, 0], [.6, 0], [.94, .05], [1, .2], [1, .6], [1, 1]], end: [[0, 0], [.2, .2], [.42, .42], [.68, .7], [1, 1]]
});
parts.steamer_a = ship(l => {
  const w = new Shape(), s = new Shape(), H = STEAM, L = 46, seed = 81, r = rng(3), deck = t => H.at(t, 1)[1] - .95, zd = t => H.at(t, H.vAt(t, deck(t)))[2] - .08, X = t => lerp(-23, 23, t);
  const open = (t, g) => { const d = abs(t - .595); return d < .06 ? .9 * (1 - (d / .06) ** 6) ** .5 : 0; };
  const gone = ironHull(s, H, l, { L, open, seed, ts: by(l, [...span(.05, .5, 11), .548, .642, ...span(.68, .95, 7)], [...span(.1, .5, 5), .548, .642, ...span(.7, .92, 3)], []) });
  // decks: plates over the beams, a hatch before and one abaft the bridge, holes rusted through
  { const m = blank(), nz = by(l, 6, 3, 1), nx = by(l, 34, 16, 6), hatch = (t, u) => abs(u - .5) < .27 && (t > .55 && t < .68 || t > .74 && t < .82); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const t0 = lerp(.03, .97, i / nx), t1 = lerp(.03, .97, (i + 1) / nx), u0 = j / nz, u1 = (j + 1) / nz, tm = (t0 + t1) / 2, um = (u0 + u1) / 2; if (l < 2 && (hatch(tm, um) || fbm(tm * 15, um * 3, 2, 17, 3) > .3)) continue; const P = (t, u) => [X(t), deck(t), lerp(-1, 1, u) * zd(t)], a = P(t0, u0), b = P(t1, u0), c = P(t1, u1), d = P(t0, u1), U = [a, b, c, d].map(p => [p[0], p[2]]); quad(m, a, b, c, d, [0, 1, 0], U); if (l < 2) quad(m, a, b, c, d, [0, -1, 0], U); }
    s.add(m, 'iron', { tint: IRON.deck });
    if (l < 2) { const q = blank(); for (const t of by(l, span(.1, .92, 16), span(.12, .9, 7))) timber([[X(t), deck(t) - .14, -zd(t)], [X(t), deck(t) - .14, zd(t)]], .1, .24, [0, 1, 0], { caps: false, m: q }); s.add(q, 'iron', { tint: [.8, .62, .5] });
      for (const [a, b] of [[.55, .68], [.74, .82]]) { const x0 = X(a), x1 = X(b), z = zd((a + b) / 2) * .54, y = deck((a + b) / 2); for (const e of [[x0, -z, x0, z], [x1, -z, x1, z], [x0, -z, x1, -z], [x0, z, x1, z]]) s.add(beam([e[0], y + .35, e[1]], [e[2], y + .35, e[3]], .1, .8), 'iron', { tint: IRON.rust }); } } }
  // the bridge: three storeys, the lowest across the ship; windows without glass; a wing broken down
  const bx = -4.2, by0 = deck(.4), row = (side, n, wide, y, a, b, roundOnes = false) => Array.from({ length: n }, (_, k) => ({ side, x: (k + .5 - n / 2) * wide, y, w: a, h: b, round: roundOnes })), door = (side, x) => ({ side, x, y: .12, w: .75, h: 1.85 });
  cabin(s, 9.4, 2.6, 6.6, [...row(0, 5, 1.75, 1.2, .5, .5, true), door(0, -4), ...row(1, 5, 1.75, 1.2, .5, .5, true), door(1, 4), ...row(2, 3, 1.7, 1.2, .5, .5, true), door(3, 0)], { at: [bx, by0, 0] }, { l, tint: painted(0, 2.6, 5) });
  cabin(s, 5.6, 2.4, 5.4, [...row(0, 3, 1.6, .95, .8, .8), ...row(1, 3, 1.6, .95, .8, .8), ...row(2, 4, 1.25, .95, .8, .8), door(3, 1)], { at: [bx + 1.2, by0 + 2.65, 0] }, { l, tint: painted(0, 2.4, 6) });
  cabin(s, 3, 2.2, 4.2, [...row(0, 2, 1.3, .9, .9, .8), ...row(1, 2, 1.3, .9, .9, .8), ...row(2, 3, 1.3, .9, 1, .8), door(3, 0)], { at: [bx + 2, by0 + 5.1, 0], rot: [0, 0, .02] }, { l, tint: painted(0, 2.2, 7), eave: .4 });
  if (l < 2) { for (const g of [1, -1]) s.add(box(1.9, .1, 1.7), 'bone', { at: [bx + 2.3, by0 + 5, g * 3.4], rot: [g > 0 ? .5 : 0, 0, 0], tint: [.6, .5, .42] }); }
  // funnel: it leans, its cap is eaten; ventilators; the boat davits, empty
  { const f = lathe(by(l, [[1.08, 0], [1.02, .5], [.98, 3], [1.05, 3.1], [1.05, 4], [.98, 4.1], [.96, 5.6], [.86, 5.6], [.88, 3]], [[1.05, 0], [1.02, 4], [.96, 5.6], [.86, 5.6], [.88, 3]], [[1.05, 0], [.96, 5.6]]), by(l, 16, 9, 6), { hard: 35 }), bent = l ? f : warp(f, (x, y, z) => { const k = max(0, noise(Math.atan2(x, z) * 1.6, 2, 1, 4) - .05) * smooth(4.6, 5.6, y); return [x * (1 - k * .5), y - k * 1.6, z * (1 - k * .5)]; }, 35);
    s.add(bent, 'iron', { at: [bx - 3.1, by0 + 2.5, 0], rot: [.05, 0, .16], tint: (x, y) => y > by0 + 5.55 && y < by0 + 6.6 ? [1.8, 1.5, 1] : IRON.black }); if (l < 2) for (const [x, z, a] of [[bx - 4.1, 2.2, .7], [bx - 4.2, -2.1, 2.4], [bx - 1.6, 2.3, -.4]]) s.add(cowl(.3, 2.1, l), 'iron', { at: [x, by0 + 2.6, z], rot: [0, a, 0], tint: painted(by0 + 2.6, 1.5) });
    if (l < 1) { for (const [x, g] of [[bx - 3.4, 1], [bx - 1, 1], [bx - 3.4, -1], [bx - 1.2, -1]]) s.add(tube([[x, by0 + 2.6, g * 3.1, .07], [x, by0 + 4.1, g * 3.2, .07], [x + .1, by0 + 4.8, g * 3.7, .06], [x + .1, by0 + 4.9, g * 4.3, .05]], 4), 'iron', { tint: IRON.rust }); } }
  // masts: bare poles, both leaning; a derrick has fallen along the fore deck
  s.add(tube([[X(.715), deck(.7) - 2, 0, .3], [X(.715) + .5, deck(.7) + 5, .15, .24], [X(.715) + 1.4, deck(.7) + 11.2, .5, .14]], by(l, 8, 5, 3)), 'iron', { tint: IRON.rust }); s.add(tube([[X(.13), deck(.13), 0, .24], [X(.13) - 1.1, deck(.13) + 7.4, -.5, .13]], by(l, 7, 5, 3)), 'iron', { tint: IRON.rust });
  if (l < 2) s.add(tube([[X(.71), deck(.7) + 1.1, -.6, .16], [X(.86), deck(.86) + .55, -2.2, .18], [X(.935), deck(.93) + .3, -2.9, .12]], by(l, 6, 4)), 'iron', { tint: IRON.rust });
  // forecastle and poop, a windlass, hawse holes with the anchor still home
  if (l < 2) { const m = blank(); for (const [a, b, e] of [[.83, .985, 1], [.012, .15, 0]]) { const N = by(l, 6, 3); for (let k = 0; k < N; k++) { const t0 = lerp(a, b, k / N), t1 = lerp(a, b, (k + 1) / N), P = (t, g) => [X(t), H.at(t, 1)[1] - .02, g * max(.05, H.at(t, 1)[2] - .05)]; quad(m, P(t0, -1), P(t1, -1), P(t1, 1), P(t0, 1), [0, 1, 0], [P(t0, -1), P(t1, -1), P(t1, 1), P(t0, 1)].map(p => [p[0], p[2]])); } const t = e ? a : b, z = H.at(t, 1)[2] - .05, y0 = deck(t), y1 = H.at(t, 1)[1] - .02; quad(m, [X(t), y0, -z], [X(t), y0, z], [X(t), y1, z], [X(t), y1, -z], [e ? -1 : 1, 0, 0], [[-z, y0], [z, y0], [z, y1], [-z, y1]]); } s.add(m, 'iron', { tint: IRON.deck });
    s.add(cylinder(.42, 1.7, by(l, 9, 6)), 'iron', { at: [X(.9), H.at(.9, 1)[1] + .55, .85], rot: [-PI / 2, 0, 0], tint: IRON.rust }); for (const z of [.85, -.85]) s.add(box(.7, .9, .14), 'iron', { at: [X(.9), H.at(.9, 1)[1], z], tint: IRON.black });
    for (const g of [1, -1]) { const t = .955, p = H.at(t, .86), N = H.normal(t, .86); s.add(tube([[...H.side(add(p, N, .02), g), .3], [...H.side(add(p, N, .16), g), .22]], by(l, 8, 5)), 'iron', { tint: IRON.black }); if (l < 1 && g > 0) { const q = add(p, N, .22); s.add(tube([[q[0], q[1] + .1, q[2], .09], [q[0] + .05, q[1] - 1.1, q[2] - .12, .09]], 5), 'iron', { tint: IRON.rust }); s.add(tube([[q[0] - .55, q[1] - .75, q[2], .03], [q[0] - .3, q[1] - 1.12, q[2] - .05, .1], [q[0] + .05, q[1] - 1.24, q[2] - .1, .12], [q[0] + .4, q[1] - 1.12, q[2] - .15, .1], [q[0] + .62, q[1] - .75, q[2] - .2, .03]], 5), 'iron', { tint: IRON.rust }); } } }
  // portholes: rims and black glass
  if (l < 1) { const glass = [], rim = []; for (const g of [1, -1]) for (const t of [.17, .21, .25, .29, .33, .37, .41, .45, .7, .75, .8]) { if (gone(t, .8, g)) continue; const p = H.side(add(H.at(t, .8), H.normal(t, .8), .035), g), yaw = g > 0 ? 0 : PI; rim.push(put(lathe([[.24, 0], [.24, .05], [.16, .05]], 8), { at: p, rot: [PI / 2 * 1, 0, 0] })); if (g < 0) rim[rim.length - 1] = put(lathe([[.24, 0], [.24, .05], [.16, .05]], 8), { at: p, rot: [-PI / 2, 0, 0] }); glass.push(put(lathe([[.17, .01], [0, .012]], 8), { at: p, rot: [g > 0 ? PI / 2 : -PI / 2, 0, 0] })); } s.add(merge(...rim), 'iron', { tint: IRON.rust }); s.add(merge(...glass), 'iron', { tint: [.07, .07, .08] }); }
  // screw (three blades) and rudder
  { const c = [X(.045), 1.55, 0]; if (l < 2) { s.add(cylinder(.24, 1.1, by(l, 7, 5)), 'verdigris', { at: [c[0] + .4, c[1], 0], rot: [0, 0, PI / 2], tint: [.9, .85, .75] }); for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + .5; s.add(skewed(a, l), 'verdigris', { at: c, tint: [.9, .85, .75] }); } } s.add(put(box(1.7, 3.6, .16), { at: [c[0] - 1.35, -.2, .1], rot: [0, .35, 0] }), 'iron', { tint: IRON.red }); }
  { const pts = g => span(.2, .5, 9).map(t => [X(t), H.at(t, 1)[1], g * (H.at(t, 1)[2] - .05)]); handrail(s, pts(1), l, { seed: 4 }); handrail(s, pts(-1), l, { seed: 9 }); handrail(s, span(.86, .985, 5).map(t => [X(t), H.at(t, 1)[1], H.at(t, 1)[2] - .05]), l, { seed: 12 }); handrail(s, span(-2.6, 2.6, 4).map(z => [bx + 4, by0 + 5.1, z]), l, { seed: 2 }); }
  const Q = { at: [0, -1.55, 0], rot: [.19, 0, -.028] }; w.join(s, Q);
  const tb = by(l, span(.05, .98, 18), span(.05, .98, 10), span(.06, .97, 5)); for (const g of [1, -1]) { let run = []; const flush = () => { if (run.length > 1) bank(w, run, { h: g > 0 ? .9 : 1.3, d: g > 0 ? 1.9 : 2.8, side: g, l, seed: 11 + g }); run = []; }; const line = waterline(H, Q, g, tb, .1); tb.forEach((t, k) => { if (abs(t - .595) < .064) flush(); else run.push(line[k]); }); flush(); }
  age(w, { foot: 1.3, crust: .4, seed: 23, streak: .45, patch: .3, size: 1.6 }); return w.shade({ reach: 4, dark: .2, rays: l ? 20 : 32 });
});
// One blade of a screw, turned to the angle a about the x axis.
function skewed(a, l) { const m = kitSheet((u, v) => { const y = .2 + v * 1.15, w = .5 * sin(PI * (.18 + v * .78)), k = (u - .5) * 2 * w, tw = .9 - v * .5; const p = [k * sin(tw), y, k * cos(tw)]; return [p[0], p[1] * cos(a) - p[2] * sin(a), p[1] * sin(a) + p[2] * cos(a)]; }, by(l, 3, 2), by(l, 4, 2)); const n = normals(m, 180); return n; }

// A fishing steamer, 28 m, the way they stand on the Aral: bow high, wheelhouse aft, and the plates of her waist cut away, so
// that only the frames are left there and one walks between them through her.
const TRAWLER = hullForm({
  beam: t => 3.1 * max(.03, 1 - (t > .5 ? abs(2 * t - 1) ** 2.7 : .9 * abs(2 * t - 1) ** 5)) ** .75, sheer: t => 4.3 + (t > .45 ? 3 * ((t - .45) / .55) ** 1.9 : .5 * (1 - 2 * t) ** 2), keel: t => t < .12 ? 1.8 * (1 - t / .12) ** 1.5 : 0, full: t => 1 - abs(2 * t - 1) ** (t > .5 ? 1.8 : 2.4),
  stern: h => -14 + 1.7 * (1 - h) ** 1.5, bow: h => 14 - 2.8 * (1 - h) ** 1.3,
  mid: [[0, 0], [.5, .05], [.88, .17], [.99, .4], [1, .7], [1, 1]], end: [[0, 0], [.15, .2], [.34, .42], [.62, .7], [1, 1]]
});
parts.steamer_b = ship(l => {
  const w = new Shape(), s = new Shape(), H = TRAWLER, L = 28, seed = 144, deck = t => H.at(t, 1)[1] - .85, X = t => lerp(-14, 14, t), zd = t => H.at(t, H.vAt(t, deck(t)))[2] - .07;
  const open = t => { const d = abs(t - .54); return d < .15 ? .9 * (1 - (d / .15) ** 5) ** .5 : 0; };
  const gone = ironHull(s, H, l, { L, open, rows: by(l, 10, 5, 3), n: by(l, 20, 10, 6), water: .5, seed, fine: by(l, 110, 50, 24), ts: by(l, [.08, .15, .22, .29, .36, ...span(.43, .65, 3), .72, .79, .86, .93], [.15, .29, ...span(.43, .65, 3), .79], span(.43, .65, 2)) });
  { const m = blank(), nz = by(l, 5, 3, 1), nx = by(l, 24, 12, 5); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const t0 = lerp(.03, .8, i / nx), t1 = lerp(.03, .8, (i + 1) / nx), tm = (t0 + t1) / 2, um = (j + .5) / nz; if (l < 2 && (abs(um - .5) < .25 && tm > .56 && tm < .69 || fbm(tm * 10, um * 3, 5, 19, 3) > .22)) continue; const q = [[t0, j], [t1, j], [t1, j + 1], [t0, j + 1]].map(([t, u]) => [X(t), deck(t), lerp(-1, 1, u / nz) * zd(t)]), U = q.map(p => [p[0], p[2]]); quad(m, ...q, [0, 1, 0], U); if (l < 2) quad(m, ...q, [0, -1, 0], U); } s.add(m, 'iron', { tint: IRON.deck });
    if (l < 2) { const q = blank(); for (const t of by(l, span(.08, .78, 10), span(.1, .76, 5))) timber([[X(t), deck(t) - .12, -zd(t)], [X(t), deck(t) - .12, zd(t)]], .1, .2, [0, 1, 0], { caps: false, m: q }); s.add(q, 'iron', { tint: [.8, .62, .5] }); const x0 = X(.56), x1 = X(.69), z = zd(.6) * .5, y = deck(.62) + .25; for (const e of [[x0, -z, x0, z], [x1, -z, x1, z], [x0, -z, x1, -z], [x0, z, x1, z]]) s.add(beam([e[0], y, e[1]], [e[2], y, e[3]], .1, .7), 'iron', { tint: IRON.rust }); } }
  // forecastle
  { const N = by(l, 5, 3, 1), m = blank(), P = (t, g) => [X(t), H.at(t, 1)[1] - .03, g * max(.05, H.at(t, 1)[2] - .05)]; for (let k = 0; k < N; k++) { const q = [[k, -1], [k + 1, -1], [k + 1, 1], [k, 1]].map(([j, g]) => P(lerp(.8, .985, j / N), g)); quad(m, ...q, [0, 1, 0], q.map(p => [p[0], p[2]])); } const z = H.at(.8, 1)[2] - .05, y0 = deck(.8), y1 = H.at(.8, 1)[1] - .03; quad(m, [X(.8), y0, -z], [X(.8), y0, z], [X(.8), y1, z], [X(.8), y1, -z], [-1, 0, 0], [[-z, y0], [z, y0], [z, y1], [-z, y1]]); s.add(m, 'iron', { tint: IRON.deck }); if (l < 2) { s.add(cylinder(.34, 1.4, by(l, 8, 6)), 'iron', { at: [X(.88), H.at(.88, 1)[1] + .45, .7], rot: [-PI / 2, 0, 0], tint: IRON.rust }); for (const g of [.7, -.7]) s.add(box(.55, .75, .12), 'iron', { at: [X(.88), H.at(.88, 1)[1], g], tint: IRON.black }); } }
  // deckhouse, wheelhouse, a thin funnel broken at half its height, a mast
  const row = (side, n, wide, y, a, b, r) => Array.from({ length: n }, (_, k) => ({ side, x: (k + .5 - n / 2) * wide, y, w: a, h: b, round: r })), y0 = deck(.25), at = X(.25);
  cabin(s, 6.4, 2.2, 3.9, [...row(0, 3, 1.5, 1.2, .42, .42, true), { side: 0, x: 2.5, y: .1, w: .7, h: 1.75 }, ...row(1, 4, 1.5, 1.2, .42, .42, true), { side: 3, x: 0, y: .1, w: .7, h: 1.75 }, ...row(2, 2, 1.7, 1.2, .42, .42, true)], { at: [at, y0, 0] }, { l, tint: painted(0, 2.2, 15) });
  cabin(s, 2.7, 2.15, 3.1, [...row(0, 2, 1.15, .95, .75, .7), ...row(1, 2, 1.15, .95, .75, .7), ...row(2, 3, .95, .95, .7, .7), { side: 3, x: .6, y: .1, w: .7, h: 1.75 }], { at: [at + 1.4, y0 + 2.25, 0], rot: [.02, 0, .03] }, { l, tint: painted(0, 2.15, 16), eave: .32 });
  s.add(warp(lathe(by(l, [[.62, 0], [.58, 2.7], [.5, 2.7], [.52, 1]], [[.62, 0], [.58, 2.7], [.5, 2.7], [.52, 1]], [[.62, 0], [.58, 2.7]]), by(l, 12, 7, 5), { hard: 35 }), (x, y, z) => [x, y - (y > 2 ? .7 * abs(noise(x * 2.2, 1, z * 2.2, 5)) : 0), z], 40), 'iron', { at: [at - 1.7, y0 + 2.2, 0], rot: [0, 0, .1], tint: IRON.black });
  s.add(tube([[X(.72), deck(.72) - .5, 0, .2], [X(.72) - .3, deck(.72) + 5, -.2, .15], [X(.72) - 1, deck(.72) + 8.6, -.55, .08]], by(l, 7, 5, 3)), 'iron', { tint: IRON.rust }); if (l < 1) { s.add(cowl(.22, 1.5, l), 'iron', { at: [at - 2.6, y0 + 2.25, 1.2], rot: [0, 1, 0], tint: IRON.rust }); for (const g of [1, -1]) handrail(s, span(.4, .56, 3).map(t => [X(t), H.at(t, 1)[1], g * (H.at(t, 1)[2] - .05)]), l, { seed: 21 + g }); handrail(s, span(.82, .985, 4).map(t => [X(t), H.at(t, 1)[1], H.at(t, 1)[2] - .05]), l, { seed: 25 }); handrail(s, span(.82, .985, 4).map(t => [X(t), H.at(t, 1)[1], .05 - H.at(t, 1)[2]]), l, { seed: 28 }); }
  s.add(put(box(1.2, 2.6, .13), { at: [X(.05) - .75, -.1, .1], rot: [0, -.4, 0] }), 'iron', { tint: IRON.red }); if (l < 2) for (let k = 0; k < 3; k++) s.add(skewed(k / 3 * TAU + .2, l), 'verdigris', { at: [X(.055), 1.1, 0], scale: .72, tint: [.9, .85, .75] });
  s.add(beam([X(.03), 0, 0], [X(.9), 0, 0], .22, .3), 'iron', { tint: IRON.red });
  const Q = { at: [0, -.75, 0], rot: [-.13, 0, .03] }; w.join(s, Q);
  const tb = by(l, span(.05, .97, 15), span(.05, .97, 8), span(.06, .97, 4)); for (const g of [1, -1]) { let run = []; const flush = () => { if (run.length > 1) bank(w, run, { h: g < 0 ? .8 : 1, d: 1.8, side: g, l, seed: 14 + g }); run = []; }; const line = waterline(H, Q, g, tb, .1); tb.forEach((t, k) => { if (open(t) > .2) flush(); else run.push(line[k]); }); flush(); }
  age(w, { foot: 1.2, crust: .4, seed: 27, streak: .45, patch: .3, size: 1.4 }); return w.shade({ reach: 3, dark: .2, rays: l ? 20 : 32 });
});

/* ================================================================ small boats */
const SKIFF = hullForm({
  beam: t => .82 * max(.05, 1 - (t > .45 ? ((t - .45) / .55) ** 2.4 : .42 * ((.45 - t) / .45) ** 2)) ** .8, sheer: t => .62 + (t > .4 ? .62 * ((t - .4) / .6) ** 2.4 : .12 * ((.4 - t) / .4) ** 2), keel: t => .12 * abs(2 * t - 1) ** 3, full: t => t < .5 ? .85 : 1 - ((t - .5) / .5) ** 1.6,
  stern: h => -2.3 - .12 * h, bow: h => 2.3 - .75 * (1 - h) ** 1.7,
  mid: [[0, 0], [.4, .03], [.78, .2], [.96, .55], [1, 1]], end: [[0, 0], [.3, .2], [.55, .42], [.78, .68], [1, 1]]
});
// A rowing boat 4.7 m long, bow to +x, black below and white above, with a little sun on her stem. q: its fineness, which may
// be less than the part's. holes(t, v, g): what is gone of it.
function skiff(q, { seed = 1, from = 0, to = 1, holes = () => false, thwarts = [.24, .46, .68], bare = false } = {}) {
  const s = new Shape(), H = SKIFF, r = rng(seed); strakes(s, H, { l: q, rows: by(q, 5, 3, 2), n: by(q, 9, 5, 3), from, to, gone: holes, seed, thick: .025, lap: .018, spring: .12, least: .09, fine: by(q, 48, 24, 12), laps: q < 1, skin: (v, g, inside) => inside ? { layer: 'planks', tint: [.95, .92, .85] } : v > .6 ? { layer: 'planks', tint: LIME } : { layer: 'hull', tint: TAR } });
  if (q < 1) frames(s, H, { l: 1, ts: span(.1, .86, 6).filter(t => t > from && t < to), w: .06, d: .045, inset: .025, seg: 4, tint: GREY });
  if (q < 2) { rail(s, H, { t0: from, t1: to, v: .99, n: by(q, 9, 5), w: .07, d: .05, off: .01, tint: OLD, gone: holes }); for (const t of thwarts) if (t > from && t < to) { const y = lerp(0, H.at(t, 1)[1], .72), p = H.at(t, H.vAt(t, y)); s.add(beam([p[0], y, p[2]], [p[0], y, -p[2]], .24, .035, { seam: floor(r() * 8) }), 'planks', { tint: GREY }); } }
  if (from === 0) { const m = blank(), N = by(q, 5, 3, 2), v = span(0, 1, N).map(v => H.at(0, v)); for (let k = 0; k < N; k++) { const a = v[k], b = v[k + 1], U = [[-a[2], a[1]], [a[2], a[1]], [b[2], b[1]], [-b[2], b[1]]]; quad(m, [a[0], a[1], -a[2]], [a[0], a[1], a[2]], [b[0], b[1], b[2]], [b[0], b[1], -b[2]], [-1, 0, 0], U); if (q < 2) quad(m, [a[0] + .03, a[1], -a[2]], [a[0] + .03, a[1], a[2]], [b[0] + .03, b[1], b[2]], [b[0] + .03, b[1], -b[2]], [1, 0, 0], U); } s.add(m, 'planks', { tint: [1.5, 1.45, 1.3] }); }
  if (q < 2) { s.add(timber(span(from, to, by(q, 5, 3)).map(t => [H.at(t, 0)[0], H.at(t, 0)[1] - .035, 0]), .07, .09, [0, 1, 0]), 'planks', { tint: [.6, .58, .54] }); if (to === 1) { const st = span(0, 1, by(q, 5, 3)).map(v => H.at(1, v)).map(p => [p[0] + .02, p[1], 0]), top = st[st.length - 1]; s.add(timber([...st, [top[0] + .05, top[1] + .3, 0]], .07, .12, [1, 0, 0], { soft: true }), 'planks', { tint: OLD }); if (!bare) s.join(sun(.2, max(1, q), { lost: [], rays: 9 }), { at: [top[0] + .12, top[1] + .32, 0], rot: [0, PI / 2, 0] }); } }
  else if (to === 1) { const a = H.at(1, 0), b = H.at(1, 1); s.add(timber([[a[0] + .02, a[1], 0], [b[0] + .07, b[1] + (bare ? .1 : .5), 0]], .09, .14, [1, 0, 0], { caps: false }), 'planks', { tint: OLD }); }
  return s;
}
// An oar 3 m long, along x, its blade at +x.
const oar = q => merge(pole([[-1.5, 0, 0, .028], [-1.2, 0, 0, .034], [.8, 0, 0, .03]], by(q, 5, 3, 3), { cap: false }), timber([[.75, 0, 0], [1.05, 0, 0], [1.5, 0, 0]], .15, .025, [0, 1, 0], { seam: 2 }));
const few = (t, v, g) => fbm(t * 7, v * 3, g * 3, 6, 2) > .56;
parts.boat_row = ship(l => { const w = new Shape(); w.join(skiff(l, { seed: 2, holes: (t, v, g) => few(t, v, g) && v > .4 }), { at: [0, -.06, 0], rot: [.2, .0, .02] }); if (l < 2) for (const [z, a] of [[.18, .06], [-.12, -.05]]) w.add(oar(l), 'planks', { at: [-.35, .62, z], rot: [0, a, -.03], tint: OLD }); bank(w, by(l, span(0, TAU, 14).slice(1), span(0, TAU, 9).slice(1), span(0, TAU, 5).slice(1)).map(a => [cos(a) * 1.75, .12 + sin(a) * .5]), { h: .2, d: .6, side: 1, closed: true, l, seed: 4 }); age(w, { foot: .5, size: .5, seed: 31 }); return w.shade({ reach: .9, dark: .28, rays: 32 }); });
parts.boat_upturned = ship(l => { const w = new Shape(); w.join(skiff(l, { seed: 5, holes: (t, v, g) => few(t + .3, v, g) || g > 0 && v < .55 && v > .2 && t > .5 && t < .64 }), { at: [0, .86, 0], rot: [PI + .13, 0, -.13] }); bank(w, by(l, span(0, TAU, 16).slice(1), span(0, TAU, 9).slice(1), span(0, TAU, 5).slice(1)).map(a => [cos(a) * 2.05, sin(a) * .72]), { h: .24, d: .7, side: 1, closed: true, l, seed: 6 }); if (l < 1) growth(w, [[-.8, .82, .25, .16], [.4, .86, -.12, .12], [.9, .72, .3, .1], [-1.5, .7, -.2, .13]].map(([x, y, z, r]) => ({ p: [x, y, z], n: [0, 1, z * 2], r, kind: r < .12 ? 1 : 0 })), l); age(w, { foot: .5, size: .5, seed: 32 }); return w.shade({ reach: .9, dark: .28, rays: 32 }); });
parts.boat_broken = ship(l => {
  const w = new Shape(), r = rng(12); w.join(skiff(l, { seed: 8, from: .34, holes: (t, v, g) => t < .42 + .16 * noise(v * 7, g * 3, 1, 4) + (g > 0 ? .08 * v : 0) || g > 0 && v > .8 && t > .56 && t < .74 || few(t, v, g) }), { at: [.3, -.08, 0], rot: [.3, .1, .06] }); w.join(skiff(l, { seed: 9, to: .3, thwarts: [.15], holes: (t, v, g) => t > .2 + .14 * noise(v * 6, g * 5, 3, 4) }), { at: [-.1, .02, -.5], rot: [-.95, -.5, -.1] });
  if (l < 2) { const m = blank(); for (let k = 0; k < by(l, 7, 4); k++) { const x = r.range(-1.6, .8), z = r.range(.5, 1.5) * (k % 3 ? 1 : -1), a = r.range(-.5, .5), L = r.range(.35, .8); timber([[x - cos(a) * L, .03, z - sin(a) * L], [x, .06, z], [x + cos(a) * L, .03 + r() * .16, z + sin(a) * L]], .15, .025, [0, 1, 0], { seam: k, ends: [.1, .15], m }); } w.add(m, 'planks', { tint: OLD }); }
  else { const m = blank(); timber([[-1.7, .05, 1.1], [.6, .08, .9]], .5, .03, [0, 1, 0], { caps: false, m }); timber([[-1.5, .06, -1.0], [-.4, .06, -.8]], .2, .03, [0, 1, 0], { caps: false, m }); w.add(m, 'planks', { tint: OLD }); }
  bank(w, by(l, span(0, TAU, 12).slice(1), span(0, TAU, 8).slice(1), span(0, TAU, 5).slice(1)).map(a => [.85 + cos(a) * 1.3, .1 + sin(a) * .5]), { h: .2, d: .6, side: 1, closed: true, l, seed: 9 }); age(w, { foot: .5, size: .5, seed: 33 }); return w.shade({ reach: .9, dark: .28, rays: 32 });
});
// Three of them put away one on another for a winter that never came: two upturned on the ground, one across them, slipped.
parts.boat_stack = ship(l => {
  const w = new Shape(), q = max(1, l); w.join(skiff(q, { seed: 14, holes: few }), { at: [0, .82, -.62], rot: [PI, .03, .1] }); w.join(skiff(q, { seed: 15, holes: (t, v, g) => few(t + .5, v, g), bare: true }), { at: [.1, .84, .86], rot: [PI + .1, PI - .06, -.09] }); w.join(skiff(l, { seed: 16, holes: (t, v, g) => few(t + .2, v, g) && v > .4 }), { at: [.1, .84, .12], rot: [.16, .09, -.03] });
  if (l < 2) for (const [z, a] of [[.3, .02], [.05, -.04], [-.12, .05]]) w.add(oar(q), 'planks', { at: [-.2, 1.5, z], rot: [0, a, .02], tint: OLD }); bank(w, by(l, span(0, TAU, 16).slice(1), span(0, TAU, 10).slice(1), span(0, TAU, 6).slice(1)).map(a => [cos(a) * 2, .1 + sin(a) * 1.35]), { h: .24, d: .7, side: 1, closed: true, l, seed: 8 }); age(w, { foot: .5, size: .5, seed: 34 }); return w.shade({ reach: 1, dark: .25, rays: 32 });
});

/* ================================================================ the quays */
// White blocks laid in courses, seen from the bottom of the harbour. at(u, y, d) -> [x, y, z]: where a point u metres along the
// wall, y up and d out of its face lies; out(u) -> the way the face looks. Every block has its own depth, its own piece of the
// marble, shaved edges where it is seen near, and here and there a corner knocked off or the whole block gone.
const WALL = 3.4, COURSE = .62, COPE = .3, CW = [1.02, 1, .95];
// The colours of a harbour wall: black weed as high as the water stood, salt below, rain and rust from above.
const quayTint = (seed = 1) => (x, y, z, nx, ny) => {
  const weed = smooth(2.5, 2.45, y) * smooth(.2, 1.5, y + .7 * noise(x * 1.6, 1, z * 1.6, seed + 2)), hang = smooth(-.5, .4, noise(x * 4.2, y * .5, z * 4.2, seed + 3)); let c = mul(CW, 1 + .16 * fbm(x * .7, y * .9, z * .7, seed + 4, 3));
  c = mix3(c, [.27, .255, .21], weed * (.62 + .3 * hang)); c = mix3(c, [.8, .76, .68], smooth(.7, .1, y) * .6); c = mul(c, 1 - .34 * smooth(.1, .55, noise(x * 2.4, y * .2, z * 2.4, seed + 6)) * smooth(3.4, 2, y) * (1 - abs(ny))); return ny > .6 ? mul(c, .96) : c;
};
function ashlar(m, { u0, u1, y0 = 0, y1 = WALL - COPE, block = 1.45, at, l, seed = 1, gone = () => false, joint = .035 }) {
  const n = max(1, round((y1 - y0) / COURSE)), r = rng(seed);
  for (let j = 0; j < n; j++) {
    const a = lerp(y0, y1, j / n), b = lerp(y0, y1, (j + 1) / n), k = max(1, round((u1 - u0) / block)), odd = j % 2, us = [u0]; for (let q = 1; q < k + odd; q++) us.push(lerp(u0, u1, clamp((q - odd * .5 + (r() - .5) * .22) / k))); us.push(u1);
    for (let q = 0; q + 1 < us.length; q++) {
      const p = us[q], e = us[q + 1], lost = gone((p + e) / 2, (a + b) / 2, j), d = lost ? -.42 : (r() - .5) * .05, c = lost ? 0 : joint * (.8 + r() * .7), O = [r() * 3, r() * 3], uv = (u, y) => [u + O[0], y + O[1]], U = (u, y, dd) => at(u, y, dd), mid = [(p + e) / 2, (a + b) / 2], N = sub(U(mid[0], mid[1], 1), U(mid[0], mid[1], 0)), Q = (A, B, C, D, no) => quad(m, U(...A), U(...B), U(...C), U(...D), no || N, [A, B, C, D].map(v => uv(v[0], v[1])));
      if (l) { const D = lost && l < 2 ? d : 0, E = [[p, a], [e, a], [e, b], [p, b]]; Q(...E.map(v => [...v, D])); if (D) for (let t = 0; t < 4; t++) { const A = E[t], B = E[(t + 1) % 4]; Q([...A, 0], [...B, 0], [...B, D], [...A, D], sub(U(mid[0], mid[1], 0), U((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0))); } continue; }     // (flush, stone by stone: there is nothing behind them, and one would see through between two that do not meet)
      const g = lost ? 0 : -.05, k0 = r(), hit = !lost && k0 < .16 ? r.range(.12, .3) : 0, I = [[p + c, a + c], [e - c, a + c], [e - c, b - c], [p + c, b - c]], E = [[p, a], [e, a], [e, b], [p, b]];
      if (hit) {                                              // a corner knocked off: the upper one on the left or the right
        const right = k0 < .08, X = right ? e : p, s = right ? -1 : 1, F = [[X + s * c, b - c - hit], [X + s * (c + hit * 1.2), b - c]], poly = right ? [I[0], I[1], F[0], F[1], I[3]] : [I[0], I[1], I[2], F[1], F[0]], id = poly.map(v => { const w = U(v[0], v[1], d), o = m.p.length / 3; m.p.push(...w); m.n.push(...unit(N)); m.uv.push(...uv(v[0], v[1])); return o; }); const S0 = sub(U(I[1][0], I[1][1], d), U(I[0][0], I[0][1], d)), S1 = sub(U(I[3][0], I[3][1], d), U(I[0][0], I[0][1], d)), ok = dot(cross(S0, S1), N) > 0; for (let t = 1; t + 1 < id.length; t++) m.i.push(id[0], id[ok ? t : t + 1], id[ok ? t + 1 : t]);
        Q([F[0][0], F[0][1], d], [F[1][0], F[1][1], d], [X, b, -.2], [X, b, -.2], add(N, [0, 1, 0], .6)); Q([X, F[0][1] - .02, g], [F[0][0], F[0][1], d], [X, b, -.2], [X, b, -.2]); Q([F[1][0], F[1][1], d], [F[1][0], b, g], [X, b, -.2], [X, b, -.2]);
      } else Q([...I[0], d], [...I[1], d], [...I[2], d], [...I[3], d]);
      if (lost) { const dep = -.42; for (let t = 0; t < 4; t++) { const A = E[t], B = E[(t + 1) % 4]; Q([...A, 0], [...B, 0], [...B, dep], [...A, dep], sub(U(mid[0], mid[1], 0), U((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0))); } }
      else for (let t = 0; t < 4; t++) { const A = E[t], B = E[(t + 1) % 4], C = I[(t + 1) % 4], D = I[t]; Q([...A, g], [...B, g], [...C, d], [...D, d], add(N, sub(U((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 0), U(mid[0], mid[1], 0)), .4)); }
    }
  }
}
// The coping: long slabs that stand out over the face, their upper edges worn round by ropes.
function coping(s, x0, x1, l, { seed = 5, z = 0, deep = 2.24, y = WALL - COPE, lost = [] } = {}) {
  const n = max(1, round((x1 - x0) / 2)), r = rng(seed); if (l > 1) { s.add(box(x1 - x0, COPE, deep), 'marble', { at: [(x0 + x1) / 2, y, z], tint: CW }); return; }
  for (let k = 0; k < n; k++) { if (lost.includes(k)) continue; const a = lerp(x0, x1, k / n), b = lerp(x0, x1, (k + 1) / n); for (const g of l ? [0] : [1, -1]) { const d = l ? deep : deep / 2 - .01; s.add(box(b - a - .012, COPE - r() * .03, d, l ? 0 : .045), 'marble', { at: [(a + b) / 2, y, z + g * d / 2 + (l ? 0 : (r() - .5) * .04)], rot: [0, (r() - .5) * .006, 0], tint: quayTint(seed + k) }); } }
}
// An iron ring in the wall, a staple, and the rust that has run from it.
function ring(s, p, l, yaw = 0) { if (l > 1) return; const c = [0, -.24, .1], n = by(l, 10, 7), pts = span(0, TAU, n).map(a => [c[0] + sin(a) * .26, c[1] + cos(a) * .26, c[2] + .05 * cos(a), .034]), g = new Shape(); g.add(tube(pts, by(l, 5, 3), { cap: false }), 'iron', { tint: [.8, .72, .66] }); if (l < 1) g.add(tube([[-.07, 0, -.05, .035], [-.07, 0, .12, .035], [.07, 0, .12, .035], [.07, 0, -.05, .035]], 4, { cap: false }), 'iron', { tint: [.8, .72, .66] }); s.join(g, { at: p, rot: [0, yaw, 0] }); }
// Weed dried brown: broad ribbons that hang from the joints (thin black ones read as needles).
function weed(s, at, us, l, seed = 1, long = 1) {
  if (l > 1) return; const m = blank(), r = rng(seed);
  for (const [u, y] of us) for (let k = 0; k < 4; k++) { const x = u + (k - 1.5) * .25 + r.range(-.1, .1), L = long * r.range(.35, .95), w = r.range(.05, .12), sway = r.range(-.1, .1); if (l) { const q = at(x + sway * .5, y - L * .92, .08); quad(m, at(x - w, y, .07), at(x + w, y, .07), q, q, sub(at(x, y, 1), at(x, y, 0)), [[0, 0], [.1, 0], [.05, 1], [.05, 1]]); continue; }     // (from afar a tongue for each)
    const P = [[x - w, y, .05], [x + w, y, .05], [x + w * .8 + sway * .6, y - L * .55, .09], [x - w * .8 + sway * .6, y - L * .55, .09], [x + sway, y - L, .06]].map(p => at(...p)), n = sub(at(x, y, 1), at(x, y, 0)); quad(m, P[0], P[1], P[2], P[3], n, [[0, 0], [.1, 0], [.1, .5], [0, .5]]); quad(m, P[3], P[2], P[4], P[4], n, [[0, .5], [.1, .5], [.05, 1], [.05, 1]]); } s.add(l ? m : merge(m, flip(m)), 'bark', { tint: (x, y, z) => mul([1.05, .9, .62], 1 + .4 * noise(x * 7, y * 3, z * 7, seed)), sway: .12 }); }
const quayFoot = (s, x0, x1, l, { h = .34, d = .9, z = 1, seed = 3 } = {}) => { for (const g of [1, -1]) { const xs = span(x0, x1, by(l, 12, 6, 1)), m = blank(), w = x => { const a = (x + 4) / 8 * TAU; return .75 + .45 * noise(cos(a) * 1.4, sin(a) * 1.4, g * 3, seed); }, P = xs.map(x => by(l, [[-.02, 1], [.25, .62], [1, -.06]], [[-.02, 1], [1, -.06]], [[-.02, 1], [1, -.06]]).map(([q, e]) => [x, max(-.05, h * w(x) * e), g * (z + q * d * w(x + .7))])); for (let k = 0; k + 1 < xs.length; k++) for (let j = 0; j + 1 < P[0].length; j++) quad(m, P[k][j], P[k + 1][j], P[k + 1][j + 1], P[k][j + 1], [0, 1, 0], [P[k][j], P[k + 1][j], P[k + 1][j + 1], P[k][j + 1]].map(p => [p[0], p[2]])); s.add(normals(m, 80), 'salt', { tint: SALT }); } };
const straight = (g = 1) => (u, y, d) => [u * g, y, g * (1 + d - .06 * y / WALL)];
// 8 m of it, x -4 .. 4, faces at z = 1 and -1. Pieces join end to end; both sides may be seen.
function wallPiece(s, l, { seed = 1, x0 = -4, x1 = 4, gone, rings = [[-2.1, 2.55], [1.9, 2.5]] } = {}) {
  const m = blank(); ashlar(m, { u0: x0, u1: x1, at: straight(1), l, seed, gone, block: by(l, 1.45, 1.45, 4) }); ashlar(m, { u0: -x1, u1: -x0, at: straight(-1), l: max(1, l), seed: seed + 50, block: by(l, 1.45, 1.6, 4) });
  for (const g of [1, -1]) { const x = g > 0 ? x1 : x0; quad(m, [x, 0, 1], [x, 0, -1], [x, WALL - COPE, -.945], [x, WALL - COPE, .945], [g, 0, 0], [[0, 0], [2, 0], [2, 3.1], [0, 3.1]]); }
  s.add(l < 2 ? split(m, by(l, 1.1, 1.6)) : m, 'marble', { tint: quayTint(seed) }); for (const [x, y] of rings) if (x > x0 && x < x1) ring(s, [x, y, .96], l);
}
parts.quay_wall = levels(l => {
  const s = new Shape(); wallPiece(s, l, { seed: 3, gone: (u, y, j) => j === 1 && u > 2.4 && u < 3.4 }); coping(s, -4, 4, l, { seed: 6 }); quayFoot(s, -4, 4, l);
  weed(s, straight(1), [[-3.4, 2.45], [-2.6, 1.85], [-1.5, 2.42], [-.7, 1.9], [.3, 2.45], [1.1, 1.84], [2.4, 2.4], [3.4, 1.9], [-3.1, 1.25]], l, 4);
  if (l < 1) growth(s, [[-2.9, .75, .17, 0], [-1.1, .5, .2, 0], [.7, 1.1, .13, 1], [1.7, .62, .16, 0], [3.4, .4, .2, 1], [-3.7, .4, .14, 1]].map(([x, y, r, kind]) => ({ p: [x, y, 1.0], n: [0, .15, 1], r, kind })), l);
  return s.shade({ reach: 1.5, dark: .25, rays: l ? 24 : 40 });
});
// A round bastion, 4 m across: the corner of a quay, or its end. Walls may meet in it at any angle: their ends stand at its middle.
parts.quay_corner = levels(l => {
  const s = new Shape(), R = 2, m = blank(), seg = by(l, 12, 8, 7), at = (u, y, d) => { const a = u / R, q = R + d - .1 * y / WALL; return [sin(a) * q, y, cos(a) * q]; };
  if (l < 2) { ashlar(m, { u0: 0, u1: TAU * R, at, l, seed: 21, block: TAU * R / seg * 1, gone: (u, y, j) => j === 3 && u > 2.2 && u < 3.2 }); s.add(split(m, 1.2), 'marble', { tint: quayTint(9) }); } else s.add(lathe([[R, 0], [R - .1, 3.1]], seg), 'marble', { tint: (x, y) => y > 2 ? mul(CW, .9) : [.5, .48, .42] });
  s.add(lathe(by(l, [[R - .3, 3.08], [R + .1, 3.1], [R + .14, 3.14], [R + .14, 3.36], [R + .08, 3.42], [0, 3.42]], [[R - .3, 3.08], [R + .13, 3.1], [R + .12, 3.42], [0, 3.42]], [[R + .12, 3.1], [R + .12, 3.42], [0, 3.42]]), by(l, 24, 14, 7), { hard: 30, tile: 3 }), 'marble', { tint: quayTint(12) });
  bank(s, span(0, TAU, by(l, 18, 10, 6)).slice(1).map(a => [cos(a) * 2, sin(a) * 2]), { h: .55, d: 1.3, closed: true, l, seed: 6 }); ring(s, [sin(.5) * 1.95, 2.5, cos(.5) * 1.95], l, .5); ring(s, [sin(-2.2) * 1.95, 2.5, cos(-2.2) * 1.95], l, -2.2);
  weed(s, at, [[.4, 2.45], [1.5, 1.9], [2.7, 2.4], [4.1, 1.9], [5.2, 2.42], [6.6, 1.85], [8, 2.4], [9.4, 1.9], [10.8, 2.4], [12, 1.9]], l, 8); if (l < 1) growth(s, [[.2, .6, .2, 0], [1.3, .4, .16, 1], [3.6, .7, .15, 0], [6, .5, .2, 0], [9, .8, .15, 1]].map(([u, y, r, kind]) => ({ p: at(u, y, .02), n: [sin(u / R), .1, cos(u / R)], r, kind })), l);
  return s.shade({ reach: 1.5, dark: .25, rays: l ? 24 : 40 });
});
// The same wall with a stair along its face, down from the top at -x. It ended under water, so its last step hangs in the air at
// the height of a man's belt, and the ones below lie broken on the ground.
parts.quay_stair = levels(l => {
  const s = new Shape(), r = rng(14), n = by(l, 12, 12, 6), rise = 2.4 / 12 * 12 / n, run = 5 / n, W = 1.35; wallPiece(s, l, { seed: 8, rings: [[3, 2.5]] }); coping(s, -4, 4, l, { seed: 9 }); quayFoot(s, -4, 4, l, { seed: 5 });
  // each step a slab, its front worn hollow; under them a flank of blocks that ends in the air
  for (let k = 0; k < n; k++) { const x = -3.9 + run * (k + .5), y = WALL - rise * (k + 1), slab = box(run + .06, rise * .98, W + .08, l ? 0 : .03), worn = slab; s.add(worn, 'marble', { at: [x, y, .96 + W / 2], rot: l ? undefined : [(r() - .5) * .02, 0, (r() - .5) * .03], tint: quayTint(20 + k) }); }
  { const m = blank(), z = 1 + W, reach = y => clamp(-3.9 + (WALL - rise * .9 - y) / 2.4 * 5, -3.9, 1.1), at = (u, y, d) => [u, y, z + d], foot = [-1.4, -.3, 1.1];
    if (l > 1) quad(m, [-3.9, 0, z], [foot[1], 0, z], [1.1, 1, z], [-3.9, 3.1, z], [0, 0, 1], [[0, 0], [3, 0], [4, 1], [0, 3]]);
    else { for (let j = 0; j < 5; j++) { const y0 = j * COURSE, e = min(reach(y0 + COURSE), foot[min(j, 2)]); if (e > -3.6) ashlar(m, { u0: -3.9, u1: e, y0, y1: y0 + COURSE, at, l, seed: 60 + j, block: 1.3 }); const f = min(reach(y0), foot[min(j, 2)]); if (f > e + .02) quad(m, [e, y0, z - .02], [f, y0, z - .02], [e, y0 + COURSE, z - .02], [e, y0 + COURSE, z - .02], [0, 0, 1], [[e, y0], [f, y0], [e, y0 + COURSE], [e, y0 + COURSE]]); }
      for (const [x, y, x1] of [[foot[0], 0, foot[1]], [foot[1], COURSE, foot[2]]]) { quad(m, [x, y, z], [x, y, .9], [x, y + COURSE, .9], [x, y + COURSE, z], [1, 0, 0], [[0, y], [1.4, y], [1.4, y + COURSE], [0, y + COURSE]]); quad(m, [x, y + COURSE, z], [x1, y + COURSE, z], [x1, y + COURSE, .9], [x, y + COURSE, .9], [0, -1, 0], [[x, 0], [x1, 0], [x1, 1.4], [x, 1.4]]); } }
    quad(m, [-3.9, 0, z], [-3.9, 0, .9], [-3.9, 3.1, .9], [-3.9, 3.1, z], [-1, 0, 0], [[0, 0], [1.4, 0], [1.4, 3], [0, 3]]); s.add(split(m, by(l, 1.1, 1.6, 9)), 'marble', { tint: quayTint(31) }); }
  if (l < 2) for (const [x, y, z, a, b, c] of [[1.2, .0, 2.1, .3, .4, -.25], [2.2, -.08, 1.7, -.2, 1.2, .2], [.4, -.1, 2.9, .15, .7, .12]]) s.add(box(1.0, .24, .7, l ? 0 : .04), 'marble', { at: [x, y, z], rot: [a, b, c], tint: quayTint(40) });
  weed(s, (u, y, d) => [u, y, 1 + W + d], [[-3.5, 2.2], [-2.7, 2.1], [-2, 1.9], [-1, 1.7]], l, 9); weed(s, straight(1), [[2, 2.42], [3.4, 1.9], [2.7, 1.85]], l, 10);
  if (l < 1) growth(s, [[-3, .5, 2.37, .2, 0], [-2.2, .8, 2.37, .14, 1], [2.6, .6, 1.02, .2, 0], [1.9, .9, 1.02, .13, 1]].map(([x, y, z, r, kind]) => ({ p: [x, y, z], n: [0, .1, 1], r, kind })), l);
  return s.shade({ reach: 1.5, dark: .25, rays: l ? 24 : 40 });
});
// Where the quay breaks off: it joins others at -x, and falls in steps toward +x, its blocks lying where they rolled.
parts.quay_end = levels(l => {
  const s = new Shape(), r = rng(33), n = 5, top = j => [1.9, 1.5, .5, -.6, -1.5][j], m = blank();
  if (l > 1) { for (let j = 0; j < 5; j += 1) { const y = j * .62; s.add(box(top(j) + 4, .62, 2), 'marble', { at: [(top(j) - 4) / 2, y, 0], tint: (x, q) => q < 2 ? [.5, .48, .42] : mul(CW, .9) }); } s.add(box(2.2, .5, 2.2), 'marble', { at: [2.9, 0, .4], rot: [.1, .5, .1], tint: [.7, .67, .6] }); }
  else for (let j = 0; j < n; j++) { const a = j * COURSE, e = top(j); for (const g of [1, -1]) { const k = max(1, round((e + 4) / 1.45)), us = [-4]; for (let q = 1; q < k; q++) us.push(-4 + (e + 4) * (q + (j % 2) * .3 - .15 + (r() - .5) * .2) / k); us.push(e + (g > 0 ? 0 : -.35 * r())); for (let q = 0; q + 1 < us.length; q++) { const w = us[q + 1] - us[q], last = q + 2 === us.length; s.add(box(w - .014, COURSE - .01, .995 - .02 * j, l ? 0 : .035), 'marble', { at: [(us[q] + us[q + 1]) / 2, a, g * (.5 + (r() - .5) * .04)], rot: last ? [(r() - .5) * .05, (r() - .5) * .14, -r() * .06] : [0, 0, 0], tint: quayTint(j * 7 + q) }); } } }
  if (l < 2) { coping(s, -4, -2.05, l, { seed: 15 }); for (const [x, y, z, k, a, b, c] of [[2.9, .0, 1.1, 1, .3, .5, .12], [2.6, .05, -.6, 1.1, -.12, 1.3, .3], [3.6, -.12, .1, .9, .2, 2.2, -.2], [1.2, -.05, 1.9, .8, .5, .2, .1], [2.2, .55, .35, .85, .4, .9, .35], [-.4, -.1, 2.1, .7, .1, 1.9, .3], [3.9, -.2, 1.9, .6, .3, 1, .2], [.9, -.1, -1.8, .75, .3, .6, -.3]].slice(0, by(l, 8, 5))) s.add(box(1.25 * k, .6 * k, .9 * k, l ? 0 : .05), 'marble', { at: [x, y, z], rot: [a, b, c], tint: quayTint(60 + x) }); }
  bank(s, by(l, [[-4, 1], [-2.4, 1], [-.8, 1.1], [.8, 1.3], [2.2, 1.7], [3.3, 1.5], [4, .6], [4, -.5], [3, -1.2], [1.6, -1.3], [0, -1.1], [-2, -1], [-4, -1]], [[-4, 1], [-1, 1.1], [2, 1.7], [4, .5], [3, -1.2], [0, -1.1], [-4, -1]], [[-4, 1], [2, 1.7], [3.6, -.4], [-4, -1]]), { h: .45, d: 1, side: -1, l, seed: 12 });
  weed(s, straight(1), [[-3.4, 2.4], [-2.5, 1.85], [-1.6, 2.4], [-.6, 1.85], [.6, 1.25]], l, 12); ring(s, [-2.9, 2.5, .96], l);
  return s.shade({ reach: 1.5, dark: .22, rays: l ? 24 : 40 });
});

/* ---------- timber ---------- */
const WET = (x, y, z, nx, ny) => { const k = smooth(2.5, 2.1, y + .2 * noise(x * 3, y, z * 3, 5)) * smooth(-.1, .7, y); return mix3(ny > .7 ? OLD : GREY, [.38, .36, .32], k * .75); };
// A pile: a tapering trunk in the ground, a collar of barnacles where the water ended.
function pile(s, a, b, r0, l, { ends = 0 } = {}) { const mid = mix3(a, b, .62), q = by(l, 8, 5, 3), top = ends ? [[...add(b, [r0 * .5, ends, .02]), r0 * .25]] : []; s.add(pole([[...a, r0 * 1.08], ...(l < 2 ? [[...mid, r0]] : []), [...b, r0 * .94], ...top], q), 'planks', { tint: WET }); if (l < 1) { const t = clamp((2.2 - a[1]) / (b[1] - a[1])), c = mix3(a, b, t), d = mix3(a, b, max(0, t - .24)); if (t < 1) s.add(warp(tube([[...d, r0 * 1.05], [...mix3(d, c, .5), r0 * 1.3], [...c, r0 * 1.02]], 7, { cap: false, tile: .5 }), (x, y, z) => { const k = noise(x * 9, y * 7, z * 9, 3) * .035; return [x + k, y, z - k]; }, 70), 'coral', { tint: [.78, .72, .6] }); } }
// A pier on trestles, 8 m along x, 4 m wide, its boards at 3.4 m: one walks under it. Pieces join end to end.
parts.pier = levels(l => {
  const s = new Shape(), r = rng(17), xs = [-2.667, 0, 2.667], deck = blank(), old = blank();
  for (const [k, x] of xs.entries()) { for (const g of [1, -1]) pile(s, [x + (r() - .5) * .1, -.3, g * 1.85], [x, 3, g * 1.5], .17, l); s.add(beam([x, 2.96, -2.05], [x, 2.96, 2.05], .3, .3, { seam: 4 }), 'planks', { tint: GREY }); if (l < 2) s.add(beam([x + .2, .7, k % 2 ? 1.75 : -1.75], [x + .2, 2.55, k % 2 ? -1.6 : 1.6], .09, .2, { ends: [.1, .1], up: [1, 0, 0] }), 'planks', { tint: WET }); }
  for (const z of by(l, [-1.45, 0, 1.45], [-1.45, 0, 1.45], [-1.2, 1.2])) s.add(beam([-4, 3.2, z], [4, 3.2, z], by(l, .2, .2, .5), .2, { seam: 2 }), 'planks', { tint: GREY });
  const n = by(l, 25, 13, 4), w = 8 / n; for (let k = 0; k < n; k++) { const x = -4 + w * (k + .5), lost = l < 2 && [5, 6, 14, 20].includes(floor(k * 25 / n)); if (lost) continue; const e = l > 1 ? 0 : r() - .5, a = r() < .16 && l < 1 ? .25 : 0, cut = r() < .12 && l < 1 ? r.range(.6, 1.6) : 0; timber([[x, 3.36 + (l > 1 ? 0 : (r() - .5) * .03), -1.98 + e * .16], [x + e * .05, 3.36 + a, 1.98 + e * .2 - cut]], w * .95, .07, [0, 1, 0], { seam: floor(r() * 8), ends: cut ? [0, .4] : [0, 0], m: k % 3 ? deck : old }); }
  if (l < 1) timber([[-2.1, 3.3, 1.5], [-2.0, 2.4, 1.9], [-1.95, 1.7, 1.95]], .28, .06, [0, 0, 1], { ends: [0, .4], m: old });
  s.add(deck, 'planks', { tint: GREY }); s.add(old, 'planks', { tint: OLD });
  for (const x of l > 1 ? [] : xs) for (const g of [1, -1]) bank(s, span(0, TAU, by(l, 7, 5)).slice(1).map(a => [x + cos(a) * .16, g * 1.82 + sin(a) * .16]), { h: .26, d: .42, closed: true, l: 1, seed: 3 + x + g });
  weed(s, (u, y, d) => [u, y, 2.0 + d * .4], [[-3.6, 3.3], [-1.2, 3.3], [.9, 3.3], [3, 3.3]], l, 5, .8); return s.shade({ reach: 1.6, dark: .25, rays: l ? 24 : 40 });
});
// One that has come down: at -x it still hangs on a pair of piles, at +x it lies on the ground.
parts.pier_fallen = levels(l => {
  const s = new Shape(), r = rng(19), D = new Shape(); for (const g of [1, -1]) pile(s, [-2.9, -.3, g * 1.9], [-2.75, 3, g * 1.5], .17, l); s.add(beam([-2.75, 2.96, -2.05], [-2.75, 2.9, 2.0], .3, .3), 'planks', { tint: GREY }); pile(s, [.4, -.3, 2.0], [.75, 1.5, 2.5], .17, l, { ends: .45 }); pile(s, [2.4, -.3, -2.1], [2.3, 1.0, -2.3], .17, l, { ends: .4 }); if (l < 2) pile(s, [-.2, .1, -2.3], [2.6, .22, -3.0], .16, l, { ends: 0 });
  const m = blank(), old = blank(), n = by(l, 24, 12, 4), w = 7.6 / n; for (const z of [-1.45, 0, 1.45]) if (l < 2 || z) D.add(beam([0, 0, z], [7.4 - abs(z) * .3, 0, z], .2, .2, { ends: [0, .5] }), 'planks', { tint: GREY });
  for (let k = 0; k < n; k++) { const x = w * (k + .5), q = floor(k * 24 / n); if (l < 2 && [4, 9, 10, 17, 21].includes(q)) continue; const e = l > 1 ? 0 : r() - .5, cut = l < 1 && r() < .25 ? r.range(.5, 2.2) : 0; timber([[x + e * .3, .15 + (l < 1 && r() < .2 ? .16 : 0), -1.95 + (r() < .5 ? cut : 0)], [x - e * .3, .15, 1.95 - (r() < .5 ? cut : 0)]], w * .93, .07, [0, 1, 0], { seam: floor(r() * 8), ends: [0, .2], m: k % 3 ? m : old }); }
  D.add(m, 'planks', { tint: GREY }); D.add(old, 'planks', { tint: OLD }); s.join(D, { at: [-3.35, 3.2, 0], rot: [.06, 0, -.425] });
  if (l < 2) for (const [x, z, a] of [[1.5, 2.9, .4], [3, 2.4, -.5], [-1.2, 2.7, .1], [3.4, -2.6, .9]].slice(0, by(l, 4, 2))) s.add(beam([x - cos(a), .05, z - sin(a)], [x + cos(a), .12, z + sin(a)], .29, .06, { ends: [.2, .3] }), 'planks', { tint: OLD });
  bank(s, by(l, [[1.6, -1.9], [3.2, -2], [4, -1.2], [4.05, 0], [4, 1.3], [3, 2], [1.6, 1.9]], [[1.6, -1.9], [4, -1.4], [4, 1.4], [1.6, 1.9]], [[2, -1.9], [4, 0], [2, 1.9]]), { h: .5, d: 1, side: -1, l, seed: 14 }); age(s, { foot: .8, seed: 21 }); return s.shade({ reach: 1.6, dark: .25, rays: l ? 24 : 40 });
});
// A stone for ropes, worn to a waist by them; it stands on a quay (y = 3.4) or on the ground.
parts.bollard = levels(l => { const s = new Shape(), m = lathe(by(l, [[.4, 0], [.42, .1], [.34, .16], [.27, .34], [.25, .5], [.29, .64], [.4, .72], [.42, .82], [.34, .93], [.16, .99], [0, 1]], [[.41, 0], [.4, .12], [.26, .4], [.4, .72], [.34, .93], [0, 1]], [[.4, 0], [.26, .42], [.41, .76], [0, 1]]), by(l, 16, 9, 6), { hard: 40, tile: 3 }), worn = l ? m : warp(m, (x, y, z) => { const a = Math.atan2(x, z), k = 1 - .1 * smooth(.3, 0, abs(y - .42)) * (1 + sin(a * 2 + 1)) - max(0, noise(a * 1.4, y * 4, 1, 6) - .35) * .3; return [x * k, y, z * k]; }, 40); s.add(worn, 'marble', { tint: (x, y, z) => mul(CW, (y > .3 && y < .56 ? .72 : 1) * (1 + .3 * noise(x * 4, y * 3, z * 4, 2))) }); if (l === 1) { s.add(tube(span(0, TAU, 7).map(a => [sin(a) * .3, .42, cos(a) * .3, .055]), 3, { cap: false }), 'straw', { tint: [.6, .6, .6] }); s.add(tube([[0, .42, .32, .04], [.26, .04, .6, .03], [.5, .03, .72, .03]], 3, { cap: false }), 'straw', { tint: [.6, .6, .6] }); } if (l < 1) { s.add(tube(span(0, TAU * 1.9, 22).map(a => [sin(a) * .3, .36 + a * .012, cos(a) * .3, .03]), 5), 'straw', { tint: [.6, .6, .6] }); s.add(tube([[0, .4, .32, .03], [.12, .2, .42, .03], [.26, .03, .6, .03], [.5, .03, .72, .028]], 5), 'straw', { tint: [.6, .6, .6] }); } return s.shade({ reach: .6, dark: .35, rays: 32 }); });
// Three trunks bound with iron, for ships to lie against: 4.6 m, leaning, one of them broken short.
parts.mooring_post = levels(l => {
  const s = new Shape(); for (const [a, h, e] of [[.3, 4.5, .0], [2.4, 4.15, 0], [4.5, 2.9, .5]]) { const c = [sin(a) * .42, -.2, cos(a) * .42], d = [sin(a) * .17 + .2, h, cos(a) * .17 - .1]; pile(s, c, d, .2, l, { ends: e }); if (!e && l < 2) s.add(cylinder(.215, .16, by(l, 9, 6), { top: .16 }), 'verdigris', { at: [d[0], h - .02, d[2]], tint: [1, 1, .95] }); }
  if (l < 2) for (const [y, r] of [[1.55, .5], [3.25, .44]]) s.add(tube(span(0, TAU, by(l, 12, 7)).map(a => [sin(a) * r + y * .045, y + .02 * sin(a * 3), cos(a) * r - y * .022, .05]), by(l, 4, 3), { cap: false }), 'iron', { tint: [.8, .72, .66] });
  if (l < 1) { s.add(tube(span(0, TAU * 2.3, 26).map(a => [sin(a) * .49 + .12, 2.3 + a * .022, cos(a) * .49 - .06, .035]), 5), 'straw', { tint: [.55, .55, .55] }); s.add(tube([[.12, 2.62, .43, .035], [.3, 1.7, .62, .035], [.36, .7, .66, .03], [.35, .28, .67, .02]], 5), 'straw', { tint: [.55, .55, .55] }); }
  bank(s, span(0, TAU, by(l, 12, 7, 5)).slice(1).map(a => [cos(a) * .45, sin(a) * .45]), { h: .4, d: .8, closed: true, l, seed: 5 }); weed(s, (u, y, d) => [sin(u) * (.6 + d * .3) + .08, y, cos(u) * (.6 + d * .3)], [[.2, 2.2], [2.2, 2], [4.4, 1.9]], l, 6, 1.1); return s.shade({ reach: 1, dark: .3, rays: 32 });
});
// The slip where ships were built: two greased ways on sleepers, flat on the ground (one steps over them), and at the back the
// cradle of a ship that was never launched: shores, blocks and the first ribs of her. Front: +z, where she would have run.
parts.slipway = levels(l => {
  const s = new Shape(), r = rng(23), m = blank(), old = blank(); for (const z of by(l, span(-5.6, 5.6, 9), span(-5.6, 5.6, 5), [])) timber([[-2.6 + r() * .3, .05, z + (r() - .5) * .3], [2.6 - r() * .3, .06, z]], .34, .2, [0, 1, 0], { seam: floor(r() * 8), m: r() < .5 ? m : old });
  for (const x of [-1.25, 1.25]) for (const [a, b] of l ? [[-5.8, 5.9]] : [[-5.8, .3], [.36, 5.9]]) timber([[x, .24, a], [x + (r() - .5) * .1, .2, b]], .36, .22, [0, 1, 0], { seam: 1, ends: [0, .3], m }); s.add(m, 'planks', { tint: [.72, .68, .6] }); s.add(old, 'planks', { tint: OLD });
  // the ship that was begun: keel blocks, a keel, five pairs of ribs, props that hold them
  s.add(timber([[0, 1.0, -6.6], [0, .96, -.9]], .3, .36, [0, 1, 0], { ends: [0, .1] }), 'planks', { tint: OLD }); const rib = blank(), shore = blank(); for (const z of by(l, [-6, -4.2, -2.4], [-6, -4.2, -2.4], [-4.2])) s.add(box(.5, .82, .5, l ? 0 : .03), 'planks', { at: [0, 0, z], tint: GREY });
  for (const [k, z] of by(l, [-6.2, -5.1, -4, -2.9, -1.8], [-6.2, -5.1, -4, -2.9, -1.8], [-6, -4, -2]).entries()) for (const g of [1, -1]) { const h = [1, .92, 1, .6, .45][k] * (g > 0 ? 1 : .92), w = [1.6, 2, 2.2, 2.3, 2.3][k], P = span(0, h, by(l, 5, 3, 2)).map(v => { const a = v * PI / 2; return [g * (.1 + w * sin(a) ** .8), 1.18 + 3.1 * (1 - cos(a) ** 1.1), z]; }), O = P.map((p, j) => { const a = P[max(0, j - 1)], b = P[min(P.length - 1, j + 1)]; return unit([b[1] - a[1], a[0] - b[0], 0].map(v => v * g)); }); timber(P, by(l, .18, .18, .3), .2, O, { taper: .7, ends: [0, .2], seam: k, m: rib }); if (l < 2 && k % 2 === 0) { const q = P[P.length - 2]; timber([[q[0] + g * .12, q[1], z + .16], [g * (w + 1.15), -.05, z + .3]], .14, .14, [0, 0, 1], { m: shore, seam: k + 2 }); } }
  s.add(rib, 'planks', { tint: OLD }); s.add(shore, 'planks', { tint: GREY }); bank(s, by(l, span(-6.8, -1.4, 6), span(-6.8, -1.4, 3), [-6.8, -1.4]).map(z => [-.3, z]), { h: .4, d: 1.4, side: 1, l, seed: 6 }); bank(s, by(l, span(-6.8, -1.4, 6), span(-6.8, -1.4, 3), [-6.8, -1.4]).map(z => [.3, z]), { h: .4, d: 1.4, side: -1, l, seed: 8 });
  age(s, { foot: .5, crust: .6, seed: 25 }); return s.shade({ reach: 1.4, dark: .28, rays: l ? 24 : 40 });
});

/* ================================================================ chains and anchors */
// One link lying along x, 2 m long over all, iron as thick as a thigh; links follow each other every PITCH metres, each turned a
// quarter round against the last.
const PITCH = 4 / 3, STOCK = .165, chainTint = (x, y, z, nx, ny) => mul(mix3([.95, .86, .78], [1.7, 1.6, 1.45], .5 * smooth(.2, .9, ny) * smooth(-.2, .5, noise(x * 1.7, y * 1.7, z * 1.7, 4))), 1 + .4 * noise(x * 2.3, y * 2.3, z * 2.3, 9));
const link = l => { const R = .41, h = 1 - STOCK - R, n = by(l, 4, 2, 2), pts = [...span(-PI / 2, PI / 2, n).map(a => [h + cos(a) * R, 0, sin(a) * R]), ...span(PI / 2, PI * 1.5, n).map(a => [-h + cos(a) * R, 0, sin(a) * R])], P = [[0, 0, -R], ...pts, [0, 0, -R]].map(p => [...p, STOCK * (1 - .1 * smooth(h, 1, abs(p[0])))]); return tube(P, by(l, 7, 5, 3), { cap: false }); };
// 8 m along x, x -4 .. 4: six links. Pieces laid end to end go on as one chain.
parts.chain_run = levels(l => {
  const s = new Shape(), r = rng(6), k = link(l); for (let j = 0; j < 6; j++) { const x = -4 + PITCH * (j + .5), e = sin(j / 6 * TAU + .5); s.add(k, 'iron', { at: [x, j % 2 ? .4 : .28, .16 * (sin((j + .5) / 6 * TAU))], rot: [j % 2 ? .95 : -.42, .1 * e, 0], tint: chainTint }); }
  for (const g of [1, -1]) bank(s, by(l, span(-3.9, 3.9, 12), span(-3.9, 3.9, 6), span(-3.9, 3.9, 2)).map(x => [x, g * .12 + .16 * sin((x + 4) / 8 * TAU)]), { h: .3, d: .85, side: g, l, seed: 5 + g, inn: .15 });
  if (l < 1) growth(s, [[-2.8, .62, .3, .16, 0], [-.4, .72, .2, .13, 1], [1.4, .55, .35, .18, 0], [3.1, .7, -.1, .12, 1]].map(([x, y, z, q, kind]) => ({ p: [x, y, z], n: [0, 1, z], r: q, kind })), l); return s.shade({ reach: .9, dark: .22, rays: 32 });
});
parts.chain_heap = levels(l => {
  const s = new Shape(), r = rng(15), k = link(max(l, 1)), fine = link(l), skip = by(l, [], [6, 9, 12], [1, 3, 5, 7, 9, 11, 12, 13]); for (let j = 0; j < 15; j++) { const a = j * 2.4, q = j < 8 ? 1.25 + .3 * r() : j < 13 ? .62 : .12, y = j < 8 ? .3 : j < 13 ? .82 : 1.25, at = [cos(a) * q, y + r() * .12, sin(a) * q], rot = [r.range(-.7, .7), a + r.range(.9, 2.1), r.range(-.35, .35)]; if (!skip.includes(j)) s.add(j % 2 ? k : fine, 'iron', { at, rot, tint: chainTint }); }
  for (const [x, z, a] of [[2.35, .7, .3], [3.45, 1.15, .55]]) s.add(fine, 'iron', { at: [x, .28, z], rot: [x > 3 ? -.4 : .9, -a, 0], tint: chainTint });
  bank(s, span(0, TAU, by(l, 16, 9, 6)).slice(1).map(a => [cos(a) * 1.3, sin(a) * 1.3]), { h: .5, d: 1.2, closed: true, l, seed: 7, inn: .5 }); return s.shade({ reach: 1.2, dark: .18, rays: 32 });
});
// Twelve metres of it standing straight up out of the ground, drawn tight by nothing one can see. Nine links; the next piece goes
// at y = 12, turned a quarter (yaw + PI / 2).
parts.chain_up = levels(l => {
  const s = new Shape(), k = link(l); for (let j = 0; j < 9; j++) { const y = PITCH * (j + .5), b = sin(j / 9 * PI) * .14; s.add(k, 'iron', { at: [b, y, b * .4], rot: [0, j % 2 ? PI / 2 : 0, PI / 2 + (l > 1 ? 0 : .03 * sin(j * 2.1))], tint: (x, q, z, nx, ny) => mul(chainTint(x, q, z, nx, ny), lerp(1.12, .85, smooth(0, 7, q))) }); }
  bank(s, span(0, TAU, by(l, 14, 8, 5)).slice(1).map(a => [cos(a) * .42, sin(a) * .42]), { h: .75, d: 1.1, closed: true, l, seed: 4, inn: .4 }); if (l < 1) growth(s, [[.42, 1.3, .2, .16, 0], [-.35, 1.8, .15, .12, 1], [.2, 2.5, .38, .13, 0], [.5, 3.3, 0, .1, 1]].map(([x, y, z, q, kind]) => ({ p: [x, y, z], n: [x, .2, z], r: q, kind })), l); return s.shade({ reach: .9, dark: .25, rays: 32 });
});
// An anchor 3 m long on its side, half in the ground. Its stock broke off long ago: only the hole is left in the shank.
parts.anchor = levels(l => {
  const a = new Shape(), s = new Shape(), arc = by(l, 9, 5, 3), R = 1.25, iron = [.95, .85, .76];                              // in its own space: the shank along x, crown at x = 0, arms in the plane x, y
  a.add(timber([[.05, 0, 0], [1.5, 0, 0], [3, 0, 0]], .3, .26, [0, 0, 1], { taper: .62, caps: l < 2 }), 'iron', { tint: iron });
  { const pts = span(-1.12, 1.12, arc).map(t => [R - cos(t) * R - .05, sin(t) * R, 0]); a.add(timber(pts, .27, .3, pts.map(p => unit([p[0] - R, p[1], 0])), { soft: true, caps: false }), 'iron', { tint: iron });
    for (const g of [1, -1]) { const t = g * 1.12, c = [R - cos(t) * R - .05, sin(t) * R, 0], d = unit([sin(t) * g, cos(t) * g, 0]), n = unit([cos(t), -sin(t), 0]), P = (u, w, h) => add(add(add(c, d, u), [0, 0, 1], w), n, h), m = blank(), A = P(.46, 0, .02), U = [[0, 0], [.4, 0], [.4, .4], [0, .4]]; const B = P(.06, .36, .06), C = P(-.42, .3, .1), D = P(-.42, -.3, .1), E = P(.06, -.36, .06), T = mul(n, .07); for (const [q, o] of [[[A, B, C, D, E], n], [[A, E, D, C, B].map(p => sub(p, T)), mul(n, -1)]]) { quad(m, q[0], q[1], q[2], q[3], o, U); quad(m, q[0], q[3], q[4], q[4], o, U); } if (l < 2) [A, B, C, D, E].forEach((p, k, L) => { const q = L[(k + 1) % 5]; quad(m, p, q, sub(q, T), sub(p, T), sub(add(p, q), mul(c, 2)), U); }); a.add(m, 'iron', { tint: mul(iron, 1.05) }); a.add(beam(add(c, d, -.1), add(c, d, .5), .16, .2, { up: n }), 'iron', { tint: iron }); } }
  a.add(tube(span(0, TAU, by(l, 12, 8, 5)).map(t => [3.12 + cos(t) * .27, sin(t) * .27 * .5, sin(t) * .27 * .87, .05]), by(l, 6, 4, 3), { cap: false }), 'iron', { tint: iron }); if (l < 1) a.add(box(.34, .1, .36, .02), 'iron', { at: [2.62, .1, 0], tint: [.5, .42, .36] });
  s.join(a, { at: [-1.35, .36, 0], rot: [-1.0, -.12, .07] }); bank(s, by(l, span(0, TAU, 16).slice(1), span(0, TAU, 10).slice(1), span(0, TAU, 6).slice(1)).map(t => [-.35 + cos(t) * 1.35, .05 + sin(t) * .55]), { h: .3, d: .8, closed: true, l, seed: 10 });
  if (l < 1) growth(s, [[-.5, .5, .1, .17, 0], [.4, .56, .05, .12, 1], [-1.2, .95, -.55, .13, 1], [-.95, .62, -.35, .2, 0], [1, .55, 0, .1, 0]].map(([x, y, z, q, kind]) => ({ p: [x, y, z], n: [0, 1, .2], r: q, kind })), l); return s.shade({ reach: .9, dark: .25, rays: 32 });
});

/* ================================================================ gear */
const ROPE = [.62, .62, .62], NET = [.44, .46, .46];
// A net: ribbons along both diagonals of a cloth fn(u, v), knotted where they meet; seen from both sides.
function netting(s, fn, nu, nv, l, { hole = () => false, w = .022, tint = NET, sway = .3 } = {}) {
  const m = blank(), P = (i, j) => fn(i / nu, j / nv); for (const dir of [1, -1]) for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { if (hole((i + .5) / nu, (j + .5) / nv) || (i + j) % 2 !== (dir > 0 ? 0 : 1)) continue; const a = dir > 0 ? P(i, j) : P(i + 1, j), b = dir > 0 ? P(i + 1, j + 1) : P(i, j + 1), t = unit(sub(b, a)), n = unit(cross(sub(P(i + 1, j), P(i, j)), sub(P(i, j + 1), P(i, j)))), e = mul(cross(t, n), w); quad(m, sub(a, e), add(a, e), add(b, e), sub(b, e), n, [[0, 0], [w * 2, 0], [w * 2, .3], [0, .3]]); }
  s.add(merge(m, flip(m)), 'straw', { tint, sway });
}
// Nets hung to dry on five leaning poles, 7 m of them, and dried they have. One steps through where they are torn.
parts.net_poles = levels(l => {
  const s = new Shape(), xs = [-3.4, -1.6, .1, 1.9, 3.5], tops = [[-3.55, 2.75, .12], [-1.5, 2.95, -.18], [.25, 2.6, .15], [1.8, 2.9, -.05], [3.3, 2.65, .2]]; xs.forEach((x, k) => s.add(pole([[x, -.2, 0, .075], [(x + tops[k][0]) / 2 + .04, 1.4, .03, .065], [...tops[k], .05], ...(l < 2 ? [[tops[k][0] + .02, tops[k][1] + .3, tops[k][2] * 1.2, .02]] : [])], by(l, 6, 4, 3)), 'planks', { tint: OLD }));
  const line = u => { const q = clamp(u) * 4, k = min(3, floor(q)), t = q - k; return add(mix3(tops[k], tops[k + 1], t), [0, -.42 * 4 * t * (1 - t), 0]); }, cloth = (u, v) => { const p = line(u), q = u * 4 % 1, low = lerp(.12, 1.05, abs(noise(u * 6, 1, 1, 7))) + .2 * sin(q * PI); return [p[0] + .1 * sin(v * 5 + u * 9) * v, lerp(p[1], low, v), p[2] + .28 * sin(u * 17) * v + .12 * noise(u * 9, v * 4, 1, 3)]; };
  const torn = (u, v) => fbm(u * 6, v * 2.5, 2, 13, 2) > lerp(.62, .2, v) || u > .53 && u < .71 && v > .18; if (l < 2) netting(s, cloth, by(l, 38, 16), by(l, 12, 5), l, { hole: torn, w: by(l, .02, .045) }); else { const m = blank(); for (let k = 0; k < 4; k++) if (k !== 2) for (const e of [.15, .6]) quad(m, line((k + .1) / 4), line((k + .5) / 4), cloth((k + .5) / 4, e), cloth((k + .1) / 4, e), [0, 0, 1], [[0, 0], [1, 0], [1, 1], [0, 1]]); s.add(merge(m, flip(m)), 'straw', { tint: NET }); }
  const rope = span(0, 1, by(l, 20, 8, 4)).map(u => [...line(u), .02]); s.add(tube(rope, by(l, 4, 3, 3), { cap: false }), 'straw', { tint: ROPE });
  if (l < 1) { for (let k = 0; k < 11; k++) { const u = (k + .4) / 11, p = line(u); s.add(cylinder(.07, .12, 6), 'planks', { at: add(p, [0, -.1, .02]), rot: [PI / 2, 0, .3], tint: [1.4, 1.1, .7] }); } for (const u of [.06, .3, .86]) { const p = cloth(u, .5), q = line(u); s.add(tube([[...q, .012], [...add(p, [0, .1, .08]), .012], [p[0], .3, p[2] + .1, .01]], 3, { cap: false }), 'straw', { tint: ROPE }); } }
  for (const x of l > 1 ? [] : xs) bank(s, span(0, TAU, by(l, 7, 5)).slice(1).map(a => [x + cos(a) * .07, sin(a) * .07]), { h: .22, d: .36, closed: true, l: 1, seed: 3 + x }); return s.shade({ reach: .8, dark: .4, rays: 32 });
});
parts.net_heap = levels(l => {
  const s = new Shape(), f = (u, v) => { const a = u * TAU, q = 1 - v, k = 1 + .22 * noise(cos(a) * 1.6, v * 2, sin(a) * 1.6, 5); return [cos(a) * 1.15 * sqrt(1 - q * q * .999) * k * 1.15, .74 * q * (1 + .3 * noise(cos(a) * 2, v * 3, sin(a) * 2, 8)) - .03, sin(a) * .85 * sqrt(1 - q * q * .999) * k * 1.15]; };
  const m = kitSheet(f, by(l, 16, 9, 6), by(l, 6, 3, 2), { width: 6, height: 2, double: false }); s.add(normals(m, 180), 'straw', { tint: (x, y, z) => mul([.42, .4, .35], .8 + .5 * noise(x * 4, y * 5, z * 4, 6)) });
  if (l < 2) netting(s, (u, v) => mul(f(1 - u, v * .98), 1.035), by(l, 34, 14), by(l, 10, 5), l, { w: by(l, .016, .035), tint: [.7, .7, .68], sway: 0, hole: (u, v) => v < .08 });
  if (l === 1) s.add(tube(span(0, TAU, 9).map(a => [1.0 + cos(a) * .3, .13, .85 + sin(a) * .3, .08]), 3, { cap: false }), 'straw', { tint: mul(ROPE, .8) });
  if (l < 1) { s.add(tube(span(0, 2.6 * TAU, 40).map((a, k) => [1.0 + cos(a) * (.34 - .02 * a / 6), .05 + a * .012, .85 + sin(a) * (.34 - .02 * a / 6), .035]), 5), 'straw', { tint: ROPE }); s.add(tube(span(0, 1, 12).map(t => [-1.2 + t * 2, .74 * smooth(0, .4, t) * smooth(1.3, .7, t) + .06, .5 - t * .8, .03]), 4), 'straw', { tint: ROPE }); for (const [x, y, z, a] of [[-.9, .42, .62, .4], [-.4, .72, .3, 1.2], [.35, .7, .42, 2.2], [.9, .38, .35, .2], [-1.35, .1, .5, 1.7], [.1, .4, .86, .9]]) s.add(lathe([[0, -.09], [.08, -.06], [.09, 0], [.08, .06], [0, .09]], 7, { hard: 70 }), 'planks', { at: [x, y, z], rot: [a, a * 2, 0], tint: [1.4, 1.1, .7] }); }
  return s.shade({ reach: .6, dark: .3, rays: 32 });
});
// A crane as harbours had them: a man walked in the wheel, and the long beak lifted. 11 m to its tip, which looks toward +z, out
// over ships that are not there; the rope and its hook still hang.
parts.harbour_crane = levels(l => {
  const s = new Shape(), t = [1.12, 1.07, .97], q = blank(), old = blank();
  // the floor frame, two leaning legs each side, the head beam they carry
  for (const x of [-1.5, 1.5]) { timber([[x, .16, -3], [x, .16, 2.4]], .36, .34, [0, 1, 0], { m: q }); timber([[x, .3, -2.4], [x * .82, 6.1, -.25]], .32, .36, [1, 0, 0], { m: q }); timber([[x, .3, 1.8], [x * .82, 6.1, .25]], .32, .36, [1, 0, 0], { m: q, seam: 6 }); if (l < 2) timber([[x, 2.55, -1.6], [x, 2.55, 1.05]], .22, .26, [0, 1, 0], { m: q }); }
  for (const z of [-2.8, 2.2]) timber([[-1.75, .2, z], [1.75, .2, z]], .34, .3, [0, 1, 0], { m: q }); timber([[-1.6, 6.15, 0], [1.6, 6.15, 0]], .44, .44, [0, 1, 0], { m: q });
  // the beak: two long timbers that rise from the back of the frame over the head beam and close at the tip; struts between
  const tail = x => [x * .8, 3.6, -3.1], tip = x => [x * .17, 10.85, 4.7]; for (const x of [-1, 1]) timber([tail(x), mix3(tail(x), tip(x), .42), tip(x)], .26, .4, [0, 1, -.6], { m: q, taper: .7, seam: 5 }); if (l < 2) for (const k of [.06, .24, .6, .8]) timber([mix3(tail(-1), tip(-1), k), mix3(tail(1), tip(1), k)], .2, .2, [0, 1, 0], { m: q }); timber([[0, 6.4, .1], mix3(mix3(tail(-1), tip(-1), .72), mix3(tail(1), tip(1), .72), .5)], .24, .24, [1, 0, 0], { m: old });
  s.add(q, 'planks', { tint: t }); s.add(old, 'planks', { tint: OLD });
  // the wheel, 4.2 m across, open at its sides: rims of felloes, treads between them, seven spokes a side; a stretch of it stove in
  { const c = [0, 2.95, -.55], R = 2.12, n = by(l, 20, 14, 9), w = blank(), tread = blank(), hw = .72, P = (a, r, x) => [x, c[1] + cos(a) * r, c[2] + sin(a) * r], gone = a => { const k = ((a % TAU) + TAU) % TAU; return k > 5.0 && k < 5.65; }; for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, m = (a + b) / 2; if (gone(m)) continue; for (const x of [-hw, hw]) timber([P(a, R, x), P(b, R, x)], .13, .26, unit(sub(P(m, 1, 0), P(m, 0, 0))), { m: w, caps: false, seam: 2 }); const I = [P(a, R - .02, -hw), P(b, R - .02, -hw), P(b, R - .02, hw), P(a, R - .02, hw)], up = sub(P(m, 0, 0), P(m, 1, 0)), U = [[0, 0], [.6, 0], [.6, 1.4], [0, 1.4]]; quad(tread, ...I, up, U); quad(tread, ...I.map(p => add(p, up, -.05)), mul(up, -1), U); if (l < 1) timber([P(m, R - .06, -hw), P(m, R - .06, hw)], .07, .06, up, { m: tread, caps: false }); }
    if (l < 2) for (const x of [-hw, hw]) for (let k = 0; k < 7; k++) { const a = (k + .3) / 7 * TAU; if (gone(a) && x > 0) continue; timber([P(a, .12, x), P(a, R - .1, x)], .11, .15, [1, 0, 0], { m: w, seam: k }); } s.add(w, 'planks', { tint: OLD }); s.add(tread, 'planks', { tint: t }); s.add(put(cylinder(.2, 3.3, by(l, 10, 7, 4)), { rot: [0, 0, PI / 2], at: [1.65, c[1], c[2]] }), 'planks', { tint: GREY });
    // the rope: wound on the axle, over the head, along the beak, and down
    const r = by(l, .035, .035, .05), over = [0, 11.0, 4.82]; s.add(tube([[1.2, c[1] + .2, c[2], r], [.3, 7.6, .6, r], [...over, r], [0, 10.8, 5.02, r], [.03, 7, 5.05, r], [0, 3.9, 5.02, r]], by(l, 5, 3, 3), { cap: false }), 'straw', { tint: ROPE }); if (l < 1) s.add(tube(span(0, TAU * 4, 40).map(a => [1.05 + a * .011, c[1] + cos(a) * .235, c[2] + sin(a) * .235, .035]), 4), 'straw', { tint: ROPE });
    if (l < 2) { s.add(put(cylinder(.26, .16, by(l, 12, 7)), { rot: [0, 0, PI / 2], at: [.08, 10.8, 4.78] }), 'verdigris', { tint: [1, 1, .95] }); s.add(box(.26, .42, .2, .03), 'planks', { at: [0, 3.5, 5.02], tint: GREY }); s.add(tube([[0, 3.5, 5.02, .045], [0, 3.2, 5.02, .05], [0, 3.02, 5.14, .055], [0, 2.88, 5.06, .055], [0, 2.86, 4.88, .045], [0, 3.0, 4.78, .02]], by(l, 6, 4)), 'iron', { tint: IRON.rust }); } }
  for (const g of [1, -1]) bank(s, by(l, span(-3.2, 2.6, 8), span(-3.2, 2.6, 5), [-3.2, 2.6]).map(z => [g * 1.55, z]), { h: .5, d: 1, side: -g, l, seed: 6 + g, inn: .5 }); age(s, { foot: .9, seed: 35, patch: .26 }); return s.shade({ reach: 1.8, dark: .28, rays: l ? 24 : 40 });
});
parts.capstan = levels(l => {
  const s = new Shape(), g = new Shape(), n = by(l, 14, 9, 6); g.add(lathe(by(l, [[.62, 0], [.62, .14], [.42, .2], [.3, .3], [.25, .62], [.3, .9], [.44, .98], [.46, 1.22], [.4, 1.3], [.12, 1.36], [0, 1.36]], [[.62, 0], [.6, .15], [.32, .28], [.26, .62], [.44, .98], [.44, 1.28], [0, 1.36]], [[.6, 0], [.28, .4], [.44, 1], [.44, 1.28], [0, 1.36]]), n, { hard: 35, tile: 2 }), 'planks', { tint: OLD });
  if (l < 2) for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, p = (r, y) => [sin(a) * r, y, cos(a) * r]; g.add(timber([p(.42, .22), p(.31, .6), p(.4, .96)], .12, .12, [sin(a), 0, cos(a)], { seam: k }), 'planks', { tint: GREY }); if (l < 1) g.add(box(.12, .12, .05), 'planks', { at: p(.445, 1.05), rot: [0, a, 0], tint: [.1, .09, .08] }); }
  if (l < 2) for (const y of [1.0, 1.21]) g.add(lathe([[.455, 0], [.48, .015], [.48, .055], [.455, .07]], n), 'verdigris', { at: [0, y - .02, 0], tint: [1, 1, .95] }); for (const [a, L, d] of [[.52, 1.5, 0], [2.62, .55, .3], [4.71, 1.75, 0]]) { const p = (r, y) => [sin(a) * r, y, cos(a) * r]; g.add(timber([p(.3, 1.11), p(.44 + L, 1.1 - (d ? 0 : .03))], .085, .085, [0, 1, 0], { ends: [0, d], taper: .8 }), 'planks', { tint: OLD }); }
  if (l < 1) g.add(tube(span(0, TAU * 2.6, 34).map(a => [sin(a) * .33, .42 + a * .014, cos(a) * .33, .035]), 5), 'straw', { tint: ROPE }); s.join(g, { at: [0, -.06, 0], rot: [.06, 0, -.09] }); bank(s, span(0, TAU, by(l, 12, 7, 5)).slice(1).map(a => [cos(a) * .58, sin(a) * .58]), { h: .26, d: .6, closed: true, l, seed: 7 }); age(s, { foot: .4, size: .5, seed: 36 }); return s.shade({ reach: .7, dark: .3, rays: 32 });
});
// Barrels: one standing, one on its side with its head stove in, one burst open like a flower.
const cask = (l, open = false) => { const s = new Shape(), n = by(l, 12, 8, 6), R = [[.27, 0], [.325, .22], [.345, .46], [.325, .7], [.27, .92]]; s.add(lathe(by(l, [[0, .05], [.245, .05], [.25, 0], ...R, ...(open ? [[.24, .92], [.31, .46], [.22, .08]] : [[.245, .92], [.24, .86], [0, .86]])], [[0, .02], ...R, [0, .9]], [[.27, 0], [.345, .46], [.27, .92], [0, .92]]), n, { hard: 35, tile: 2 / 9 * 4 }), 'planks', { tint: (x, y, z) => mul(OLD, .92 + .16 * noise(Math.atan2(x, z) * 3, 1, 1, 3)) }); if (l < 2) for (const [y, r] of [[.09, .3], [.3, .342], [.62, .342], [.83, .3]]) s.add(lathe([[r - .012, 0], [r + .008, .004], [r + .008, .045], [r - .012, .05]], n), 'iron', { at: [0, y - .025, 0], tint: IRON.rust }); return s; };
parts.barrels_tarred = levels(l => {
  const s = new Shape(), r = rng(3); s.join(cask(l), { at: [-.62, -.04, -.15], rot: [.05, .4, .06] }); s.join(cask(l, true), { at: [-.1, .3, .52], rot: [PI / 2 - .08, 1.05, 0] }); const m = blank(); for (let k = 0; k < by(l, 11, 7, 4); k++) { const n = by(l, 11, 7, 4), a = k / n * TAU, p = (q, y, w = 0) => [.72 + cos(a) * q - sin(a) * w, y, -.35 + sin(a) * q + cos(a) * w]; if (k === 3) continue; timber([p(.18, .02), p(.36, .2 + .1 * r()), p(.52 + .1 * r(), .56 + .12 * r())], .15, .025, [-cos(a), .6, -sin(a)], { seam: k % 8, taper: .8, m, ends: [0, .08] }); } s.add(m, 'planks', { tint: OLD }); if (l < 2) s.add(put(lathe([[.33, 0], [.35, .004], [.35, .045], [.33, .05]], by(l, 14, 8)), { at: [.75, .06, -.35], rot: [.14, 0, .1] }), 'iron', { tint: IRON.rust });
  bank(s, span(0, TAU, by(l, 12, 7, 5)).slice(1).map(a => [cos(a) * .85, .05 + sin(a) * .5]), { h: .16, d: .6, closed: true, l, seed: 9, inn: .4 }); age(s, { foot: .35, size: .5, seed: 37 }); return s.shade({ reach: .6, dark: .3, rays: 32 });
});
// A buoy of the city: a bronze float, half sunk, and a bell in a cage of five bowed bars under a little sun. It leans.
parts.buoy_bell = levels(l => {
  const s = new Shape(), g = new Shape(), n = by(l, 16, 9, 6), T = [1.1, 1.08, 1]; g.add(lathe(by(l, [[.2, -.4], [.62, -.15], [.84, .1], [.86, .24], [.8, .34], [.5, .42], [.42, .5], [0, .52]], [[.3, -.3], [.84, .1], [.82, .34], [.42, .5], [0, .52]], [[.5, -.2], [.86, .18], [.42, .5], [0, .52]]), n, { hard: 40 }), 'verdigris', { tint: T });
  const bar = (a, k) => { const q = [.44, .6, .56, .3, .1][k], y = [.46, .85, 1.35, 1.75, 1.92][k]; return [sin(a) * q, y, cos(a) * q, .035]; }; for (let k = 0; k < by(l, 5, 5, 3); k++) { const a = (k + .2) / by(l, 5, 5, 3) * TAU; g.add(tube(by(l, [0, 1, 2, 3, 4], [0, 1, 2, 4], [0, 2, 4]).map(j => { const p = bar(a, j); return k === 2 && j === 2 ? [p[0] * 1.25, p[1] - .04, p[2] * 1.2, p[3]] : p; }), by(l, 5, 3, 3), { cap: false }), 'verdigris', { tint: mul(T, .9) }); } if (l < 2) for (const [y, r] of [[1.35, .565], [.62, .53]]) g.add(tube(span(0, TAU, by(l, 15, 9)).map(a => [sin(a) * r, y, cos(a) * r, .024]), by(l, 4, 3), { cap: false }), 'verdigris', { tint: mul(T, .85) });
  g.add(lathe(by(l, [[.27, 0], [.29, .03], [.23, .14], [.17, .3], [.15, .42], [.1, .5], [0, .52]], [[.28, 0], [.18, .25], [.13, .45], [0, .52]], [[.28, 0], [.13, .45], [0, .52]]), by(l, 14, 8, 5), { hard: 45 }), 'verdigris', { at: [.03, 1.12, .02], rot: [.08, 0, .1], tint: [1.25, 1.05, .7] }); if (l < 2) { g.add(lathe([[.23, .1], [.265, .005]], by(l, 14, 8)), 'verdigris', { at: [.03, 1.12, .02], rot: [.08, 0, .1], tint: [.3, .28, .22] }); g.add(tube([[.03, 1.55, .02, .018], [.05, 1.12, .03, .02], [.055, 1.0, .035, .05], [.055, .95, .035, .02]], by(l, 5, 3)), 'iron', { tint: IRON.rust }); g.add(cylinder(.03, .3, 5), 'verdigris', { at: [.02, 1.62, .01], tint: T }); }
  g.join(sun(.24, max(1, l), { rays: 11, lost: [] }), { at: [0, 2.12, 0], rot: [0, .4, 0] }); s.join(g, { at: [0, .02, 0], rot: [.1, .3, -.2] }); if (l < 2) { for (let k = 0; k < 6; k++) { const p = [.7 + k * .15, .07, .55 + k * .1]; s.add(put(tube(span(0, TAU, by(l, 8, 5)).map(a => [cos(a) * .12, 0, sin(a) * .07, .022]), by(l, 4, 3), { cap: false }), { at: p, rot: [k % 2 ? 1.2 : .1, -.55, 0] }), 'iron', { tint: IRON.rust }); } }
  bank(s, span(0, TAU, by(l, 14, 8, 5)).slice(1).map(a => [cos(a) * .74, sin(a) * .74]), { h: .32, d: .8, closed: true, l, seed: 11 }); if (l < 1) growth(s, [[.55, .36, .5, .14, 0], [-.6, .42, .4, .11, 1], [-.75, .2, -.1, .13, 0], [.3, .3, -.75, .12, 1]].map(([x, y, z, q, kind]) => ({ p: [x, y, z], n: [x, .7, z], r: q, kind })), l); return s.shade({ reach: .8, dark: .28, rays: 40 });
});
// Creels for lobsters: hoops, laths, a net throat. Three, thrown on one another.
const creel = l => { const s = new Shape(), m = blank(), W = .3, L = .42, hoops = by(l, [-L, 0, L], [-L, L], [-L, L]), arc = (a, x) => [x, .03 + sin(a) * .42, cos(a) * W]; for (const x of hoops) { const P = span(0, PI, by(l, 7, 4, 3)).map(a => arc(a, x)); timber(P, .035, .03, P.map(p => unit([0, p[1], p[2]])), { m, caps: false }); } for (const a of span(0, PI, by(l, 9, 5, 3))) timber([arc(a, -L - .03), arc(a, L + .03)], by(l, .035, .06, .16), .015, [0, sin(a) + .01, cos(a)], { m, caps: false, seam: 4 }); for (const z of by(l, [-.2, -.07, .07, .2], [-.15, .15], [0])) timber([[-L, .02, z], [L, .02, z]], by(l, .06, .12, .4), .02, [0, 1, 0], { m, caps: false }); s.add(m, 'planks', { tint: OLD }); return s; };
parts.lobster_pots = levels(l => { const s = new Shape(); for (const [x, y, z, a, b, c] of [[-.45, 0, 0, .05, .3, 0], [.5, .0, .15, 0, -.25, .04], [.08, .44, .06, .12, .9, .1], [.95, .22, -.62, -1.2, .4, .2]]) s.join(creel(l), { at: [x, y, z], rot: [a, b, c] }); if (l < 1) { netting(s, (u, v) => [-.45 + (u - .5) * .5, .1 + v * .32, .42 - v * .1], 8, 5, 0, { w: .01, sway: 0 }); s.add(tube(span(0, 1, 14).map(t => [-.9 + t * 1.6 + .1 * sin(t * 9), .03 + .4 * smooth(.55, .8, t), .55 - .3 * t + .1 * cos(t * 11), .018]), 4), 'straw', { tint: ROPE }); } age(s, { foot: .25, size: .4, seed: 38 }); return s.shade({ reach: .5, dark: .32, rays: 32 }); });
// Oars planted in the salt, blades up, where a crew lies: seven of them, all leaning one way as in a stroke.
parts.oars = levels(l => { const s = new Shape(), r = rng(29); for (let k = 0; k < 7; k++) { const x = (k - 3) * .52 + r.range(-.06, .06), h = k === 4 ? .62 : 1, o = oar(l), g = put(o, { rot: [0, 0, PI / 2], at: [0, 1.5, 0] }), cut = k === 4 ? warp(g, (a, y, z) => [a, min(y, 1.75 + a * 2), z], 40) : g; s.add(cut, 'planks', { at: [x, -.22, r.range(-.12, .12)], rot: [r.range(.1, .24), r.range(-.5, .5), r.range(-.07, .07)], tint: mul(OLD, r.range(.85, 1.15)) }); if (l < 2) bank(s, span(0, TAU, by(l, 7, 5)).slice(1).map(a => [x + cos(a) * .05, sin(a) * .05]), { h: .16, d: .3, closed: true, l: 1, seed: k }); } return s.shade({ reach: .5, dark: .45, rays: 24 }); });
// The figure from under some great bowsprit, 3.4 m: a servant of the sun with bare face and shut eyes, hair blown back, both hands
// about a disc at the breast, robe swept off into the scroll of the bow. It has rolled on its side in the salt and lies there like
// a sleeper, head to +x, looking toward +z. A crown of gilded rays, half of them gone.
const H1 = 1.7, FIGURE = (() => {
  const both = (a, b, r0, r1) => [S.limb(a, b, r0, r1), S.limb([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], r0, r1)], pair = f => S.union(f(1), f(-1)), H = [0, H1, .1];
  const at = (x, y, z) => [H[0] + x, H[1] + y, H[2] + z];
  const skull = S.blend(.045, S.ellipsoid([.125, .16, .14], at(0, .02, 0)), S.ellipsoid([.095, .1, .1], at(0, -.09, .035)), S.ellipsoid([.045, .035, .04], at(0, -.155, .095)));
  // Cut deep, as a ship's carver cuts for people who look up from a quay: heavy brows, hollow sockets, lids shut over them.
  const brows = S.blend(.014, skull, S.limb(at(0, .05, .124), at(0, -.036, .164), .012, .019), pair(g => S.limb(at(g * .014, .058, .128), at(g * .098, .046, .088), .021, .014)), pair(g => S.ellipsoid([.017, .013, .017], at(g * .019, -.042, .14))), pair(g => S.ellipsoid([.036, .034, .03], at(g * .062, -.05, .088))));
  const eyes = S.blend(.006, S.carve(.012, brows, pair(g => S.ellipsoid([.042, .029, .036], at(g * .053, .012, .142)))), pair(g => S.ellipsoid([.033, .019, .022], at(g * .053, .008, .108))), S.limb(at(-.04, -.084, .118), at(.04, -.084, .118), .021), S.limb(at(-.03, -.118, .118), at(.03, -.118, .118), .022));
  const features = S.carve(.004, eyes, S.limb(at(-.05, -.101, .144), at(.05, -.101, .144), .012), pair(g => S.limb(at(g * .024, -.008, .14), at(g * .086, -.008, .118), .009)));
  const hair = S.blend(.05, S.ellipsoid([.165, .18, .16], at(0, .05, -.06)), ...both(at(.13, 0, -.05), [.2, 1.38, -.12], .085, .05), S.limb(at(0, .05, -.14), [0, 1.3, -.24], .13, .07)), waves = (x, y, z) => hair(x, y, z) + abs(sin((y + abs(x) * .9 - z * .6) * 34)) * .016;
  const robe = S.blend(.12, S.limb([-.17, 1.4, -.01], [.17, 1.4, -.01], .125), S.ellipsoid([.2, .22, .16], [0, 1.25, .05]), S.limb([0, 1.15, .02], [0, .62, .0], .2, .19), S.limb([0, .62, 0], [0, .12, -.22], .19, .1), S.limb([0, 1.6, .05], [0, 1.42, .02], .07, .09));
  const folds = (x, y, z) => robe(x, y, z) + (1 - abs(sin((x * 1.1 + z * .5 + (y - .4) * .35 * Math.sign(x + .001)) * 21 + noise(x * 4, y * 2, z * 4, 6) * 1.2))) * .03 * smooth(1.3, .95, y);
  const arms = S.blend(.045, ...both([.27, 1.4, 0], [.33, 1.1, .08], .085, .072), ...both([.33, 1.1, .08], [.11, 1.13, .27], .07, .045), ...both([.12, 1.13, .27], [.045, 1.19, .3], .042, .03)), disc = S.both((x, y, z) => hypot(x, y - 1.2) - .15, (x, y, z) => abs(z - .245 - .02 * cos(hypot(x, y - 1.2) * 60)) - .03);
  // The face needs a finer grid than the robe, so the head is carved by itself: [body, head, both].
  const head = S.blend(.012, features, S.carve(.02, waves, S.ellipsoid([.112, .165, .2], at(0, -.03, .12)))), body = S.union(S.blend(.03, folds, arms), disc); return [body, head, S.union(body, head)];
})();
// One trunk, not planks: the joints of the boards are drawn apart so that none runs across the face.
const trunk = m => { for (let v = 0; v < m.uv.length; v += 2) m.uv[v] = m.uv[v] * .5 + TRUNK; return m; }, TRUNK = .11;
parts.figurehead = levels(l => {
  const s = new Shape(), g = new Shape(), k = 1.62;
  const cut = l ? [carve(FIGURE[2], [-.5, -.05, -.42], [.5, 2, .42], by(l, 0, .03, .06), by(l, 0, 620, 90), { error: by(l, 0, .03, .2), hard: 48 })] : [carve(FIGURE[0], [-.5, -.05, -.42], [.5, 1.66, .42], .022, 800, { error: .03, hard: 48 }), carve(FIGURE[1], [-.34, 1.24, -.4], [.34, 2, .4], .009, 1250, { error: .0095, hard: 70 })];
  for (const m of cut) g.add(trunk(m), 'planks', { scale: k, tint: (x, y, z) => { const X = abs(x) / k, Y = y / k - H1, line = z > .1 * k ? max(smooth(.013, .004, abs(Y + .101)) * smooth(.06, .045, X), smooth(.012, .004, abs(Y + .008)) * smooth(.012, .02, abs(X - .055) - .035 < 0 ? .02 : 0), smooth(.014, .006, abs(Y - .055)) * smooth(.1, .09, X) * smooth(.008, .02, X) * .6) : 0; return mix3(mix3([1.0, .92, .8], LIME, smooth(-.25, .15, fbm(x * 2.2, y * 2.2, z * 2.2, 7, 3))), [.1, .08, .07], line * .85); } });     // of the paint only the lines of mouth, lids and brows are left
  { const q = blank(), c = 1.76 * k; for (let j = 0; j < 13; j++) { if ([2, 5, 6, 10].includes(j)) continue; const a = -1.75 + j / 12 * 3.5, p = (d, e, z) => [sin(a) * d + cos(a) * e, c + cos(a) * d - sin(a) * e, z], w = by(l, .055, .06, .08), L = j % 2 ? .6 : .74; for (const [z, o] of [[.03, 1], [-.03, -1]]) quad(q, p(.24, -w, z), p(.24, w, z), p(L, .008, z * .4), p(L, -.008, z * .4), [0, 0, o], [[0, 0], [.1, 0], [.1, .4], [0, .4]]); for (const e of [1, -1]) if (l < 2) quad(q, p(.24, e * w, .03), p(L, e * .008, .012), p(L, e * .008, -.012), p(.24, e * w, -.03), [cos(a) * e, -sin(a) * e, 0], [[0, 0], [.4, 0], [.4, .06], [0, .06]]); } g.add(q, 'gold', { at: [0, 0, -.06], tint: GILT }); }
  if (l < 2) { const N = by(l, 11, 6), as = span(0, 1.75 * PI, N), P = as.map(a => { const R = .46 * (1 - a * .085); return [0, .2 - R * sin(a) * 1.0, -.36 - .46 + R * cos(a)]; }); g.add(timber(P, .36, .2, P.map(p => unit([0, p[1] - .2, p[2] + .82])), { soft: true }), 'planks', { tint: TAR }); }
  const o = new Shape(); s.join(g, { at: [-1.6, .3, 0], rot: [0, 0, -PI / 2 + .13] }); o.join(s, { rot: [-.42, 0, 0] }); centre([o]);
  bank(o, span(0, TAU, by(l, 18, 10, 6)).slice(1).map(a => [-.1 + cos(a) * 1.45, -.12 + sin(a) * .4]), { h: .3, d: .85, closed: true, l, seed: 13 }); age(o, { foot: .4, size: .6, seed: 40, streak: .2 }); return o.shade({ reach: .7, dark: .3, rays: 40 });
});
// The lantern from the stern of a ship, on what is left of its post, 3.3 m high; the glass is gone. The flame is at (.42, 2.62, 0):
//   b.lamp(x, 2.62, z, 0, 1.2, { reach: 9, power: 1, id })      and, only while it burns, the light within:
//   b.whileLit(id, 'lantern_ship_lit', x, z, yaw)               at the same place, yaw and scale.
const LAMP = [.42, 2.62, 0];
parts.lantern_ship = levels(l => {
  const s = new Shape(); s.add(timber([[0, -.2, 0], [-.05, 1.5, .03], [.02, 2.95, 0]], .24, .24, [1, 0, 0], { ends: [0, .25], taper: .8 }), 'planks', { tint: OLD }); s.add(tube([[-.02, 2.1, 0, .035], [.2, 2.12, 0, .035], [.38, 2.2, 0, .035], [.42, 2.3, 0, .05]], by(l, 5, 4, 3)), 'verdigris', { tint: [1, 1, .95] }); const g = new Shape(), n = 7, y = -.32;
  g.add(lathe([[0, 0], [.2, 0], [.24, .04], [.24, .08], [.12, .1], [0, .1]], by(l, 14, 7, 5), { hard: 30 }), 'verdigris', { at: [0, y, 0], tint: [1.1, 1.05, .95] }); g.add(lathe(by(l, [[.3, 0], [.31, .04], [.24, .1], [.2, .2], [.1, .28], [.06, .34], [.08, .38], [.05, .43], [0, .46]], [[.3, 0], [.3, .04], [.2, .18], [.06, .34], [0, .46]], [[.3, 0], [.2, .18], [0, .4]]), by(l, 14, 7, 5), { hard: 40 }), 'verdigris', { at: [0, .24, 0], tint: [1.1, 1.05, .95] }); g.add(lathe([[0, .24], [.3, .24]], by(l, 14, 7, 5)), 'verdigris', { tint: [.4, .36, .28] });
  if (l < 2) for (let k = 0; k < n; k++) { const a = k / n * TAU; g.add(tube([[sin(a) * .21, y + .07, cos(a) * .21, .016], [sin(a) * .275, .0, cos(a) * .275, .014], [sin(a) * .26, .26, cos(a) * .26, .016]], by(l, 4, 3), { cap: false }), 'verdigris', { tint: [.95, .92, .85] }); } g.add(cylinder(.05, .16, by(l, 7, 5, 4)), 'bone', { at: [0, y + .1, 0], tint: [1.1, 1, .85] }); s.join(g, { at: LAMP, rot: [0, 0, .04] });
  bank(s, span(0, TAU, by(l, 10, 6, 5)).slice(1).map(a => [cos(a) * .14, sin(a) * .14]), { h: .3, d: .55, closed: true, l: max(1, l), seed: 5 }); age(s, { foot: .5, size: .6, seed: 39 }); return s.shade({ reach: .6, dark: .35, rays: 32 });
});
parts.lantern_ship_lit = levels(l => { const s = new Shape(); s.add(lathe(by(l, [[0, -.14], [.035, -.1], [.045, -.03], [.02, .06], [0, .12]], [[0, -.14], [.045, -.04], [0, .12]], [[0, -.14], [.05, -.02], [0, .12]]), by(l, 7, 4, 3), { hard: 80 }), 'bone', { at: LAMP, tint: [2, 1.35, .6], glow: 1, sway: (x, y) => .3 * smooth(2.5, 2.75, y) }); s.add(lathe([[.2, .235], [0, .23]], by(l, 9, 6, 4)), 'bone', { at: LAMP, tint: [1.4, .8, .35], glow: .5 }); s.add(lathe([[0, -.215], [.2, -.23]], by(l, 9, 6, 4)), 'bone', { at: LAMP, tint: [1.4, .8, .35], glow: .5 }); return s; });

/* ---------------------------------------------------------------- far off */
// The third level has few corners to hold shadow and wear, so it came out brighter or darker than the thing itself and would blink
// when it changes over. Each was compared with its first level in pictures from front and back; this is what was missing.
const FAR = { wreck_ribs: .7, wreck_bow: 1.45, wreck_cog: 1.25, wreck_barge: .9, boat_row: 1.1, boat_stack: .8, quay_corner: 1.35, quay_stair: .87, pier: 1.85, pier_fallen: 1.45, chain_heap: .85, chain_up: 1.33, anchor: 1.34, net_poles: 1.65, net_heap: 1.25, harbour_crane: 1.1, capstan: 1.25, buoy_bell: 1.18, oars: 2.4, lantern_ship: 1.18, lantern_ship_lit: 1.3, steamer_a: 1.45, steamer_b: 1.15 };
for (const [name, k] of Object.entries(FAR)) { const make = parts[name]; parts[name] = () => { const all = make(); for (const g of all[2].groups.values()) for (let v = 0; v < g.c.length; v++) if (v % 4 < 3) g.c[v] *= k; return all; }; }


await build(parts);
