// The Hollow: the plain's sculpture. The colossal hooded mourners of the Crown, the veiled woman of the kirkyards, the
// bones of older giants and the great bell.
//
//   node scripts/plain/build/sculpture.mjs [name ...]
//
// How the figures are made: a body of signed distance fields, a cloth of some thirty thousand threads hung on it that falls
// until it rests (drape), the whole turned to solid stone (solid), then broken, cracked and grounded in rough rock.
import { MeshoptSimplifier } from '../tools.mjs';
import { Shape, lean, S, box, split, sheet, put, normals, carve, thin, compact, tube, boxUV, rng, noise, fbm, ridged, clamp, lerp, smooth, build } from '../kit.mjs';

const PI = Math.PI, hyp = Math.hypot;

/* ---------------------------------------------------------------- tools of this workshop */
// A chain of points [x, y, z, r] as one limb. `flat`: how many times wider it is along `side` than across (a rib's blade).
function chain(pts, { flat = 1, side = [0, 0, 1], k = 0 } = {}) {
  const seg = pts.slice(1).map((b, i) => { const a = pts[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return { a, d, l: d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, ra: a[3], rb: b[3] }; });
  return (x, y, z) => {
    let best = 1e9;
    for (const s of seg) {
      const t = clamp(((x - s.a[0]) * s.d[0] + (y - s.a[1]) * s.d[1] + (z - s.a[2]) * s.d[2]) / s.l), r = s.ra + (s.rb - s.ra) * t;
      let px = x - s.a[0] - s.d[0] * t, py = y - s.a[1] - s.d[1] * t, pz = z - s.a[2] - s.d[2] * t, v;
      if (flat === 1) v = hyp(px, py, pz) - r;
      else { const w = px * side[0] + py * side[1] + pz * side[2]; px -= w * side[0]; py -= w * side[1]; pz -= w * side[2]; const q = hyp(px, py, pz), e = hyp(q / r, w / (r * flat)), g = hyp(q / (r * r), w / (r * r * flat * flat)); v = g > 1e-6 ? e * (e - 1) / g : -r; }
      if (k && best < 1e8) { const h = clamp(.5 + .5 * (v - best) / k); best = lerp(v, best, h) - k * h * (1 - h); } else if (v < best) best = v;
    }
    return best;
  };
}
// Points on a smooth curve through `pts` (each may carry more numbers, a radius say), n to a span.
const spline = (a, b, c, d, t) => b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
function curve(pts, n = 6) {
  const out = [], at = i => pts[clamp(i, 0, pts.length - 1)];
  for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < n; s++) out.push(spline(at(i - 1), at(i), at(i + 1), at(i + 2), s / n));
  out.push(pts[pts.length - 1].slice()); return out;
}
// Values from a list of [y, v ...] rows, eased between them.
const rows = list => y => { if (y <= list[0][0]) return list[0].slice(1); for (let i = 1; i < list.length; i++) if (y < list[i][0]) { const a = list[i - 1], b = list[i], t = smooth(a[0], b[0], y); return a.slice(1).map((v, k) => lerp(v, b[k + 1], t)); } return list[list.length - 1].slice(1); };
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const turn = (n, seed) => { let h = Math.imul(n[0], 374761393) ^ Math.imul(n[1], 668265263) ^ Math.imul(n[2], 1442695041) ^ Math.imul(seed, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return h ^ (h >>> 16); };
// Broken stone: flat facets that meet at sharp edges, about -1..1. s: the size of one.
function facets(x, y, z, s, seed) {
  x /= s; y /= s; z /= s; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let best = 1e9, v = 0;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const h = turn([X + i, Y + j, Z + k], seed), r = q => ((h >>> q) & 255) / 255, px = x - X - i - r(0), py = y - Y - j - r(8), pz = z - Z - k - r(16), d = px * px + py * py + pz * pz;
    if (d < best) { best = d; v = (r(4) - .5) * 1.1 + (r(12) - .5) * 1.7 * px + (r(20) - .3) * 1.5 * py + (r(24) - .5) * 1.7 * pz; }
  }
  return v;
}
// A crack: a plane through c that wanders, open only within r of it. Returns 0..1, 1 at its bottom. w: half its width.
function crack(n, c, r, w, seed) {
  const l = hyp(...n); n = n.map(v => v / l);
  return (x, y, z) => { const a = x - c[0], b = y - c[1], q = z - c[2], m = smooth(r, r * .5, hyp(a, b, q)); return m && m * smooth(w, 0, Math.abs(a * n[0] + b * n[1] + q * n[2] + noise(x / 7, y / 7, z / 7, seed) * 2.6 + noise(x / 2.3, y / 2.3, z / 2.3, seed + 1) * .5)); };
}

// carve() lays texture on as it goes, which splits its vertices; joined again they can be thinned freely.
function weld(m) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [] };
  for (const v of m.i) { const k = m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2]; let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); } o.i.push(j); }
  return o;
}
// The same form in about `count` triangles: with care for the finest level, for the others by its form alone.
function less(m, count, lod = 0, error = .03) {
  m = weld(m); if (!lod) return boxUV(thin(m, count, error));
  const p = Float32Array.from(m.p), n = Float32Array.from(m.n), I = Uint32Array.from(m.i); let [idx] = MeshoptSimplifier.simplifyWithAttributes(I, p, 3, n, 3, [.12, .12, .12], null, count * 3, 1, []);
  if (idx.length > count * 4.5) [idx] = MeshoptSimplifier.simplifySloppy(I, p, 3, null, count * 3, 1);
  return boxUV(compact({ ...m, i: Array.from(idx) }));
}

/* ---------------------------------------------------------------- cloth */
// A field sampled on a lattice, read back between its points: fast, whatever it cost to make.
function lattice(f, min, max, cell) {
  const N = [0, 1, 2].map(k => Math.ceil((max[k] - min[k]) / cell) + 1), [nx, ny, nz] = N, D = new Float32Array(nx * ny * nz);
  if (f) for (let k = 0, q = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) D[q++] = f(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
  const at = (x, y, z) => {
    x = clamp((x - min[0]) / cell, 0, nx - 1.001); y = clamp((y - min[1]) / cell, 0, ny - 1.001); z = clamp((z - min[2]) / cell, 0, nz - 1.001);
    const i = x | 0, j = y | 0, k = z | 0, u = x - i, v = y - j, w = z - k, o = (k * ny + j) * nx + i, a = nx, b = nx * ny;
    return ((D[o] * (1 - u) + D[o + 1] * u) * (1 - v) + (D[o + a] * (1 - u) + D[o + a + 1] * u) * v) * (1 - w) + ((D[o + b] * (1 - u) + D[o + b + 1] * u) * (1 - v) + (D[o + a + b] * (1 - u) + D[o + a + b + 1] * u) * v) * w;
  };
  return Object.assign(at, { D, N, min, max, cell });
}
// Rounds a lattice off a little (1 2 1 along each axis), as a chisel and four thousand winters would.
function soften(L, times = 1) {
  const D = L.D, [nx, ny, nz] = L.N, st = [1, nx, nx * ny], n = [nx, ny, nz];
  for (let q = 0; q < times; q++) for (let ax = 0; ax < 3; ax++) { const s = st[ax], u = (ax + 1) % 3, v = (ax + 2) % 3; for (let b = 0; b < n[v]; b++) for (let a = 0; a < n[u]; a++) { let o = a * st[u] + b * st[v], last = D[o]; for (let i = 1; i < n[ax] - 1; i++) { o += s; const c = D[o]; D[o] = last * .25 + c * .5 + D[o + s] * .25; last = c; } } }
  return L;
}
// Hangs a cloth on a body and lets it fall until it rests (threads as constraints, thousands of small steps).
//   surf(u, v) -> [x, y, z]  where it starts        full(u, v) -> [a, b]  how much longer it is than that along u and v: the surplus makes the folds
//   pin(u, v)                where it is held       pleat(u, v)           metres it is pushed out at first, to say where folds begin
//   closed                   u runs all the way round                     bend, bend2   how it resists small and wide folds
function drape({ surf, full, pin, pleat, body, nu, nv, closed = false, steps = 2000, h = 1 / 300, g = 50, gap = .5, bend = .06, bend2 = .015, rub = .35, wind = null, floor = 0 }) {
  const n = (nu + 1) * (nv + 1), X = new Float64Array(n * 3), O = new Float64Array(n * 3), M = new Float64Array(n * 3), W = new Float64Array(n), id = (i, j) => j * (nu + 1) + (closed ? i % nu : i), wrap = i => closed ? i % nu : i, eu = closed ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = j * (nu + 1) + i; X.set(surf(i / nu, j / nv), q * 3); W[q] = pin(i / nu, j / nv) || closed && i === nu ? 0 : 1; }
  const A = [], B = [], R = [], K = [], link = (a, b, r, k) => { A.push(a * 3); B.push(b * 3); R.push(r); K.push(k); };
  const len = (a, b) => hyp(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]);
  const lu = (i, j) => len(id(i, j), id(i + 1, j)) * full((i + .5) / nu, j / nv)[0], lv = (i, j) => len(id(i, j), id(i, j + 1)) * full(i / nu, (j + .5) / nv)[1];
  for (let j = 0; j <= nv; j++) for (let i = 0; i < eu; i++) {
    if (closed || i < nu) link(id(i, j), id(i + 1, j), lu(i, j), 1);
    if (j < nv) link(id(i, j), id(i, j + 1), lv(i, j), 1);
    if (j < nv && (closed || i < nu)) { const r = hyp((lu(i, j) + lu(i, j + 1)) / 2, (lv(i, j) + lv(wrap(i + 1), j)) / 2); link(id(i, j), id(i + 1, j + 1), r, .35); link(id(i + 1, j), id(i, j + 1), r, .35); }
    if (closed || i < nu - 1) link(id(i, j), id(i + 2, j), lu(i, j) + lu(wrap(i + 1), j), bend);
    if (closed || i < nu - 3) link(id(i, j), id(i + 4, j), lu(i, j) + lu(wrap(i + 1), j) + lu(wrap(i + 2), j) + lu(wrap(i + 3), j), bend2);
    if (j < nv - 1) link(id(i, j), id(i, j + 2), lv(i, j) + lv(i, j + 1), bend * 1.5);
  }
  const cloth = { p: X, i: [], nu, nv }; if (pleat) push(cloth, (u, v, o) => W[o] && pleat(u, v), 1);
  M.set(X); const C = A.length, a = Int32Array.from(A), b = Int32Array.from(B), r = Float64Array.from(R), k = Float64Array.from(K), e = body.cell * .5;
  for (let s = 0; s < steps; s++) {
    const keep = Math.exp(-4 * h) * (s > steps * .75 ? .93 : 1);                    // (toward the end it is calmed)
    for (let q = 0; q < n; q++) {
      if (!W[q]) continue; const p = q * 3, w = wind ? wind(X[p], X[p + 1], X[p + 2]) : null; O[p] = X[p]; O[p + 1] = X[p + 1]; O[p + 2] = X[p + 2];
      X[p] += (X[p] - M[p]) * keep + (w ? w[0] * h * h : 0); X[p + 1] += (X[p + 1] - M[p + 1]) * keep + ((w ? w[1] : 0) - g) * h * h; X[p + 2] += (X[p + 2] - M[p + 2]) * keep + (w ? w[2] * h * h : 0);
    }
    for (let c0 = 0; c0 < C; c0++) {
      const c = s & 1 ? C - 1 - c0 : c0, i = a[c], j = b[c], wi = W[i / 3], wj = W[j / 3], ws = wi + wj; if (!ws) continue;
      const dx = X[j] - X[i], dy = X[j + 1] - X[i + 1], dz = X[j + 2] - X[i + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9, m = (l - r[c]) / l * k[c] / ws;
      X[i] += dx * m * wi; X[i + 1] += dy * m * wi; X[i + 2] += dz * m * wi; X[j] -= dx * m * wj; X[j + 1] -= dy * m * wj; X[j + 2] -= dz * m * wj;
    }
    for (let q = 0; q < n; q++) {
      if (!W[q]) continue; const p = q * 3, d = body(X[p], X[p + 1], X[p + 2]) - gap; let hit = false;
      if (d < 0) {
        const gx = body(X[p] + e, X[p + 1], X[p + 2]) - body(X[p] - e, X[p + 1], X[p + 2]), gy = body(X[p], X[p + 1] + e, X[p + 2]) - body(X[p], X[p + 1] - e, X[p + 2]), gz = body(X[p], X[p + 1], X[p + 2] + e) - body(X[p], X[p + 1], X[p + 2] - e);
        const m = Math.max(d, -e * 2) / (hyp(gx, gy, gz) || 1); X[p] -= gx * m; X[p + 1] -= gy * m; X[p + 2] -= gz * m; hit = true;
      }
      if (X[p + 1] < floor + gap) { X[p + 1] = floor + gap; hit = true; }
      if (hit) { X[p] += (O[p] - X[p]) * rub; X[p + 1] += (O[p + 1] - X[p + 1]) * rub * .5; X[p + 2] += (O[p + 2] - X[p + 2]) * rub; }
      M[p] = O[p]; M[p + 1] = O[p + 1]; M[p + 2] = O[p + 2];
    }
  }
  if (closed) for (let j = 0; j <= nv; j++) for (let q = 0; q < 3; q++) X[(j * (nu + 1) + nu) * 3 + q] = X[j * (nu + 1) * 3 + q];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const o = j * (nu + 1) + i; cloth.i.push(o, o + nu + 1, o + 1, o + 1, o + nu + 1, o + nu + 2); }
  return cloth;
}
// Pushes a cloth out along its normal: fn(u, v, point, bow) -> metres. bow: how far it is bent there across `w` threads (0 flat).
function push(c, fn, w = 5) {
  const { p: P, nu, nv } = c, Y = P.slice(), id = (i, j) => (clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)) * 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const o = id(i, j), a = id(i - w, j), b = id(i + w, j), ch = hyp(Y[a] - Y[b], Y[a + 1] - Y[b + 1], Y[a + 2] - Y[b + 2]) || 1, bow = hyp(Y[a] + Y[b] - 2 * Y[o], Y[a + 1] + Y[b + 1] - 2 * Y[o + 1], Y[a + 2] + Y[b + 2] - 2 * Y[o + 2]) / 2 / ch;
    const m = fn(i / nu, j / nv, o / 3, bow); if (!m) continue;
    const d = id(i, j - 1), t = id(i, j + 1), l = id(i - 1, j), r = id(i + 1, j), p = [0, 1, 2].map(k => Y[r + k] - Y[l + k]), q = [0, 1, 2].map(k => Y[d + k] - Y[t + k]), N = [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], L = hyp(...N) || 1;
    for (let k = 0; k < 3; k++) P[o + k] += N[k] / L * m;
  }
}
// Small folds between the great ones: they run down the cloth's own threads, and only where it hangs flat.
const flute = (c, count, amp, seed) => push(c, (u, v, o, bow) => {
  const A = amp(u, v) * smooth(.36, .08, bow); if (!A) return 0;
  const f = u * count + noise(u * count * .3, v * 3, 1, seed) * 1.1, g = f - Math.floor(f); return (Math.pow(Math.sin(g * PI), .7) - .62) * A * (.55 + .9 * Math.abs(noise(Math.floor(f) * 1.7, v * 2.2, 5, seed + 1)));
});
// Turns cloths and a core into one solid on a lattice: metres to its surface, less the cloth's thickness. What no ball of
// ball(y) metres can reach from outside is filled, so there are no hollows to pay triangles for.
function solid(cloths, core, min, max, cell, { thick = .4, ball = () => 1.5 } = {}) {
  const L = lattice(null, min, max, cell), D = L.D, [nx, ny, nz] = L.N, band = cell * 2, X = nx, Z = nx * ny; D.fill(1e3);
  for (const m of cloths) for (let t = 0; t < m.i.length; t += 3) {
    const a = m.i[t] * 3, b = m.i[t + 1] * 3, c = m.i[t + 2] * 3, P = m.p, ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[b] - ax, uy = P[b + 1] - ay, uz = P[b + 2] - az, vx = P[c] - ax, vy = P[c + 1] - ay, vz = P[c + 2] - az;
    const lo = [Math.min(0, ux, vx) + ax, Math.min(0, uy, vy) + ay, Math.min(0, uz, vz) + az], hi = [Math.max(0, ux, vx) + ax, Math.max(0, uy, vy) + ay, Math.max(0, uz, vz) + az];
    const i0 = [0, 1, 2].map(q => Math.max(0, Math.floor((lo[q] - band - min[q]) / cell))), i1 = [0, 1, 2].map(q => Math.min(L.N[q] - 1, Math.ceil((hi[q] + band - min[q]) / cell)));
    const uu = ux * ux + uy * uy + uz * uz, uv = ux * vx + uy * vy + uz * vz, vv = vx * vx + vy * vy + vz * vz;
    for (let k = i0[2]; k <= i1[2]; k++) for (let j = i0[1]; j <= i1[1]; j++) for (let i = i0[0]; i <= i1[0]; i++) {
      const wx = min[0] + i * cell - ax, wy = min[1] + j * cell - ay, wz = min[2] + k * cell - az, d1 = ux * wx + uy * wy + uz * wz, d2 = vx * wx + vy * wy + vz * wz, d3 = d1 - uu, d4 = d2 - uv, d5 = d1 - uv, d6 = d2 - vv; let s, q;
      const vc = d1 * d4 - d3 * d2, vb = d5 * d2 - d1 * d6, va = d3 * d6 - d5 * d4;      // (the nearest point on a triangle, after Ericson)
      if (d1 <= 0 && d2 <= 0) { s = 0; q = 0; } else if (d3 >= 0 && d4 <= d3) { s = 1; q = 0; } else if (vc <= 0 && d1 >= 0 && d3 <= 0) { s = d1 / (d1 - d3 || 1); q = 0; } else if (d6 >= 0 && d5 <= d6) { s = 0; q = 1; }
      else if (vb <= 0 && d2 >= 0 && d6 <= 0) { s = 0; q = d2 / (d2 - d6 || 1); } else if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { q = (d4 - d3) / (d4 - d3 + d5 - d6 || 1); s = 1 - q; } else { const n = 1 / (va + vb + vc); s = vb * n; q = vc * n; }
      const d = Math.sqrt((wx - ux * s - vx * q) ** 2 + (wy - uy * s - vy * q) ** 2 + (wz - uz * s - vz * q) ** 2), o = (k * ny + j) * nx + i; if (d < D[o]) D[o] = d;
    }
  }
  for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) { const v = core(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell) + thick; if (v < D[o]) D[o] = v; }
  // farther out the distance is handed on from neighbour to neighbour, there and back
  const near = [[-1, 0, 0], [0, -1, 0], [0, 0, -1], [-1, -1, 0], [1, -1, 0], [-1, 0, -1], [1, 0, -1], [0, -1, -1], [0, 1, -1]].map(([i, j, k]) => [i, j, k, (k * ny + j) * nx + i, cell * hyp(i, j, k)]);
  for (const w of [1, -1]) for (let k = w > 0 ? 0 : nz - 1; k >= 0 && k < nz; k += w) for (let j = w > 0 ? 0 : ny - 1; j >= 0 && j < ny; j += w) for (let i = w > 0 ? 0 : nx - 1; i >= 0 && i < nx; i += w) {
    const o = (k * ny + j) * nx + i; let d = D[o]; for (const n of near) { const a = i + n[0] * w, b = j + n[1] * w, c = k + n[2] * w; if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue; const v = D[o + n[3] * w] + n[4]; if (v < d) d = v; } D[o] = d;
  }
  // how far does a ball come from outside? then outward again from everywhere it came to
  const far = new Uint8Array(D.length), Q = new Int32Array(D.length), B = Float32Array.from({ length: ny }, (_, j) => ball(min[1] + j * cell)); let head = 0, tail = 0;
  const go = o => { if (!far[o] && D[o] > B[(o / nx | 0) % ny]) { far[o] = 1; Q[tail++] = o; } };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!i || !k || i === nx - 1 || k === nz - 1 || j === ny - 1) go((k * ny + j) * nx + i);
  while (head < tail) { const o = Q[head++], i = o % nx, j = (o / nx | 0) % ny, k = o / Z | 0; if (i) go(o - 1); if (i < nx - 1) go(o + 1); if (j) go(o - X); if (j < ny - 1) go(o + X); if (k) go(o - Z); if (k < nz - 1) go(o + Z); }
  // (only straight toward the wall: a slit between two folds stays shut)
  let edge = Array.from(Q.subarray(0, tail)); const most = Math.ceil((Math.max(...B) - thick) / cell), age = new Uint8Array(D.length);
  for (let s = 0; s < most; s++) { const next = []; for (const o of edge) for (const d of [1, -1, X, -X, Z, -Z]) { const q = o + d; if (q >= 0 && q < D.length && !far[q] && D[q] > thick && D[q] < D[o] - cell * .15 && s < (B[(o / nx | 0) % ny] - thick) / cell) { far[q] = 1; next.push(q); } } edge = next; }
  for (let o = 0; o < D.length; o++) D[o] = far[o] ? D[o] - thick : D[o] > thick ? -Math.min(D[o], cell * 2) : D[o] - thick;
  return L;
}
// Rings from a cloth's top to its hem as the surface it starts from. ring(half width, [y, z] in front, [y, z] behind): a = 0 is
// the front, PI / 2 is +x, PI the back. list: [[metres along the cloth, ring], ...]; slit(s) leaves the front open by an angle.
const ring = (w, f, b, up = 0, out = 0, cx = 0) => a => { const c = .5 - .5 * Math.cos(a), q = Math.sin(a) ** 2; return [cx + Math.sin(a) * w, lerp(f[0], b[0], c) + up * q, lerp(f[1], b[1], c) + out * q]; };
function rings(list, slit = null) {
  const len = list[list.length - 1][0];
  return (u, v) => { const s = v * len, d = slit ? slit(s)[0] : 0, a = d + u * (2 * PI - 2 * d); let k = 0; while (k < list.length - 2 && s > list[k + 1][0]) k++; const R = i => list[clamp(i, 0, list.length - 1)][1](a); return spline(R(k - 1), R(k), R(k + 1), R(k + 2), (s - list[k][0]) / (list[k + 1][0] - list[k][0])); };
}
// Where the great folds begin: count of them round the cloth, as deep as the surplus full(s) allows, k metres at most or so.
const waves = (count, full, len, k, seed) => (u, v) => { const a = u * 2 * PI; return Math.cos(a * count + noise(Math.cos(a) * 1.5, v * len / 40, Math.sin(a) * 1.5, seed) * 3) * Math.sqrt(Math.max(0, full(v * len)[0] - 1.08)) * k; };

// Weathered bone: bleached where the sky reaches it, brown at the foot, moss on what looks up, cracks and lichen. s: the size of its stains, metres.
function boneTint({ s = 1, foot = .8, seed = 3, moss = .5, base = [1.35, 1.32, 1.3] } = {}) {
  return (x, y, z, nx, ny, nz) => {
    const n = fbm(x / s, y / s, z / s, seed, 3), f = fbm(x / s * 3.1, y / s * 3.1, z / s * 3.1, seed + 7, 2);
    let c = mul3(base, 1 + n * .22 + f * .14);
    c = mix3(c, [.8, .62, .44], smooth(.1, .75, n + f * .5) * .55);                                  // old stains
    c = mix3(c, [.52, .42, .3], smooth(foot, 0, y + n * foot * .5) * .85);                           // the earth's brown
    c = mix3(c, [.5, .62, .28], smooth(.35, .9, ny + n * .5) * moss * smooth(-.2, .5, f + n));       // moss
    c = mix3(c, [1.25, 1.12, .62], smooth(.42, .62, noise(x / s * 2.3, y / s * 2.3, z / s * 2.3, seed + 20)) * .4);  // lichen
    return mul3(c, lerp(.62, 1.05, smooth(-.7, .5, ny)));
  };
}

/* ---------------------------------------------------------------- the mourners of the Crown */
// Both stand 87 m tall here and are drawn out to 92 at the end. x: their left (the survivor's right), z: toward the survivor.
const PRAY = {
  head: [[-.8, 77.5, 10.5], .74, .08], elbow: [13.4, 50.5, .8], fore: [12.6, 48.8, 3], wrist: [4.4, 53.4, 13], knee: [-4.8, 24, 5],
  rim: ring(4.6, [62, 13.6], [77, 23], 0, 0, -1), rimAt: [-1, 69.5, 18.3], rimTilt: .9,
  rings: [[5, ring(6.4, [61.4, 13.4], [84, 20.4], 0, -1, -1)], [11, ring(7.2, [61, 13.2], [90, 11.5], 0, -1, -.9)], [19, ring(7.4, [60.6, 13], [88, 0], -1, 0, -.7)], [28, ring(7.6, [60, 12.6], [76, -7], 0, 0, -.4)],
    [36, ring(14, [57.5, 12.6], [67.5, -10], 3.6)], [48, ring(17, [54.6, 13.6], [52, -11.6], -2.4)], [72, ring(14.2, [28, 13.4], [28, -11.4])], [97, ring(13.6, [3, 13], [3, -11.6])]],
  slit: rows([[0, .05], [28, .04], [37, .2], [48, .36], [60, .42], [97, .34]]), held: 48,
  eyes: [[-.95, 71.4, 13.7], 2], seed: 3,
  // hands steepled: palms apart, the fingertips meeting before the dark
  hand(q) {
    const out = [S.move(S.ellipsoid([1.15, 3.1, 2.5]), [q * 3.9, 56.6, 15.2], 0, .22, q * .2), S.limb([q * 4.5, 52, 12.4], [q * 4, 55, 14.4], 1.75, 1.6), chain([[q * 3.6, 55.6, 13, .95], [q * 2.6, 58.6, 11.9, .8], [q * 1.2, 61, 12, .6]])];
    [[13.4, 7.6, .74], [15, 8.4, .78], [16.6, 7.9, .74], [18, 6.2, .62]].forEach(([z, l, r], i) => out.push(chain([[q * 3.5, 58.6 - i * .35, z, r * 1.15], [q * 2.75, 58.6 + l * .44, z + .5, r], [q * 1.45, 58.4 + l * .8, z + .7, r * .86], [q * .22, 58.2 + l * 1.02, z + .5, r * .68]])));
    return S.blend(.35, ...out);
  },
  handBox: [[-8, 49, 9], [8, 69, 21]],
  cracks: [crack([.5, .8, .2], [6, 49, 6], 17, .8, 61), crack([-.45, .85, .1], [-12, 33, 4], 14, .75, 62), crack([.2, 1, -.1], [8, 20, 6], 13, .7, 63), crack([.5, .8, 0], [-6, 56, -8], 16, .8, 64)],
  // its left shoulder has fallen: a wall of raw rock beside the neck and a ledge above the elbow
  lost: (x, y, z) => x < 2 || y < 40 ? 9 : Math.max(9.8 - (y - 60) * .1 - x, 57.5 - (x - 9.6) * .7 - (z - 2) * .25 - y),
  blocks: [[19, 2.4, 9, .5, .3, .2, 3.6, 2.8, 3], [20.5, 1.4, 1, 1.2, -.2, .3, 2.6, 2.2, 3], [12.5, 1.6, 17, -.4, .25, -.3, 3.2, 2, 2.4], [-19.5, 1.2, 8, .9, .1, .3, 2.6, 2, 2.2], [17, 5.6, 5.6, .2, .5, .5, 2.4, 2, 2.6]]
};
const WEEP = {
  head: [[.7, 76, 9.5], .8, -.1], elbow: [12.6, 50, 7], fore: [11.8, 50, 9.4], wrist: [5.2, 62, 16.8], knee: [4.6, 25, 5],
  rim: ring(5.4, [60.5, 14.5], [78.4, 24.5], 0, 0, .8), rimAt: [.8, 69.5, 19.4], rimTilt: .84,
  rings: [[5, ring(7, [60, 14.2], [84.5, 21.5], 0, -1, .8)], [11, ring(7.6, [59.6, 14], [89.6, 11.8], 0, -1, .7)], [19, ring(7.6, [59.2, 13.6], [87, 0], -1, 0, .6)], [28, ring(8, [58.6, 13], [75, -7.4], 0, 0, .3)],
    [35, ring(14, [57.5, 13.4], [66.5, -10], 3)], [45, ring(17, [56, 15.4], [53, -11.6], 0, 2)], [71, ring(14.4, [28, 14.4], [28, -11.6])], [97, ring(13.6, [3, 13.6], [3, -11.8])]],
  slit: rows([[0, .05], [28, .05], [36, .28], [45, .5], [60, .46], [97, .3]]), held: 45,
  eyes: [[.75, 71, 14], 2.1], seed: 23,
  // both hands over the face, their backs to the world; the eyes burn between the fingers
  hand(q) {
    const c = .75, out = [S.move(S.ellipsoid([2.15, 3, 1.15]), [c + q * 2.5, 65.6, 20], -q * .25, -.18, q * .1), S.limb([q * 5.6, 58.6, 15.4], [c + q * 3, 63.4, 19], 1.8, 1.6), chain([[c + q * 4.1, 64.4, 19.2, .85], [c + q * 4.55, 67.6, 18.6, .7], [c + q * 4.1, 70, 18, .5]])];
    [[.7, 7.4, .6, -.25], [1.75, 8.8, .66, -.5], [2.95, 8.9, .66, .75], [4, 7.4, .6, .5]].forEach(([x, l, r, s]) => out.push(chain([[c + q * x, 67, 20.2, r * 1.2], [c + q * (x + s * .4), 67 + l * .4, 21, r], [c + q * (x + s), 67 + l * .75, 20.8, r * .88], [c + q * (x + s * .8), 67 + l, 19.8, r * .7]])));
    return S.blend(.35, ...out);
  },
  handBox: [[-9, 51, 11], [9, 80, 24]],
  cracks: [crack([-.6, .8, .1], [-7, 44, 7], 17, .8, 81), crack([.4, .9, .1], [11, 34, 3], 15, .75, 82), crack([-.3, 1, 0], [-4, 14, 9], 12, .7, 83), crack([-.5, .8, 0], [5, 60, -8], 17, .8, 84)],
  // a slab has slid off its right flank, from the hip to the knee
  lost: (x, y, z) => x > -4 || y > 54 || y < 8 ? 9 : Math.max(x + 12.4 - (y - 22) * .09 - z * .05, y - 44 - (x + 12) * .9, 19 + (z - 2) * .2 - y),
  blocks: [[-19.6, 2.8, 5, .4, -.3, .3, 3.8, 3, 3.2], [-18.5, 1.6, 13, 1.1, .3, -.2, 3, 2.4, 2.6], [-21, 1.2, -4, -.5, .1, .4, 2.4, 2, 3], [15, 1.2, 15.4, .9, .1, .3, 2.6, 2, 2.2]]
};
function colossus(o) {
  const lo = [-28, 0, -22], hi = [28, 97, 27], [at, bow, roll] = o.head, both = f => [f(-1), f(1)], q3 = (q, p) => [q * p[0], p[1], p[2]];
  // the body under the cloth: bent back, one knee forward, forearms raised
  const head = S.move(S.blend(2, S.ellipsoid([5, 7, 6.4], [0, 1, -1]), S.ellipsoid([4.2, 6, 4], [0, -2.5, 2.5])), at, 0, bow, roll), neck = S.limb([0, 66, 0], [at[0] * .8, at[1] - 1.5, at[2] - 3.5], 4.8);
  const legs = [chain([[Math.sign(o.knee[0]) * 3.4, 40, 1, 7], [...o.knee, 5.8], [o.knee[0], 4, 3, 5.2], [o.knee[0], 0, 4, 5.2]]), chain([[-Math.sign(o.knee[0]) * 3.6, 40, 0, 7.2], [-Math.sign(o.knee[0]) * 4.2, 22, .4, 6.4], [-Math.sign(o.knee[0]) * 4.4, 0, 0, 6.2]])];
  const trunk = [S.ellipsoid([10, 13, 7.6], [0, 56, -1]), S.limb([-10, 65.4, -2], [10, 65, -2], 3.8), S.limb([0, 50, 0], [0, 38, .5], 8.4, 9), ...legs], arms = both(q => chain([[q * 11, 64, -1.8, 3.8], [...q3(q, o.elbow), 3.2], [...q3(q, o.fore), 3.1], [...q3(q, o.wrist), 2]])), hump = S.limb([0, 62, -2], [at[0] * .5, 72, 0], 7, 5.6);
  const cage = [[-28, -2, -24], [28, 97, 29], 1], torso = lattice(S.blend(1.6, ...trunk), ...cage), body = lattice(S.blend(1.6, ...trunk, hump, ...arms, neck, head), ...cage);
  // the cloak: one cloth from the rim of the hood to the hem, clasped at the throat, thrown over both forearms
  const list = [[0, o.rim], ...o.rings], len = 97, full = rows([[0, 1.05, 1.01], [11, 1.1, 1.02], [19, 1.14, 1.12], [28, 1.2, 1.24], [36, 1.7, 1.08], [48, 2.15, 1.01], [97, 2.4, 1]]), edge = u => smooth(.22, 0, Math.min(u, 1 - u));
  const cloak = drape({ surf: rings(list, o.slit), full: (u, v) => { const f = full(v * len); return [f[0] + edge(u) * .5 * smooth(30, 46, v * len), f[1]]; }, pin: (u, v) => { const s = v * len, e = u === 0 || u === 1; return v === 0 || e && (s < 28 || Math.abs(s - o.held) < 1); }, pleat: waves(21, full, len, 1.9, o.seed), body, nu: 260, nv: 130, steps: 2200, gap: .6 });
  // the robe under it, seen where the cloak parts
  const under = rows([[0, 1.1], [14, 1.7], [62, 2]]), robe = drape({ surf: rings([[0, ring(10.4, [60, 7.6], [61, -9])], [14, ring(9.4, [47, 9.2], [47, -8.6])], [36, ring(10.6, [25, 11], [25, -9])], [62, ring(12, [-1, 12], [-1, -10])]]), closed: true, full: (u, v) => [under(v * 62)[0], 1.01], pin: (u, v) => !v, pleat: waves(13, under, 62, 1.7, o.seed + 5), body: torso, nu: 120, nv: 72, steps: 1300, bend: .12, bend2: .05 });
  for (const c of [cloak, robe]) for (let q = 0; q < c.p.length; q += 3) { const k = 1 - .16 * smooth(44, 2, c.p[q + 1]); c.p[q] *= k; c.p[q + 2] = (c.p[q + 2] - 1) * k + 1; }      // (it stands slender)
  flute(cloak, 34, (u, v) => 2.6 * smooth(.4, .6, v), o.seed + 68); flute(robe, 19, (u, v) => 1.5 * smooth(.1, .4, v), o.seed + 69);
  // solid, but for the cowl: a lid is laid on its rim while the inside is filled, and the dark is cut out of it after
  const lid = { p: [...o.rimAt], i: [] }; for (let i = 0; i <= 40; i++) { lid.p.push(...o.rim(i / 20 * PI)); if (i) lid.i.push(0, i, i + 1); }
  const L = soften(solid([cloak, robe, lid], S.union(S.blend(1.6, ...trunk, hump, ...arms), ...both(q => S.limb([at[0] + q * 2, 78, 3], [q * 9.6, 66.4, -2], 5, 3.6))), lo, hi, .5, { thick: .6, ball: y => 1.6 + 1.4 * smooth(50, 58, y) }));
  const rim = o.rim(PI / 2), dark = S.move(S.ellipsoid([rim[0] - o.rimAt[0] - .35, 8.5, 8.6]), o.rimAt, 0, o.rimTilt, 0);
  // raw rock where it broke, and at the foot it was never freed from
  const raw = g => (x, y, z) => { const d = g(x, y, z); return d > 5 || d < -5 ? d : d + facets(x, y * 1.2, z, 8.5, o.seed + 31) * 2.1 + facets(x, y, z, 3.4, o.seed + 32) * .5; }, lost = raw(o.lost);
  const blocks = o.blocks.map(b => S.move(S.box([b[6], b[7], b[8]], [0, 0, 0], .5), [b[0], b[1], b[2]], b[3], b[4], b[5])), heavy = Math.sign(o.blocks[0][0]);
  const foot = (x, y, z) => { const a = Math.atan2(x, z), n = noise(Math.cos(a) * 2.4, 3, Math.sin(a) * 2.4, o.seed + 8), top = 8 + n * 6.5 + smooth(4, 18, x * heavy) * 3, r = hyp(x / 20.2, z / 17.4); let g = ((r - 1.02 - n * .06) * 17 + (Math.max(0, y) / top) ** 1.5 * 6) * .7; if (y < 9) for (const b of blocks) g = Math.min(g, b(x, y, z)); return g > 5 || g < -5 ? g : g - facets(x, y * 1.7, z, 9, 21) * 3 - facets(x, y * 1.4, z, 4.2, 22) * .6; };
  const form = (L, fine) => (x, y, z) => {
    let d = L(x, y, z); if (d > 6) return d;
    if (fine) d += fbm(x / 3.5, y / 5, z / 3.5, 52, 2) * .22; if (y > 55 && z > 4) d = Math.max(d, -dark(x, y, z));
    let c = 0; if (fine) for (const k of o.cracks) c = Math.max(c, k(x, y, z)); d = Math.max(d + c * .8, -lost(x, y, z) * .85); return y < 26 ? Math.min(d, foot(x, y, z)) : d;
  };
  // basalt gone ashen, paler than the crags behind it or the figure drowns in them: the valleys hold the dark, the ridges
  // are worn, damp and lichen; nothing at all in the cowl
  const tint = (deep, x, y, z, nx, ny, nz) => {          // deep: how much of the cowl's dark falls on it
    const n = fbm(x / 7, y / 11, z / 7, 4, 3), g = fbm(x / 2.2, y / 7, z / 2.2, 14, 2), open = clamp((L(x + nx * 3, y + ny * 3, z + nz * 3) + .3) / 3), k = 1 + n * .3 + g * .18, bare = Math.abs(lost(x, y, z)) < 1.4 || y < 9;
    let c = mul3([1.34, 1.52, 1.6], k * lerp(.2, 1.14, open)); if (bare) c = mul3([1.2, 1.34, 1.36], k);
    c = mix3(c, mul3([1.95, 2.05, 1.95], k), smooth(.25, .6, noise(x / 2.4, y / 16, z / 2.4, 77) + n * .4) * .45 * open);          // pale streaks where rain ran
    c = mix3(c, [1.15, 1.45, .95], smooth(.5, .95, ny + n * .45) * .6); c = mix3(c, [.95, .84, .68], smooth(14, 0, y + n * 8) * .6);
    const e = y > 55 && z > 2 ? dark(x, y, z) : 9; return mul3(c, lerp(deep < 1 ? 1.2 : 1, .022 / deep, deep * (1 - smooth(.1, 1.3, e + smooth(-.5, .4, nz) * .5))));
  };
  const palms = S.union(...both(o.hand)), hands = carve(palms, ...o.handBox, .3), eye = carve(S.ellipsoid([1.25, .55, .5]), [-1.5, -.9, -.8], [1.5, .9, .8], .3, 24), draw = [.93, 1.055, .93];
  const dress = (s, bodies, hands, eye, more) => {
    const all = new Shape(); for (const m of bodies) s.add(m, 'rock', { tint: (...a) => tint(1, ...a) }); s.add(hands, 'rock', { tint: (...a) => tint(.3, ...a) });
    for (const q of [-1, 1]) s.add(eye, 'bone', { at: [o.eyes[0][0] + q * o.eyes[1], o.eyes[0][1], o.eyes[0][2]], rot: [.5, 0, -q * .32], tint: [1.8, .4, .07], glow: 1 });
    return lean(all.join(s, { at: [0, -.24, 0], scale: draw }).shade({ reach: 14, dark: .2, ...more }), 1, () => [0, 0, 1], .34);
  };
  // Far levels are carved anew from a rounder form, head and shoulders apart from the skirts, so that the cowl keeps its share.
  const far = (cell, soft, top, skirt, fingers, eyes) => {
    const M = lattice(null, lo, hi, .5); for (let q = 0; q < L.D.length; q++) M.D[q] = L.D[q] - .25; soften(M, soft); const g = form(M, false), cut = 57;
    return dress(new Shape(), [less(carve((x, y, z) => Math.max(g(x, y, z) + smooth(cut + 4, cut, y) * .4, cut - y), [lo[0], cut - cell * 2, lo[2]], hi, cell), top, 1), less(carve((x, y, z) => Math.max(g(x, y, z) + smooth(cut, cut + 4, y) * .4, y - cut - 4), lo, [hi[0], cut + 4 + cell * 3, hi[2]], cell, 0, { floor: true }), skirt, 1)], less(hands, fingers, 1), less(eye, eyes, 1), { rays: 32, dark: .34 });
  };
  return [dress(new Shape(), [less(carve(form(L, true), lo, hi, .5, 0, { floor: true }), 9800)], less(hands, 1500), eye), far(.9, 3, 1050, 1100, 280, 16), far(1.4, 8, 250, 190, 40, 8)];
}

/* ---------------------------------------------------------------- the veiled woman */
// Life size, but hung in units of 24 mm (she is 80 of them tall), so that cloth behaves as it does on the colossi. A mantle
// drawn over her head and held at her hands, a thin veil upon her face, a dress the wind lays against her knees.
function veiled() {
  const K = .0238, UP = .17, lo = [-19, 0, -19], hi = [19, 84, 19], both = f => [f(-1), f(1)];
  // her face, a hand's breadth of it to a unit; the thin veil lies on it in three or four raised folds
  const bare = S.carve(.6, S.blend(1, S.ellipsoid([3.8, 5, 4.6], [0, .8, -.6]), S.ellipsoid([2.5, 3.6, 3.1], [0, -2.2, 1.2]), S.ellipsoid([.95, .75, .8], [0, -4.75, 3.05]), ...both(q => S.ellipsoid([1.2, 1, 1], [q * 1.95, -1, 2.45])), ...both(q => S.ellipsoid([1.2, .4, .6], [q * 1.5, 1.35, 3.1]))), ...both(q => S.ellipsoid([1.1, .62, .7], [q * 1.5, .2, 4.2])));
  const face = S.blend(.3, bare, chain([[0, 1, 3.5, .34], [0, -.4, 4.15, .36], [0, -1.3, 4.55, .42]]), ...both(q => S.sphere(.32, [q * .42, -1.5, 4.1])), ...both(q => S.ellipsoid([.88, .52, .6], [q * 1.5, 0, 3.08])), S.ellipsoid([.85, .3, .6], [0, -2.72, 3.8]), S.ellipsoid([.66, .36, .6], [0, -3.32, 3.75]));
  const HEAD = [[.4, 71.4, 3], -.14, .36, .12], move = f => S.move(f, ...HEAD), head = move((x, y, z) => { const w = x * .42 + noise(x * .3, y * .13, 2, 5) * .8 + .2, f = w - Math.floor(w); return face(x, y, z) - .14 * Math.exp(-(((f - .5) * 7) ** 2)) * smooth(-6, 0, y + 3 + Math.abs(x)); });
  const legs = [chain([[-3.2, 40, .6, 4.9], [-3.9, 23, 5.4, 3.8], [-3.7, 4, 2.6, 2.8]]), chain([[3.2, 40, 0, 5], [3.6, 22, .2, 3.9], [3.7, 0, -.6, 3.1]])], chest = [S.ellipsoid([6, 9, 4.6], [0, 53, -.6]), S.limb([-6.4, 60, -.9], [6.4, 59.2, -.9], 2.5), S.ellipsoid([6.6, 6, 5.2], [0, 40, -.4]), ...both(q => S.sphere(2.5, [q * 3, 54.4, 2.9]))];
  const arms = both(q => chain([[q * 7.4, 59, -.9, 2.2], [q * 8.9, 47, .6, 1.9], [q * 7.9, 45.6, 2.4, 1.8], [q * 2.4, 48, 8.6, 1.4]])), neck = S.limb([0, 60, -.6], [.3, 68, 1.2], 2.4), cage = [[-22, -2, -22], [22, 86, 22], .8];
  const torso = lattice(S.blend(1.4, ...chest, ...legs), ...cage), body = lattice(S.blend(1.2, ...chest, ...legs, neck, ...arms, move(S.ellipsoid([4, 5.4, 4.9], [0, .5, -.6]))), ...cage);
  const gust = (x, y, z) => { const k = (.7 + .5 * noise(x / 16, y / 20, z / 16, 7)) * smooth(0, 24, y); return [5 * k, 0, -20 * k]; };
  const mf = rows([[0, 1.03, 1], [10, 1.06, 1.02], [17, 1.12, 1.1], [23, 1.4, 1.03], [35, 1.9, 1], [84, 2.2, 1]]), df = rows([[0, 1.1], [14, 1.45], [60, 2]]);
  const rim = ring(4.5, [63.4, 6.6], [77.4, 7.8], 0, -.6, .4), mantle = drape({ surf: rings([[0, rim], [4, ring(5.2, [63.2, 6.3], [80, 2.6], 0, -1, .5)], [10, ring(5.5, [62.9, 6], [75.6, -4.6], 0, -.4, .4)], [17, ring(5.3, [62.5, 5.7], [66, -5.2], 0, 0, .2)], [23, ring(9.6, [60, 6.4], [61, -6.6], 1.6)], [35, ring(11, [49.6, 10.4], [49, -8], -1.5)], [58, ring(9.8, [25, 10.6], [25, -8.6])], [84, ring(9.8, [-.4, 10.8], [-.4, -10])]], rows([[0, .05], [17, .05], [23, .2], [35, .34], [50, .46], [84, .5]])),
    full: (u, v) => mf(v * 84), pin: (u, v) => { const s = v * 84; return !v || (u === 0 || u === 1) && (s < 17 || Math.abs(s - 35) < 1); }, pleat: waves(17, mf, 84, 1.35, 9), body, nu: 190, nv: 104, steps: 1700, gap: .35, bend: .07, bend2: .02 });
  const dress = drape({ surf: rings([[0, ring(6.6, [56, 6], [57, -5.4])], [14, ring(6.4, [42, 6.4], [42, -5.8])], [29, ring(8, [27, 9], [27, -7.4])], [57, ring(9.4, [-.6, 10.4], [-.6, -8.6])]]), closed: true, full: (u, v) => [df(v * 57)[0], 1.01], pin: (u, v) => !v, pleat: waves(15, df, 57, 1.2, 14), body: torso, nu: 140, nv: 76, steps: 1200, gap: .3, wind: gust, bend: .08, bend2: .03 });
  const L = soften(solid([mantle, dress], S.blend(1.4, ...chest, ...legs, neck, ...arms, move(S.ellipsoid([3.6, 4.9, 4], [0, .6, -1.6])), S.limb([0, 30, -.4], [0, 0, -1.6], 5.4, 9.8)), lo, hi, .5, { thick: .62, ball: y => 1.5 + smooth(50, 60, y) + 2.6 * smooth(18, 9, y) }));
  const palms = S.blend(.25, ...both(q => S.move(S.ellipsoid([1, 1.9, 1.7]), [q * 1.35, 48.6, 10], 0, .3, q * .15)), ...both(q => S.limb([q * 2.6, 46, 7.6], [q * 1.5, 48, 9.6], 1.3, 1.1)), ...both(q => chain([[q * .9, 50.2, 9.6, .5], [q * .2, 51.2, 10.6, .45], [-q * .5, 51, 11.4, .36]])));
  const fingers = both(q => S.union(...[0, 1, 2, 3].map(j => chain([[q * 1.9, 50 - j * .95 - (q > 0 ? .47 : 0), 10.9, .46], [q * .5, 50.3 - j * .95 - (q > 0 ? .47 : 0), 12, .44], [-q * 1, 50 - j * .95 - (q > 0 ? .47 : 0), 11.7, .38], [-q * 1.8, 49.5 - j * .95 - (q > 0 ? .47 : 0), 10.9, .32]]))));
  const under = S.ellipsoid([10, 14, 10], [0, -1, -2.5]), block = (x, z) => ((Math.abs(x) / 17.2) ** 4 + (Math.abs(z) / 17.2) ** 4) ** .25 * 17.2 - 17.2;   // (the train of the mantle ends where the block did)
  const whole = (x, y, z) => Math.max(y > 16 ? L(x, y, z) : S.blend(1, L, under)(x, y, z), block(x, z));          // stone under her hem, where the cloth stands off the plinth
  const figure = carve((x, y, z) => whole(x, y, z) + fbm(x / 5, y / 7, z / 5, 3, 2) * .16, lo, hi, .5, 0, { floor: true }), hands = carve(S.union(palms, ...fingers), [-4.5, 43, 5], [4.5, 53, 14], .2), mask = carve((x, y, z) => Math.max(head(x, y, z), 2.2 - z), [-4.5, 62, 1], [5.5, 79, 10.5], .2);
  const worn = (f, r) => (x, y, z) => { const d = f(x, y, z); return Math.abs(d) > .1 ? d : d + fbm(x * 9, y * 9, z * 9, 5, 3) * .008 + smooth(.25, .6, noise(x * 5 + r, y * 5, z * 5, 6)) * .035; };
  const step = worn(S.union(S.box([.45, .065, .45], [0, .06, 0], .02), S.box([.4, .06, .4], [.01, .13, 0], .025)), 3);
  const plinth = carve((x, y, z) => Math.max(step(x, y, z), (x - .3 + z) * .7 - .32 + noise(x * 8, y * 8, z * 8, 2) * .03), [-.5, 0, -.5], [.5, .24, .5], .025, 0, { floor: true });
  // limestone: rain has blackened what it runs over and bleached what it strikes; it has run from her eyes for longest
  const tears = move((x, y, z) => z < 1.5 || y > -.1 || y < -5.6 ? 9 : Math.abs(Math.abs(x) - 1.5 - noise(x > 0 ? 3 : 7, y * .7, 1, 5) * .3) - .12);
  const tint = (x, y, z, nx, ny, nz) => {
    const X = x / K, Y = (y - UP) / K, Z = z / K, open = y > UP + .01 ? clamp((L(X + nx * 2, Y + ny * 2, Z + nz * 2) + .2) / 2) : .8, n = fbm(x * 3.2, y * 2, z * 3.2, 4, 3), g = fbm(x * 11, y * 5, z * 11, 14, 2), run = noise(x * 13, y * 1.1, z * 13, 8);
    let c = mul3([1, .99, .95], lerp(.42, 1.12, open) * (1 + n * .2 + g * .12));
    c = mix3(c, [.27, .28, .265], smooth(-.2, .3, run + n * .5 - ny * .2) * .78 * smooth(2.02, 1.6, y));
    c = mix3(c, [.5, .62, .27], clamp(smooth(.25, .9, ny + n * .7) * .5 + smooth(.6, .1, open) * smooth(-.1, .5, n + .15) * .6 + smooth(.5, .1, y + n * .3) * .45) * .85);
    c = mix3(c, [1.25, 1.1, .6], smooth(.45, .7, noise(x * 9, y * 9, z * 9, 21)) * .45); return Y > 62 ? mul3(c, lerp(.22, 1, smooth(.1, .75, tears(X, Y, Z)))) : c;
  };
  // Phones see the second level from two steps away. It is carved anew from a rounder form with its narrow hollows closed,
  // for thinning alone tears cloth this thin.
  const M = lattice(null, lo, hi, .5); for (let q = 0; q < L.D.length; q++) M.D[q] = L.D[q] - 1.3; soften(M, 5); const plain = carve((x, y, z) => Math.max(Math.min(M(x, y, z) + 1.05, y > 16 ? 9 : under(x, y, z)), block(x, z)), lo, hi, .9, 0, { floor: true });
  const level = (a, more) => {
    const s = new Shape(), lod = more ? 1 : 0, at = { at: [0, UP, 0], scale: K, tint }; [more ? plain : figure, mask, hands].forEach((m, i) => { if (a[i]) s.add(less(m, a[i], lod, .05), 'stone', more && i === 1 ? { ...at, at: [0, UP, .02] } : at); });   // (from afar her face comes forward out of a hood that has closed)
    if (more) { s.add(split(box(.9, .13, .9), .5), 'stone', { rot: [0, .06, 0], tint }); if (a[3]) s.add(box(.8, .07, .8), 'stone', { at: [0, .12, 0], rot: [0, .06, 0], tint }); } else s.add(less(plinth, a[3], lod, .05), 'stone', { rot: [0, .06, 0], tint });
    return s.shade({ reach: .5, bias: .008, dark: .3, ...more });
  };
  return [level([1540, 480, 340, 130]), level([620, 130, 110, 1], { rays: 32, dark: .36 }), level([100, 0, 0, 0], { rays: 32, dark: .5 })];
}

/* ---------------------------------------------------------------- the bones of older giants */
// One rib, its foot at the origin and its blade bending over toward +x.
const RIB = curve([[.1, -.4, 0, .46], [-.18, 1.2, 0, .4], [-.32, 3, 0, .37], [-.05, 5, 0, .345], [.75, 6.9, 0, .31], [2.15, 8.35, 0, .26], [3.7, 8.78, 0, .19], [4.35, 8.7, 0, .13]], 5);
// Long cracks that follow the grain (y, or z for a bone that lies), and pores where the bone has worn through to its marrow.
const grain = (x, y, z, s, seed) => smooth(.07, 0, Math.abs(noise(x * 1.7 / s, y * .4 / s, z * 1.7 / s, seed))) * smooth(-.1, .35, noise(x / s * .6, y / s * .3, z / s * .6, seed + 1));
const pores = (x, y, z, s, seed) => Math.max(0, noise(x / s, y / s, z / s, seed) - .15) * s * .9;
// The ground heaved up round something that came out of it, or fell into it. r: the thing's radius, h: how high the clods stand.
// (It goes on below the ground, so that a part set askew or on a slope shows no gap under its edge.)
function heaved(r, h, seed, seg, { x = 0, z = 0, sx = 1, clods = 5 } = {}) {
  const R = rng(seed), prof = [[Math.max(r * .5, r - h * 1.4), .75], [r, 1.05], [r + h * 1.3, .55], [r + h * 3, 0], [r + h * 3, 0]], jag = prof.map(() => Array.from({ length: seg }, () => [R.range(-.5, .5) * h, R.range(.55, 1.35), R.range(-.3, .3)]));
  const m = sheet((u, v) => { const j = Math.round(v * 4), i = Math.round(u * seg) % seg, [dr, dh, da] = jag[Math.min(j, 3)][i], a = -(i + da) / seg * PI * 2, q = prof[j][0] + dr; return [x + Math.sin(a) * q * sx, j === 4 ? -.3 * r : j === 3 ? -.04 : h * prof[j][1] * dh, z + Math.cos(a) * q]; }, seg, 4, { double: false });
  const all = { p: [...m.p], n: [], uv: [...m.uv], i: [...m.i] }; all.n = m.n.slice();
  for (let i = 0; i < clods; i++) { const a = R() * 6.28, q = r + h * R.range(1, 4), k = h * R.range(.35, .7), c = put(box(k * 1.3, k, k, k * .28), { at: [x + Math.sin(a) * q * sx, -k * .3, z + Math.cos(a) * q], rot: [R.range(-.5, .5), R() * 6, R.range(-.5, .5)] }), o = all.p.length / 3; all.p.push(...c.p); all.n.push(...c.n); all.uv.push(...c.uv); all.i.push(...c.i.map(v => v + o)); }
  return boxUV(normals(all, 32));
}
const soil = (x, y, z) => mul3([.92, .86, .78], 1 + fbm(x * 1.3, y * 1.3, z * 1.3, 6, 3) * .4);

const parts = {
  mourner: () => veiled(),
  colossus_mourner: () => colossus(PRAY),
  colossus_mourner_b: () => colossus(WEEP),
  rib() {
    const blade = chain(RIB, { flat: 1.35 }), groove = chain(RIB.map(p => [p[0] + .34, p[1] - .16, p[2] + .06, p[3] * .34]));
    const f = (x, y, z) => { let d = S.carve(.12, blade, groove)(x, y, z); if (d > .4) return d; d += fbm(x / .7, y / 1.6, z / .7, 4, 3) * .055 + grain(x, y, z, .9, 9) * .06; return y > 7.6 && x > 3.4 ? d + pores(x, y, z, .2, 12) * smooth(3.4, 4.2, x) : d; };
    const m = carve(f, [-1, 0, -.75], [4.7, 9.2, .75], .07, 0, { floor: true }), tint = boneTint({ s: .9, foot: 1.8 });
    return [1000, 260, 60].map((n, lod) => new Shape().add(less(m, n, lod), 'bone', { tint }).add(heaved(.5, .16, 3, [11, 7, 4][lod], { clods: lod ? 0 : 3 }), 'earth', { tint: soil }).shade({ reach: 1.5 }));
  },
  rib_broken() {
    const pts = RIB.filter(p => p[1] < 5.2), blade = chain(pts, { flat: 1.35 }), marrow = chain(pts.slice(-7).map(p => [p[0], p[1] + .15, p[2], .17]), { flat: 1.45 });
    const f = (x, y, z) => { let d = blade(x, y, z); if (d > .4) return d; d += fbm(x / .7, y / 1.6, z / .7, 14, 3) * .06 + grain(x, y, z, .8, 19) * .07; const top = y - 4.05 - x * .7 - ridged(x * 1.5, 1, z * 2, 5, 2) * .55; return Math.max(d, top * .7, -marrow(x, y, z) - pores(x, y, z, .16, 3) * .3); };
    const s = new Shape(), bt = boneTint({ s: .8, foot: 1.7, seed: 8 }); s.add(carve(f, [-1, 0, -.75], [1.4, 5.2, .75], .06, 700, { floor: true }), 'bone', { tint: (x, y, z, nx, ny, nz) => { const c = bt(x, y, z, nx, ny, nz); return marrow(x, y, z) < .07 ? mul3([.75, .55, .4], .6) : c; } });
    const shard = curve([[.95, .1, .5, .06], [1.3, .16, .62, .19], [1.9, .22, .78, .2], [2.45, .1, .74, .04]], 3);
    s.add(carve((x, y, z) => chain(shard, { flat: 1.3 })(x, y, z) + fbm(x * 2, y * 2, z * 2, 5, 2) * .04, [.6, 0, .1], [2.7, .7, 1.3], .05, 130, { floor: true }), 'bone', { tint: boneTint({ s: .8, foot: .4, seed: 9 }) }).add(heaved(.5, .14, 5, 11, { clods: 2 }), 'earth', { tint: soil }); return s.shade({ reach: 1.5 });
  },
  vertebra() {
    const drum = (x, y, z) => { const r = .74 + .2 * smooth(.15, .6, Math.abs(z)) - .05 * smooth(.2, 0, Math.abs(z)), q = hyp(x, y * 1.08) - r + .1, w = Math.abs(z) - .54; return hyp(Math.max(q, 0), Math.max(w, 0)) + Math.min(Math.max(q, w), 0) - .1; };
    const body = S.carve(.14, S.move(drum, [0, .86, 0]), S.ellipsoid([.6, .55, .16], [0, .86, .68]), S.ellipsoid([.6, .55, .16], [0, .86, -.68]), S.ellipsoid([.16, .2, .3], [.9, .8, 0]), S.ellipsoid([.16, .2, .3], [-.9, .8, 0]));
    const arch = S.cut(S.ellipsoid([.74, .62, .46], [0, 1.62, -.1]), S.ellipsoid([.36, .33, 1.5], [0, 1.66, -.1])), spine = chain(curve([[0, 1.95, -.15, .27], [.02, 2.3, -.5, .17], [.06, 2.42, -1.05, .15], [.08, 2.36, -1.35, .2]], 3), { flat: 1.35, side: [0, 1, 0] });
    const wing = q => chain(curve([[q * .5, 1.45, -.1, .28], [q * 1, 1.52, -.3, .17], [q * (q > 0 ? 1.42 : 1.2), 1.34, -.44, q > 0 ? .22 : .15]], 3), { flat: 1.25, side: [0, 1, 0] }), horn = q => chain([[q * .42, 1.75, .1, .2], [q * .5, 2, .42, .16]]);
    const f0 = S.blend(.16, body, arch, spine, wing(1), wing(-1), horn(1), horn(-1)), f1 = S.move(f0, [0, -.12, .15], .3, -.12, .2), f = (x, y, z) => { const d = f1(x, y, z); return d > .4 ? d : d + fbm(x / .45, y / .45, z / .45, 6, 3) * .05 + grain(x, z, y, .7, 5) * .045 + pores(x, y, z, .13, 8) * .35 * smooth(.5, .7, Math.abs(z - .15)); };
    const s = new Shape(); s.add(carve(f, [-2, 0, -1.8], [2, 2.7, 1.5], .058, 1250, { floor: true }), 'bone', { tint: boneTint({ s: .7, foot: .6, seed: 5 }) }).add(heaved(.85, .13, 9, 12, { z: .1, clods: 3 }), 'earth', { tint: soil }); return s.shade({ reach: 1 });
  },
  long_bone() {
    const shaft = chain(curve([[0, .62, -3.3, .5], [.06, .6, -2.2, .36], [0, .62, 0, .32], [-.06, .58, 2.1, .37], [0, .56, 3.3, .55]], 4));
    const f0 = S.carve(.14, S.blend(.35, shaft, S.sphere(.52, [.46, .84, -4]), S.ellipsoid([.42, .5, .5], [-.38, .66, -3.7]), S.ellipsoid([.42, .56, .62], [.4, .56, 3.75]), S.ellipsoid([.42, .56, .62], [-.4, .56, 3.75])), S.ellipsoid([.13, .6, .8], [0, .85, 4.2]), S.ellipsoid([.35, .3, .6], [-.1, 1.35, -.6]));
    const f = (x, y, z) => { const d = f0(x, y, z); return d > .4 ? d : d + fbm(x / .6, y / .6, z / 1.4, 6, 3) * .06 + grain(x, z, y, .9, 31) * .07 + pores(x, y, z, .16, 8) * .4 * smooth(3, 3.8, Math.abs(z)); };
    const s = new Shape(); s.add(carve(f, [-1.1, 0, -4.8], [1.2, 1.7, 4.8], .07, 1050, { floor: true }), 'bone', { tint: boneTint({ s: .8, foot: .5, seed: 12 }) }); return s.shade({ reach: 1 });
  },
  // Not quite a man's: three sockets, arches one could put an arm through, its jaw broken in two and lying open. One walks in between the halves.
  // It gapes: the upper jaw hangs clear of a survivor's head, and between the halves of the lower one is the way in.
  giant_skull() {
    const both = f => [f(-1), f(1)], UP = .6;
    const dome = S.blend(1, S.ellipsoid([3.6, 3.3, 4.5], [0, 4.7, -1.8]), S.ellipsoid([3, 2.4, 2.2], [0, 5.2, .7]), S.ellipsoid([2, 1.5, 2.5], [0, 3.15, 2.9]), S.ellipsoid([3.4, 3, 2.6], [0, 2, -3]));
    const bones = S.blend(.45, dome, ...both(q => S.ellipsoid([.9, .8, .85], [q * 2.6, 3.65, 2.7])), ...both(q => chain(curve([[q * 2.7, 3.6, 2.7, .42], [q * 4.05, 3.35, 1.3, .3], [q * 3.75, 3.5, -.7, .42]], 5), { flat: 1.35, side: [0, 1, 0] })), ...both(q => chain(curve([[q * 3.15, 4.7, 1.9, .34], [q * 2.6, 5.7, 2.6, .42], [q * 1.3, 5.75, 3.15, .46], [q * .35, 5.1, 3.4, .42]], 4))), S.ellipsoid([.85, 1.15, .7], [.2, 6.65, 2.1]), chain([[0, 5, 3.4, .34], [0, 4.1, 4.2, .26]]), ...both(q => chain([[q * 1.55, 3.4, 4.4, .3], [q * 1.62, 2.5, 4.65, .36]])));
    const orbit = q => S.blend(.5, S.move(S.ellipsoid([1.12, .98, 1.5]), [q * 1.6, 4.55, 3.2], q * .18, .05, q * -.22), S.ellipsoid([.6, .55, 1.6], [q * 1.2, 4.6, 1.9]));
    const nose = S.blend(.2, ...both(q => S.move(S.ellipsoid([.36, .78, 1.1]), [q * .36, 3.35, 4.9], 0, .1, q * .22))), temple = q => S.ellipsoid([1.15, 1.75, 1.75], [q * 4, 4.6, .75]);
    const mouth = S.blend(.6, S.ellipsoid([1.75, 1.35, 2.6], [0, 1.55, 3.3]), S.ellipsoid([2, 2.5, 2.4], [0, 0, 2.2])), hole = S.rough(S.ellipsoid([1.5, 1.7, 1.6], [2.1, 7.1, -2.5]), .35, .9, 8), inside = S.ellipsoid([2.4, 2.2, 2.9], [.3, 5, -2.2]), open = S.rough(S.ellipsoid([2.4, 2.6, 2.4], [2, 7, -2.5]), .3, 1, 9);
    const upper = S.move(S.carve(.28, bones, orbit(1), orbit(-1), S.move(S.ellipsoid([.4, .74, 1.3]), [.22, 6.65, 2.4], 0, 0, .12), nose, temple(1), temple(-1), mouth), [0, -.05, 0], 0, -.05, .07);
    const jaw = q => { const k = q > 0 ? 1 : 0; return S.move(S.carve(.2, chain(curve([[q * 3.55, 3.15 + UP, -.75, .4], [q * 3.75, 2.2, -.35, .42], [q * 3.85, .8, .25, .5], [q * 3.35, .62, 2.4, .5], [q * 2.6 + k * .3, .62, 4.3, .5], [q * 1.6 + k * .5, .66, 5.5, .42]], 5), { flat: 1.5, side: [0, 1, 0] }), S.ellipsoid([.5, .4, .6], [q * 3.6, 3.4 + UP, -.2])), [0, 0, 0], q * .02); };
    const f = (x, y, z) => { const Y = y - UP; let d = upper(x, Y, z); if (Y > 4 && x > -1) d = S.cut(() => d, S.both(hole, () => -1), S.both(inside, open))(x, Y, z); d = Math.min(d, jaw(1)(x, y, z), jaw(-1)(x, y, z)); if (d > .8) return d; return d + fbm(x / 1.5, y / 1.5, z / 1.5, 3, 4) * .13 + grain(x, y, z, 2.6, 41) * .16 + pores(x, y, z, .5, 6) * .16; };
    const bt = boneTint({ s: 2.6, foot: 1.7, seed: 21, moss: .8 }), pits = [orbit(1), orbit(-1), nose], deep = (x, y, z) => Math.min(...pits.map(p => p(x, y - UP, z)), inside(x, y - UP, z) + .4);
    const tint = (x, y, z, nx, ny, nz) => { let c = bt(x, y, z, nx, ny, nz); const run = noise(x * 1.9, y * .16, z * 1.9, 60); c = mix3(c, [.42, .36, .28], smooth(.1, .55, run) * .55 * smooth(7.5, 5, y)); return mul3(c, lerp(.3, 1, smooth(-.75, .15, deep(x, y, z)))); };
    const m = carve(f, [-5, 0, -7.4], [5, 9.2, 6.6], .125, 0, { floor: true });
    return [5200, 1350, 320].map((n, lod) => {
    const s = new Shape(), R = rng(5); s.add(less(m, n, lod, .008), 'bone', { tint });
    const tooth = (x, y, z, h, r, lx, lz, up) => { const a = [0, 0, 0], b = [lx, -h * .55, lz * .5], c = [lx * 2.2, -h, lz * 1.6], t = tube([[0, .35, 0, r * .8], [0, 0, 0, r], [...b, r * .82], [...c, r * .18]].filter((_, i) => !lod || i !== 2), [6, 4, 3][lod], { cap: false }); if (lod < 2 || h > 1) s.add(t, 'bone', { at: [x, y, z], rot: up ? [PI, 0, 0] : [0, 0, 0], tint: (px, py, pz, nx, ny, nz) => mul3(mix3([1.15, 1, .72], [.62, .46, .3], smooth(.2, .5, noise(px * 2, py * 2, pz * 2, 9) + .3)), 1.05) }); };
    for (let i = 0; i < 13; i++) { if (i === 5 || i === 8 || i === 11) continue; const a = (i - 6) / 6 * 1.2, dog = i === 3 || i === 9; tooth(Math.sin(a) * 1.72 + .1, 2.5 + UP, 2.75 + Math.cos(a) * 2.05, dog ? 1.12 : R.range(.5, .8), dog ? .3 : .22, R.range(-.06, .06), R.range(0, .1)); }
    for (const q of [-1, 1]) for (let i = 0; i < 7; i++) { if (i === (q > 0 ? 2 : 4)) continue; const t = i / 6; tooth(q * lerp(3.4, 1.75, t * t * .8 + t * .2) + (q > 0 ? .3 * t : 0), 1.2 + t * .05, 2 + t * 3.3, i === 5 ? 1.15 : R.range(.45, .7), i === 5 ? .27 : .2, R.range(-.06, .06), R.range(-.1, .1), true); }
    s.add(heaved(3.45, .55, 13, [26, 14, 7][lod], { z: -2.4, sx: .94, clods: lod ? 0 : 6 }), 'earth', { tint: soil }); return s.shade({ reach: 3.5, dark: .2 });
    });
  },
  giant_hand() {
    const all = [], fingers = [[-1.75, .35, -.46, .86], [-.95, .1, -.18, 1.1], [-.1, 0, .03, 1.2], [.75, .12, .24, 1.05], [1.45, .4, .5, .8]];
    // each bone: a waisted shaft between two knuckles
    const bone = (a, b, r) => { const m = [0, 1, 2].map(k => (a[k] + b[k]) / 2), d = [0, 1, 2].map(k => b[k] - a[k]), l = hyp(...d); all.push(S.blend(.14, chain([[...a, r * .72], [...m, r * .56], [...b, r * .66]]), S.ellipsoid([r * 1.05, r, r], a), S.ellipsoid([r, r * .92, r * .95], b.map((v, k) => v - d[k] / l * r * .5)))); };
    all.push(chain([[-.42, -.4, -.6, .34], [-.36, .45, -.45, .27], [-.3, 1, -.3, .4]]), chain([[.5, -.4, -.5, .3], [.46, .4, -.42, .22], [.36, .92, -.3, .34]]), ...[[-.5, 1.2, -.2], [-.1, 1.25, -.12], [.32, 1.2, -.18], [-.3, 1.55, -.12], [.12, 1.58, -.08], [.5, 1.5, -.12]].map((c, i) => S.ellipsoid([.3, .24, .28].map(v => v * (1 + (i % 3) * .1)), c)));
    fingers.forEach(([x, z, lean, k], i) => {
      let q = [x * .92, i ? 2.65 + k * .22 : 2.2, .05 + z * .2]; bone([x * .5, 1.65, -.12], q, .25);
      let up = 1.18, r = .235; for (const l of [1.25, .88]) { const n = [q[0] + Math.sin(lean) * l * k, q[1] + Math.sin(up) * l * k, q[2] + Math.cos(up) * l * k]; bone(q, n, r); q = n; up -= .66; r -= .035; }
      const n = [q[0] + Math.sin(lean) * .72 * k, q[1] + Math.sin(up) * .72 * k, q[2] + Math.cos(up) * .72 * k]; if (i !== 3) all.push(chain([[...q, .17], [...n.map((v, j) => lerp(q[j], v, .6)), .12], [...n, .035]]));
    });
    const f0 = S.union(...all), f = (x, y, z) => { const d = f0(x, y, z); return d > .3 ? d : d + fbm(x / .4, y / .5, z / .4, 2, 2) * .045 + grain(x, y, z, .6, 7) * .035; };
    const m = carve(f, [-3, 0, -1.4], [3, 6, 3.4], .062, 0, { floor: true }), tint = boneTint({ s: .9, foot: 1.5, seed: 15 });
    return [2450, 720, 190].map((n, lod) => new Shape().add(less(m, n, lod, .01), 'bone', { tint }).add(heaved(.85, .36, 17, [15, 9, 5][lod], { z: -.45, clods: lod ? 0 : 8 }), 'earth', { tint: soil }).shade({ reach: 1.5 }));
  },
  // Men, by the cartload. The skulls lie where one would look for them: along the edge and on top.
  bone_pile() {
    const high = (x, z) => .46 * smooth(1.26, .15, hyp(x, z * 1.08)) + noise(x * 2.2, 0, z * 2.2, 5) * .05, bt = boneTint({ s: .45, foot: .22, seed: 33, moss: .35 }), aged = i => { const k = h01(i, 3), own = mul3(mix3([1, .97, .9], [.62, .5, .36], k), lerp(.72, 1, h01(i, 4))); return (...a) => { const c = bt(...a); return [c[0] * own[0], c[1] * own[1], c[2] * own[2]]; }; };
    const heap = carve((x, y, z) => (y - high(x, z) - facets(x, y, z, .2, 6) * .05 + .02) * .8, [-1.4, 0, -1.4], [1.4, .9, 1.4], .05, 0, { floor: true }), skull = humanSkull();
    const bone = seg => tube([[0, 0, -.245, .004], [0, 0, -.212, .04], [0, 0, -.13, .018], [0, 0, .13, .018], [0, 0, .212, .04], [0, 0, .245, .004]], seg, { cap: false }), arc = seg => tube(Array.from({ length: 6 }, (_, i) => { const a = i / 5 * 2.4; return [Math.cos(a) * .13, Math.sin(a) * .16, i * .012, i % 5 ? .013 : .002]; }), seg, { cap: false });
    return [[23, 84, 34, 3, 6, 140], [20, 24, 10, 3, 0, 50], [0, 0, 0, 0, 0, 90]].map(([skulls, tris, bones, seg, ribs, core], lod) => {
      const s = new Shape(), R = rng(11), head = skulls && holes(less(skull, tris, 1)); s.add(less(heap, core, 1), lod > 1 ? 'bone' : 'earth', { tint: lod > 1 ? (x, y, z, ...n) => mul3(bt(x, y, z, ...n), .62 + .3 * noise(x * 7, y * 7, z * 7, 4)) : (x, y, z) => mul3(soil(x, y, z), .85) });   // earth between the bones; from afar it is all bones
      for (let i = 0; i < 27; i++) {                        // the heaviest rolled to the edge, the last thrown in lie on top
        const r = i < 5 ? .08 + R() * .26 : i < 14 ? .46 + R() * .2 : .84 + R() * .24, a = i * 2.4 + R() * .5, x = Math.cos(a) * r, z = Math.sin(a) * r, t = [R.range(-.6, .2), Math.atan2(x, z) + R.range(-.9, .9), R.range(-.8, .8)]; if (i < skulls) s.add(head, 'bone', { at: [x, high(x, z) + .07, z], rot: t, scale: R.range(1.1, 1.32), tint: aged(i) });
      }
      const lie = [];
      for (let i = 0; i < 34; i++) {                       // no two of them may lie across each other: a cross is the last thing to find here
        let x, z, t; for (let k = 0; k < 30; k++) { const r = Math.sqrt(R()) * 1.12, a = R() * 6.283; x = Math.cos(a) * r; z = Math.sin(a) * r; t = [R.range(-.55, .55), R() * 6.283, 0]; if (!lie.some(q => hyp(q[0] - x, q[1] - z) < .36 && Math.abs(Math.sin(q[2] - t[1])) > .4)) break; }
        lie.push([x, z, t[1]]); const y = R() * .12 * smooth(1.05, .5, hyp(x, z)) - .02; if (i < bones) s.add(bone(seg), 'bone', { at: [x, high(x, z) + .03 + y, z], rot: t, scale: R.range(.85, 1.15), tint: aged(i + 40) });
      }
      for (let i = 0; i < ribs; i++) { const r = Math.sqrt(R()) * 1.05, a = R() * 6.283, x = Math.cos(a) * r, z = Math.sin(a) * r; s.add(arc(3), 'bone', { at: [x, high(x, z) + .02, z], rot: [R.range(-.9, .9), R() * 6.283, R.range(-.4, .4)], tint: aged(i + 90) }); }
      return s.shade({ reach: .35, bias: .004, rays: 40, dark: .2 });
    });
  },
  // A ram's skull on a stake, and what is left of the cloth somebody tied there.
  skull_pole() {
    const f = S.carve(.018, S.blend(.045, S.ellipsoid([.088, .082, .11], [0, .01, -.05]), chain([[0, 0, .02, .07], [0, -.045, .16, .052], [0, -.075, .3, .034], [0, -.09, .37, .026]], { flat: 1.15, side: [1, 0, 0] }), S.ellipsoid([.035, .03, .05], [.085, .03, .035]), S.ellipsoid([.035, .03, .05], [-.085, .03, .035])), S.ellipsoid([.035, .034, .045], [.088, -.002, .045]), S.ellipsoid([.035, .034, .045], [-.088, -.002, .045]), S.ellipsoid([.013, .02, .07], [.017, -.052, .36]), S.ellipsoid([.013, .02, .07], [-.017, -.052, .36]));
    const s = new Shape(), R = rng(3), at = { at: [.01, 1.98, .05], rot: [.38, .16, .12] }, bt = boneTint({ s: .22, foot: 0, seed: 4, moss: .3 });
    s.add(tube([[.05, -.12, 0, .06], [.02, .5, .03, .054], [-.02, 1.1, .01, .05], [.02, 1.6, 0, .044], [.01, 2, .02, .028]], 6, { twist: .4 }), 'bark', { tint: (x, y, z) => mul3([1.15, 1.05, .95], lerp(.6, 1.1, smooth(0, .7, y)) * (1 + noise(x * 9, y * 3, z * 9, 2) * .3)) });
    s.add(carve(f, [-.18, -.18, -.22], [.18, .16, .45], .0135, 420), 'bone', { ...at, tint: (x, y, z, nx, ny, nz) => mul3(bt(x, y, z, nx, ny, nz), .95) });
    for (const q of [-1, 1]) s.add(tube(curve([[q * .05, .06, -.07, .036], [q * .14, .12, -.15, .035], [q * .24, .06, -.2, .029], [q * .27, -.07, -.13, .023], [q * .25, -.12, .02, .015], [q * .31, -.08, .12, .005]], 3), 6), 'bone', { ...at, tint: (x, y, z) => mul3([.62, .54, .44], 1 + noise(x * 40, y * 40, z * 40, 4) * .35) });
    s.add(tube([[-.05, 1.74, .02, .02], [.0, 1.75, .06, .024], [.06, 1.73, .01, .022], [.01, 1.72, -.055, .024], [-.05, 1.74, .01, .02]], 5, { cap: false }), 'cloth', { tint: [.5, .38, .3] });
    for (let i = 0; i < 5; i++) {                            // torn strips, hung from the knot
      const a = i * 1.35 + R() * .5, l = R.range(.35, .85), w = R.range(.05, .09), cx = Math.cos(a), cz = Math.sin(a), k = i * 7.1;
      s.add(sheet((u, v) => { const t = v * l, h = (u - .5) * w * (1 - v * .55 + noise(v * 5, i, 1, 6) * .5), o = .055 + Math.sin(v * 2.4 + k) * .03 + v * .05; return [cx * o - cz * (h + Math.sin(v * 5 + k) * .02), 1.74 - t + (u - .5) * noise(i, 3, 1, 7) * .1 * v, cz * o + cx * (h + Math.sin(v * 5 + k) * .02)]; }, 1, 4, { width: w, height: l }), 'cloth', { tint: (x, y, z) => mul3(mix3([.62, .44, .36], [.34, .22, .18], smooth(1.6, 1, y)), 1 + noise(x * 20, y * 8, z * 20, 3) * .3), sway: (x, y) => clamp((1.74 - y) / l) * .85 });
    }
    s.add(heaved(.12, .05, 21, 7, { clods: 0 }), 'earth', { tint: soil }); return s.shade({ reach: .4, bias: .004 });
  },
  // Bronze, fallen from some tower: cracked from the lip, its mouth half in the ground, a procession walking round it for ever.
  great_bell() {
    const R = rows([[-1.4, 3.3], [0, 3.24], [.3, 3.12], [.75, 2.78], [1.4, 2.4], [2.4, 2.08], [3.6, 1.88], [4.5, 1.78], [4.95, 1.62], [5.3, 1.2], [5.45, .5], [5.5, 0]]), COUNT = 19;
    // a walker in hood and robe, seen from the side: metres to its outline; u along the band, v up from its feet
    const walker = (u, v, i) => { const r = q => h01(i, q), tall = 1.22 + r(1) * .16, t = v / tall, lean = .09 * t * t + (r(2) - .3) * .08 * t, x = u - lean, w = lerp(.24, .08, smooth(0, .8, t)) + .045 * smooth(.45, .6, t) * smooth(.8, .66, t); const robe = Math.max(Math.abs(x) - w, -v, v - tall * .84), hood = hyp((x - .04) / 1.05, v - tall * .89) - .135, tip = hyp(x + .05 - (v - tall * .93) * .4, (v - tall * .93) * .8) - .075; return Math.min(robe, hood, tip); };
    let near = true;                                       // the suns are for those who come close: from afar they would only be crumbs
    const relief = (a, y) => {
      let h = 0; for (const [m, w, t] of [[.62, .1, .07], [1.12, .06, .05], [1.24, .04, .03], [2.86, .05, .05], [2.99, .07, .06], [4.02, .06, .06], [4.62, .08, .06]]) h = Math.max(h, t * smooth(w, w * .35, Math.abs(y - m)));
      if (y > 1.24 && y < 2.9) { const s = (a / (2 * PI) + 1) * COUNT, i = Math.floor(s), u = (s - i - .5) * 2 * PI * R(2)[0] / COUNT, d = walker(u + (h01(i, 5) - .5) * .1, y - 1.3, i), k = smooth(.05, -.055, d); h = Math.max(h, k * (.13 + .025 * Math.sin(u * 34 + y * 2) * smooth(2.3, 1.9, y))); if (h01(i, 7) > .55) h = Math.max(h, .06 * smooth(.035, .01, Math.abs(u - .24 + (y - 1.9) * .06)) * (y < 2.72 ? 1 : 0)); }
      if (near && y > 3.06 && y < 4) { const s = (a / (2 * PI) + 1) * 13, u = (s - Math.floor(s) - .5) * 2 * PI * 1.9 / 13, v = y - 3.51, d = hyp(u, v), ray = Math.abs(Math.sin(Math.atan2(v, u) * 4.5)); h = Math.max(h, .09 * smooth(.075, .02, Math.abs(d - .24)), d > .24 ? .07 * smooth(.45, .8, ray) * smooth(.44, .36, d) : 0); }        // the sun put out, thirteen times
      return h;
    };
    const tilt = (f, k = 0) => S.move(f, [0, .02, -.25], .35, -.21, .1);
    const f0 = (x, y, z) => {
      const r = hyp(x, z), q = R(y)[0]; if (r > q + 1.2 && y < 5) return (r - q) * .8 - .1; const wall = Math.max((r - q) * .88, y - 5.5) - (r > .3 ? relief(Math.atan2(x, z), y) : 0), hollow = Math.max((r - R(y + .12)[0] + .27) * .9, y - 5.1);
      let d = Math.max(wall, -hollow); const c = x + .1 + noise(1, y * 1.3, 2, 4) * .42 + noise(4, y * 4, 2, 5) * .1; if (z > 0) d = Math.max(d, lerp(.4, -.04, smooth(-.6, 4, y)) - Math.abs(c)); return d;
    };
    const canon = S.union(...[0, 1, 2].map(k => S.move(S.torus(.4, .125), [Math.sin(k * 2.09 + .3) * .3, 5.78, Math.cos(k * 2.09 + .3) * .3], k * 2.09 + .3, 0, PI / 2)), S.cylinder(.55, 5.35, 5.6, [0, 0], .1)), clapper = S.blend(.2, chain([[.2, 5, 0, .13], [.75, 1.2, .5, .16]]), S.ellipsoid([.42, .5, .42], [.8, .8, .55]));
    const f = tilt((x, y, z) => { const d = Math.min(f0(x, y, z), clapper(x, y, z)); return y > 5 ? S.blend(.12, () => d, canon)(x, y, z) : d; }), back = tilt((x, y, z) => { const r = hyp(x, z); back.at = [Math.atan2(x, z), y, r - R(y)[0]]; return 0; });
    // verdigris in the hollows and in runs below every band; the raised figures rubbed brown
    const tint = (x, y, z, nx, ny, nz) => {
      back(x, y, z); const [a, h, o] = back.at, n = fbm(x / 1.1, y / 1.6, z / 1.1, 3, 3), run = noise(a * 9, h * .35, 3, 12); if (o < -.16) return mul3([.42, .5, .46], 1 + n * .4);
      let c = mul3([.66, .76, .76], 1 + n * .35); c = mix3(c, [.62, 1.4, 1.65], clamp(smooth(-.12, .35, n + run * .55 + ny * .25) * .8 - smooth(.03, .09, relief(a, h)) * .3)); c = mix3(c, [.85, 1.55, 1.7], smooth(.3, .6, run) * .4 * (h < 4.6 ? 1 : 0)); return mix3(c, [.5, .45, .36], smooth(.9, 0, y + n * .5) * .7);
    };
    const m = [carve(f, [-4, 0, -4], [4, 7, 4], .056, 0, { floor: true })]; near = false; m.push(carve(f, [-4, 0, -4], [4, 7, 4], .085, 0, { floor: true })); near = true;
    return [9400, 2700, 460].map((n, lod) => new Shape().add(less(m[Math.min(lod, 1)], n, lod, .012), 'iron', { tint }).add(heaved(3.02, .4, 23, [26, 14, 7][lod], { z: -.3, clods: lod ? 0 : 7 }), 'earth', { tint: soil }).shade({ reach: 2.5, dark: .2 }));
  }
};
// A skull the size of a man's, facing +z, its middle at the origin.
function humanSkull() {
  const f = S.carve(.014, S.blend(.03, S.ellipsoid([.074, .076, .092], [0, .022, -.02]), S.ellipsoid([.05, .05, .045], [0, -.045, .045]), S.ellipsoid([.064, .014, .025], [0, .006, .066]), S.ellipsoid([.02, .014, .03], [.056, -.03, .04]), S.ellipsoid([.02, .014, .03], [-.056, -.03, .04])), S.ellipsoid([.022, .02, .035], [.031, -.017, .086]), S.ellipsoid([.022, .02, .035], [-.031, -.017, .086]), S.ellipsoid([.011, .018, .03], [0, -.048, .094]), S.ellipsoid([.035, .025, .06], [0, -.112, .02]));
  return carve(f, [-.1, -.13, -.13], [.1, .12, .12], .0085);
}
// Its sockets, nose and the hollow under it hold the dark, however few its triangles are.
function holes(m) {
  const at = [[.031, -.017, .078, .03], [-.031, -.017, .078, .03], [0, -.05, .088, .02], [0, -.11, .02, .05]]; m.c = [];
  for (let v = 0; v < m.p.length; v += 3) { let k = 1; for (const [x, y, z, r] of at) k = Math.min(k, lerp(.16, 1, smooth(r * .55, r * 1.15, hyp(m.p[v] - x, m.p[v + 1] - y, m.p[v + 2] - z)))); m.c.push(k, k, k, 0); }
  return m;
}
const h01 = (a, b) => ((turn([a, b, 5], 77) >>> 0) % 10007) / 10007;
await build(parts);
