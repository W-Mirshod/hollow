// The Hollow: Helion's people. Everyone who knelt on the day the sun stopped, turned to salt; the dead of salt who did not
// kneel; and the statues of the cult.
//
//   PLAIN_REALM=helion node scripts/helion/build/figures.mjs [name ...]
//
// How a figure is made: a thin body of signed distance fields is posed, a mantle of some twelve thousand threads is hung on
// it and falls until it rests (drape), the whole is turned to solid salt (solid), eaten, crusted from the ground up, and
// only then thinned: normals, stains and hollows are taken from the fine form, so 900 triangles still look carved.
// The third level is a hand-laid net of a few dozen triangles, pulled over the figure until its outline fits from all
// sides (fit): there are hundreds of them in one picture.
import fs from 'node:fs';
import { MeshoptSimplifier, THREE } from '../../plain/tools.mjs';
import { Shape, S, box, lathe, split, put, warp, normals, carve, compact, tube, boxUV, rng, noise, fbm, clamp, lerp, smooth } from '../../plain/kit.mjs';
import { build } from './seams.mjs';

const PI = Math.PI, hyp = Math.hypot, K = .024;             // a life-size figure is worked in units of 24 mm (a head is ten of them), where the cloth behaves

/* ---------------------------------------------------------------- numbers */
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mul3 = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = hyp(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const spline = (a, b, c, d, t) => b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t));
// Points on a smooth curve through `pts` (each may carry more numbers, a radius say), n to a span.
function curve(pts, n = 6) { const out = [], at = i => pts[clamp(i, 0, pts.length - 1)]; for (let i = 0; i < pts.length - 1; i++) for (let s = 0; s < n; s++) out.push(spline(at(i - 1), at(i), at(i + 1), at(i + 2), s / n)); out.push(pts[pts.length - 1].slice()); return out; }
const rows = list => y => { if (y <= list[0][0]) return list[0].slice(1); for (let i = 1; i < list.length; i++) if (y < list[i][0]) { const a = list[i - 1], b = list[i], t = smooth(a[0], b[0], y); return a.slice(1).map((v, k) => lerp(v, b[k + 1], t)); } return list[list.length - 1].slice(1); };
// A chain of points [x, y, z, r] as one limb.
function chain(pts) {
  const seg = pts.slice(1).map((b, i) => { const a = pts[i], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]; return [a, d, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1, a[3], b[3] - a[3]]; });
  return (x, y, z) => { let best = 1e9; for (const [a, d, l, r, dr] of seg) { const X = x - a[0], Y = y - a[1], Z = z - a[2], t = clamp((X * d[0] + Y * d[1] + Z * d[2]) / l), v = hyp(X - d[0] * t, Y - d[1] * t, Z - d[2] * t) - r - dr * t; if (v < best) best = v; } return best; };
}
// Local to world for S.move's turn (yaw, pitch, roll): a point given on a head, say.
const place = (at, yaw = 0, pitch = 0, roll = 0) => { const M = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, yaw, roll, 'YXZ')), new THREE.Vector3(1, 1, 1)), v = new THREE.Vector3(); return (x, y, z) => { v.set(x, y, z).applyMatrix4(M); return [v.x, v.y, v.z]; }; };

/* ---------------------------------------------------------------- cloth (after scripts/plain/build/sculpture.mjs) */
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
function soften(L, times = 1) {
  const D = L.D, [nx, ny, nz] = L.N, st = [1, nx, nx * ny], n = [nx, ny, nz];
  for (let q = 0; q < times; q++) for (let ax = 0; ax < 3; ax++) { const s = st[ax], u = (ax + 1) % 3, v = (ax + 2) % 3; for (let b = 0; b < n[v]; b++) for (let a = 0; a < n[u]; a++) { let o = a * st[u] + b * st[v], last = D[o]; for (let i = 1; i < n[ax] - 1; i++) { o += s; const c = D[o]; D[o] = last * .25 + c * .5 + D[o + s] * .25; last = c; } } }
  return L;
}
// Hangs a cloth on a body and lets it fall until it rests. surf(u, v): where it starts; full(u, v): how much longer it is
// than that along u and v (the surplus makes the folds); pin: where it is held; pleat: where folds begin.
function drape({ surf, full, pin, pleat, body, nu, nv, closed = false, steps = 1100, h = 1 / 300, g = 50, gap = .4, bend = .07, bend2 = .02, rub = .35, wind = null, floor = 0 }) {
  const n = (nu + 1) * (nv + 1), X = new Float64Array(n * 3), O = new Float64Array(n * 3), M = new Float64Array(n * 3), W = new Float64Array(n), id = (i, j) => j * (nu + 1) + (closed ? i % nu : i), wrap = i => closed ? i % nu : i, eu = closed ? nu : nu + 1;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const q = j * (nu + 1) + i; X.set(surf(i / nu, j / nv), q * 3); W[q] = pin(i / nu, j / nv) || closed && i === nu ? 0 : 1; }
  const A = [], B = [], R = [], KK = [], link = (a, b, r, k) => { A.push(a * 3); B.push(b * 3); R.push(r); KK.push(k); };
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
  M.set(X); const C = A.length, a = Int32Array.from(A), b = Int32Array.from(B), r = Float64Array.from(R), k = Float64Array.from(KK), e = body.cell * .5;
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
// Pushes a cloth out along its normal: fn(u, v, point) -> units.
function push(c, fn, w = 5) {
  const { p: P, nu, nv } = c, Y = P.slice(), id = (i, j) => (clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)) * 3;
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const o = id(i, j), m = fn(i / nu, j / nv, o / 3); if (!m) continue;
    const d = id(i, j - 1), t = id(i, j + 1), l = id(i - 1, j), r = id(i + 1, j), p = [0, 1, 2].map(k => Y[r + k] - Y[l + k]), q = [0, 1, 2].map(k => Y[d + k] - Y[t + k]), N = unit(cross(p, q));
    for (let k = 0; k < 3; k++) P[o + k] += N[k] * m;
  }
}
// Turns cloths and a core into one solid on a lattice. What no ball of ball(y) can reach from outside is filled, so there
// are no hollows to pay triangles for.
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
  if (core) for (let k = 0, o = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, o++) { const v = core(min[0] + i * cell, min[1] + j * cell, min[2] + k * cell) + thick; if (v < D[o]) D[o] = v; }
  // farther out the distance is handed on from neighbour to neighbour, there and back
  const near = [[-1, 0, 0], [0, -1, 0], [0, 0, -1], [-1, -1, 0], [1, -1, 0], [-1, 0, -1], [1, 0, -1], [0, -1, -1], [0, 1, -1]].map(([i, j, k]) => [i, j, k, (k * ny + j) * nx + i, cell * hyp(i, j, k)]);
  for (const w of [1, -1]) for (let k = w > 0 ? 0 : nz - 1; k >= 0 && k < nz; k += w) for (let j = w > 0 ? 0 : ny - 1; j >= 0 && j < ny; j += w) for (let i = w > 0 ? 0 : nx - 1; i >= 0 && i < nx; i += w) {
    const o = (k * ny + j) * nx + i; let d = D[o]; for (const n of near) { const a = i + n[0] * w, b = j + n[1] * w, c = k + n[2] * w; if (a < 0 || b < 0 || c < 0 || a >= nx || b >= ny || c >= nz) continue; const v = D[o + n[3] * w] + n[4]; if (v < d) d = v; } D[o] = d;
  }
  if (!ball) { for (let o = 0; o < D.length; o++) D[o] -= thick; return L; }                 // (a shell: hollow inside)
  const far = new Uint8Array(D.length), Q = new Int32Array(D.length), B = Float32Array.from({ length: ny }, (_, j) => ball(min[1] + j * cell)); let head = 0, tail = 0;
  const go = o => { if (!far[o] && D[o] > B[(o / nx | 0) % ny]) { far[o] = 1; Q[tail++] = o; } };
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) if (!i || !k || i === nx - 1 || k === nz - 1 || j === ny - 1) go((k * ny + j) * nx + i);
  while (head < tail) { const o = Q[head++], i = o % nx, j = (o / nx | 0) % ny, k = o / Z | 0; if (i) go(o - 1); if (i < nx - 1) go(o + 1); if (j) go(o - X); if (j < ny - 1) go(o + X); if (k) go(o - Z); if (k < nz - 1) go(o + Z); }
  let edge = Array.from(Q.subarray(0, tail)); const most = Math.ceil((Math.max(...B) - thick) / cell);
  for (let s = 0; s < most; s++) { const next = []; for (const o of edge) for (const d of [1, -1, X, -X, Z, -Z]) { const q = o + d; if (q >= 0 && q < D.length && !far[q] && D[q] > thick && D[q] < D[o] - cell * .15 && s < (B[(o / nx | 0) % ny] - thick) / cell) { far[q] = 1; next.push(q); } } edge = next; }
  for (let o = 0; o < D.length; o++) D[o] = far[o] ? D[o] - thick : D[o] > thick ? -Math.min(D[o], cell * 2) : D[o] - thick;
  return L;
}

/* ---------------------------------------------------------------- the kneeling */
// A ring of the cloth: its point in front, behind, half its width along `side`, and `off` that the flanks are moved by.
const ring = (f, b, w, side = [1, 0, 0], off = [0, 0, 0]) => a => { const c = .5 - .5 * Math.cos(a), s = Math.sin(a), q = s * s; return [0, 1, 2].map(k => lerp(f[k], b[k], c) + side[k] * s * w + off[k] * q); };
// The cloth's first shape through its rings from top to hem; slit(v) leaves the front open by an angle. Its v runs by true length.
function loft(list, slit = () => [0]) {
  const at = [0]; for (let i = 1; i < list.length; i++) { let l = 0; for (let q = 0; q < 8; q++) { const a = list[i - 1](q * PI / 4), b = list[i](q * PI / 4); l += hyp(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 8; } at.push(at[i - 1] + l); }
  const len = at[at.length - 1], f = (u, v) => { const s = v * len, d = slit(v)[0], a = d + u * (2 * PI - 2 * d); let k = 0; while (k < list.length - 2 && s > at[k + 1]) k++; const R = i => list[clamp(i, 0, list.length - 1)](a); return spline(R(k - 1), R(k), R(k + 1), R(k + 2), (s - at[k]) / (at[k + 1] - at[k])); };
  return Object.assign(f, { len, at: at.map(v => v / len) });
}
const waves = (count, full, k, seed) => (u, v) => { const a = u * 2 * PI; return Math.cos(a * count + noise(Math.cos(a) * 1.5, v * 2.4, Math.sin(a) * 1.5, seed) * 3) * Math.sqrt(Math.max(0, full(v)[0] - 1.08)) * k * smooth(1, .72, v); };
const two = f => [f(-1, 0), f(1, 1)];


// The nearest of scattered points, 1 at one, 0 a cell away: the round heads salt grows in.
const h3 = (i, j, k, s) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1442695041) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return h ^ (h >>> 16); };
function heads(x, y, z, s, seed) {
  x /= s; y /= s; z /= s; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let best = 9;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const h = h3(X + i, Y + j, Z + k, seed), d = (x - X - i - (h & 255) / 255) ** 2 + (y - Y - j - (h >>> 8 & 255) / 255) ** 2 + (z - Z - k - (h >>> 16 & 255) / 255) ** 2; if (d < best) best = d; }
  return 1 - Math.sqrt(best);
}

const CAGE = [[-25, 0, -36], [25, 62, 31], .5];
// A posed body in units: { hip, chest, neck, head: [at, yaw, pitch, roll], side, knees, ankles, arms: [[shoulder, elbow, wrist] x2] }.
function person(o) {
  const H = place(...o.head), t = unit(add(o.neck, o.chest, -1)), side = unit(o.side || [1, 0, 0]), f = unit(cross(side, t)), hs = unit(o.hipSide || side);
  const on = (c, a = 0, b = 0, d = 0) => add(add(add(c, side, a), t, b), f, d);                        // a point beside, above, before c, as the chest is turned
  const trunk = [
    chain([[...o.hip, 5.8], [...mix3(o.hip, o.chest, .5), 4.6], [...o.chest, 5.2], [...on(o.neck, 0, -3.5, -.4), 4.2]]),
    ...two(q => chain([[...on(o.chest, q * 2.2, 1.5, -.3), 4.4], [...on(o.chest, q * 2, -4, 0), 4]])), chain([[...o.neck, 2.3], [...H(0, -2.6, -1.2), 2.4]]),
    chain([[...o.arms[0][0], 2.4], [...on(o.neck, -3, -.6, -.6), 2.4], [...on(o.neck, 3, -.6, -.6), 2.4], [...o.arms[1][0], 2.4]])
  ];
  const legs = two((q, i) => chain([[...add(o.hip, hs, q * 3.4), 4.8], [...o.knees[i], 3], [...o.ankles[i], 1.9], [...o.toes[i], 1.2]])), arms = two((q, i) => chain([[...o.arms[i][0], 2.4], [...o.arms[i][1], 1.7], [...o.arms[i][2], 1.1]]));
  // what shows of the back through wet cloth: the blades of the shoulders and the knots of the spine
  const tilt = Math.atan2(t[2], t[1]), back = [...two(q => S.move(S.ellipsoid([2.4, 3.8, 1.1]), on(o.chest, q * 4.1, 2.6, -4.4), 0, tilt, q * -.14)), ...[-.9, -.6, -.3, 0, .3, .6, .9].map(k => { const c = k < 0 ? mix3(o.chest, o.hip, -k) : mix3(o.chest, o.neck, k); return S.sphere(1.1, on(c, 0, 0, k < 0 ? -4.7 + k * -.2 : -4.7 + k * 1.2)); })];
  const skull = S.blend(1, S.ellipsoid([3.4, 4.6, 4.2], [0, .6, -.5]), S.ellipsoid([2.4, 3.2, 3], [0, -2.4, 1.2])), head = o.headless || o.bare ? [] : [S.move(skull, ...o.head)];
  return { H, t, f, side, on, trunk, legs, arms, back, head };
}
// A cloth takes some seconds to fall: while a figure is being worked on it is kept beside the pictures (FIGURES_KEEP=<folder>).
function kept(key, make) {
  const dir = process.env.FIGURES_KEEP; if (!dir) return make(); let h = 5381; for (const c of key) h = Math.imul(h, 33) ^ c.charCodeAt(0); const file = `${dir}/cloth-${h >>> 0}`;
  if (fs.existsSync(file)) { const b = fs.readFileSync(file); return { ...JSON.parse(fs.readFileSync(file + '.json', 'utf8')), p: new Float64Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)) }; }
  const c = make(); fs.writeFileSync(file, Buffer.from(c.p.buffer)); fs.writeFileSync(file + '.json', JSON.stringify({ i: c.i, nu: c.nu, nv: c.nv })); return c;
}
// Its clothes, fallen and turned to stone: a mantle over head and arms, open before (o.mantle), or a girdled robe with a hood
// and wide sleeves. Returns the field and the body it hangs on.
function robe(o) {
  const b = person(o), { H, t, side, on } = b, own = o.cage || CAGE, cage = [add(own[0], [-2, -2, -2]), add(own[1], [2, 4, 3]), .8], hs = unit(add(H(1, 0, 0), H(0, 0, 0), -1)), throat = on(o.neck, 0, 1.6, 2.6), T = o.tight || 1, cloths = [], id = JSON.stringify(o) + robe + drape + person;
  const bust = S.blend(1.2, ...b.trunk, ...b.legs, ...b.back, ...b.head), once = make => { let v; return () => v ||= lattice(make(), ...cage); }, body = once(() => o.mantle ? S.blend(1.2, bust, ...b.arms) : bust), armed = once(() => S.blend(1.2, ...b.arms, ...b.trunk, ...b.legs)), axis = [o.hip, o.chest, o.neck], waist = mix3(o.hip, o.chest, .42);
  // wet cloth: it is drawn in toward the spine wherever it does not lie on the ground
  const cling = (x, y, z) => { let best = 1e9, c = null; for (let i = 0; i < 2; i++) { const a = axis[i], d = add(axis[i + 1], a, -1), k = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / dot(d, d)), q = add(a, d, k), l = hyp(x - q[0], y - q[1], z - q[2]); if (l < best) { best = l; c = q; } } const k = (o.wet ?? 45) * smooth(5, 14, y) / (best || 1); return [(c[0] - x) * k, (c[1] - y) * k, (c[2] - z) * k]; };
  const hood = o.headless || o.bare ? [] : [ring(H(0, -5.4, 2.6), H(0, 5.4, 3.9), 4.3, hs), ring(add(throat, b.f, .5), H(0, 6.2, -.6), 4.9, hs), ring(throat, H(0, 1.6, -5.7), 4.9, hs)], F = o.full || 1;
  const list = [...hood, ring(on(o.neck, 0, -.4, 3.2), on(o.neck, 0, .4, -3.4), 4.4, side), ring(on(o.neck, 0, -4, 4.8), on(o.neck, 0, -4.4, -5.6), 9.8 * T, side, mul3(t, 1.8))], n = hood.length;
  if (o.mantle) list.push(ring(on(o.chest, 0, 0, 8), on(o.chest, 0, -2, -6.4), 11.4 * T, side, mul3(t, -1)), ...o.lower);
  else list.push(ring(on(o.chest, 0, 1, 6.2), on(o.chest, 0, 1, -6.2), 7.6, side), ring(add(waist, b.f, 5.2), add(waist, b.f, -5.4), 5.6, side), ...o.lower);
  const open = o.mantle ? rows([[0, .05], [.2, .05], [.32, .2], [.5, ...o.slit], [1, ...o.slit]]) : undefined, surf = loft(list, open), at = surf.at, s = n + 1;
  const full = rows([...(n ? [[0, 1.03, 1], [at[2], 1.06, 1.02]] : []), [at[n], 1.12, 1.06], [at[s], 1.2, 1.03], ...(o.mantle ? [[at[s + 1], 1 + .4 * F, 1.02], [lerp(at[s + 1], 1, .5), 1 + .7 * F, 1.02]] : [[at[s + 1], 1.25, 1.06], [at[s + 2] - .03, 1.12, 1.02], [at[s + 2], 1.04, 1.02], [at[s + 2] + .04, 1.25, 1.02], [at[s + 3], 1 + .55 * F, 1.02]]), [lerp(at[at.length - 2], 1, .4), 1 + .6 * F, 1.05], [1, 1 + .4 * F, 1]]);
  const pin = o.mantle ? (u, v) => !v || (u === 0 || u === 1) && (v < at[s] || Math.abs(v - at[s + 1]) < .012) : (u, v) => !v;
  cloths.push(kept('main' + id, () => { const c = drape({ surf, closed: !o.mantle, full: (u, v) => full(v), pin, pleat: waves(o.folds || 11, full, 1.4, o.seed), body: body(), nu: 150, nv: 88, steps: o.steps || 950, wind: cling }); if (o.flute) push(c, (u, v) => { const f = u * o.flute[0] + noise(u * o.flute[0] * .3, v * 3, 1, o.seed) * 1.1, g = f - Math.floor(f); return (Math.pow(Math.sin(g * PI), .7) - .62) * o.flute[1] * smooth(.28, .5, v) * smooth(.98, .9, v) * (.4 + 1.1 * Math.abs(noise(Math.floor(f) * 1.7, v * 2.2, 5, o.seed + 1))); }); return c; }));
  if (o.dress) { const ds = loft(o.dress), df = rows([[0, 1.1], [.3, 1.4], [1, 1.7]]); cloths.push(kept('dress' + id, () => drape({ surf: ds, closed: true, full: (u, v) => [df(v)[0], 1.03], pin: (u, v) => !v, pleat: waves(9, df, 1.3, o.seed + 5), body: lattice(S.blend(1.2, ...b.trunk, ...b.legs), ...cage), nu: 100, nv: 54, steps: 750, bend: .08, bend2: .03 }))); }
  // sleeves: a wide tube on each arm, that hangs from it. o.sleeves: how far along the forearm each reaches (0: none), how wide it is there
  if (o.sleeves) two((q, i) => {
    const [a, e, w] = o.arms[i], [far, wide] = o.sleeves[i]; if (!far) return; const pts = curve([[...a, 3], [...mix3(a, e, .5), 3.4], [...e, 3.6], [...mix3(e, w, far * .5), lerp(3.4, wide, .5)], [...mix3(e, w, far), wide]], 2); let sd = null;
    const rs = pts.map((p, k) => { const d = unit(add(pts[Math.min(k + 1, pts.length - 1)], pts[Math.max(0, k - 1)], -1)); sd = unit(sd ? add(sd, d, -dot(sd, d)) : cross(d, Math.abs(d[1]) < .8 ? [0, 1, 0] : [0, 0, 1])); const up = cross(d, sd), c = p.slice(0, 3); return ring(add(c, up, p[3]), add(c, up, -p[3]), p[3], sd); });
    const ss = loft(rs); cloths.push(kept('sleeve' + i + id, () => drape({ surf: ss, closed: true, full: (u, v) => [1.1 + .35 * v, 1.12], pin: (u, v) => v < .08, pleat: (u, v) => Math.cos(u * 2 * PI * 5 + v * 3) * .5 * v, body: armed(), nu: 44, nv: 34, steps: 700 })));
  });
  const inner = S.blend(1.3, ...b.trunk, ...b.legs, ...(o.mantle ? b.arms : []), ...(o.headless || o.bare ? [] : [S.move(S.ellipsoid([3.6, 4.8, 3.6], [0, .4, -1.6]), ...o.head)])), L = soften(o.hollow ? solid(cloths, null, ...own, { thick: .66, ball: null }) : solid(cloths, lattice(inner, own[0], own[1], 1), ...own, { thick: .6, ball: y => 1.5 + 1.6 * smooth(9, 2, y) }));
  return { L, b, o };
}

/* ---------------------------------------------------------------- from the fine form to a part */
function weld(m) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [] };
  for (const v of m.i) { const k = m.p[v * 3] + ',' + m.p[v * 3 + 1] + ',' + m.p[v * 3 + 2]; let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); } o.i.push(j); }
  return o;
}
// A lens: what lies near c is seen k times larger, and so keeps more of its triangles when the whole is thinned. back undoes it.
const lens = ([c, R, k]) => { const g = r => r * (1 + (k - 1) * Math.exp(-r * r / R / R)), at = f => p => { const d = add(p, c, -1), r = hyp(...d); return r < 1e-6 ? p : add(c, d, f(r) / r); }; return { to: at(g), back: at(r => { let a = 0, b = r; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; if (g(m) < r) a = m; else b = m; } return (a + b) / 2; }) }; };
const through = (p, f) => { for (let v = 0; v < p.length; v += 3) { const q = f([p[v], p[v + 1], p[v + 2]]); p[v] = q[0]; p[v + 1] = q[1]; p[v + 2] = q[2]; } return p; };
// Fewer triangles, their corners moved to where they keep form, light and colour best.
function reduce(m, count, { wn = .3, wc = .5, error = 1, near = null } = {}) {
  if (near) { const ls = [], p = m.p.slice(); for (const [c, ...q] of Array.isArray(near[0][0]) ? near : [near]) { const l = lens([ls.reduce((v, k) => k.to(v), c), ...q]); ls.push(l); through(p, l.to); } const r = reduce({ ...m, p }, count, { wn, wc, error }); for (const l of ls.reverse()) through(r.p, l.back); return r; }
  const V = m.p.length / 3, p = Float32Array.from(m.p), A = new Float32Array(V * 6), I = Uint32Array.from(m.i); for (let v = 0; v < V; v++) for (let k = 0; k < 3; k++) { A[v * 6 + k] = m.n[v * 3 + k]; A[v * 6 + 3 + k] = m.c[v * 4 + k]; }
  const [n] = MeshoptSimplifier.simplifyWithUpdate(I, p, 3, A, 6, [wn, wn, wn, wc, wc, wc], null, count * 3, error, ['Permissive', 'Prune']);
  const o = { p: Array.from(p), n: [], uv: new Array(V * 2).fill(0), c: [], i: Array.from(I.subarray(0, n)) };
  for (let v = 0; v < V; v++) { o.n.push(...unit([A[v * 6], A[v * 6 + 1], A[v * 6 + 2]])); o.c.push(clamp(A[v * 6 + 3], 0, 2), clamp(A[v * 6 + 4], 0, 2), clamp(A[v * 6 + 5], 0, 2), 0); }
  return compact(o);
}
// Every face turned the way its corners look (small things laid by hand, mirrored or not).
function outward(m) { for (let t = 0; t < m.i.length; t += 3) { const P = k => m.p.slice(m.i[t + k] * 3, m.i[t + k] * 3 + 3), a = P(0), g = cross(add(P(1), a, -1), add(P(2), a, -1)); let d = 0; for (let k = 0; k < 3; k++) d += dot(g, m.n.slice(m.i[t + k] * 3, m.i[t + k] * 3 + 3)); if (d < 0) [m.i[t + 1], m.i[t + 2]] = [m.i[t + 2], m.i[t + 1]]; } return m; }
const icicles = (...l) => ({ ...joined(...l.map(m => ({ ...m, c: [] }))), salt: true });
const joined = (...l) => { const o = { p: [], n: [], uv: [], c: [], i: [] }; for (const m of l) { const b = o.p.length / 3; for (const k of ['p', 'n', 'uv', 'c']) for (const v of m[k]) o[k].push(v); for (const v of m.i) o.i.push(v + b); } return o; };
// How open the sky is over a point of a field, felt along its normal.
const openness = F => (x, y, z, nx, ny, nz) => { let s = 0; for (const [d, w] of [[1, .28], [2.2, .28], [4.6, .24], [9, .2]]) { const Y = y + ny * d; s += w * clamp(Math.min(F(x + nx * d, Y, z + nz * d), Y + .4) / d); } return s; };

// Salt: a crust from the ground to `top` units, in round heads, thickest at the foot. Returns metres it stands off the cloth.
const crustTop = (top, seed) => (x, z) => top * (.62 + smooth(4, -14, z) * .5) + noise(x / 7, 1, z / 7, seed) * top * .5;
const crust = (top, amp, seed) => (x, y, z) => { const lee = smooth(4, -14, z), t = crustTop(top, seed)(x, z); if (y > t + .5) return 0; return amp * smooth(t + .4, t - 1.8, y) * (.5 + .9 * Math.max(0, heads(x, y * 1.3, z, 4.2, seed)) + .55 * smooth(t, 0, y)) + smooth(2.6, 0, y) * amp * (.25 + lee * .5); };
const IVORY = [1, .97, .9], SALT = [1.16, 1.14, 1.11], TIDE = [.6, .5, .42];
// Ivory cloth of salt, whiter where the crust is, brown where the sea ran down it and in the depth of its folds.
function stain(seed, top = 14, s = 1) {
  return (x, y, z, nx, ny, nz, open) => {
    x /= s; y /= s; z /= s; const n = fbm(x / 7, y / 9, z / 7, seed, 3), run = noise(x / 2.3, y / 15, z / 2.3, seed + 5), t = smooth(top * 1.25, top * .4, y + n * 6);
    let c = mul3(IVORY, 1 + n * .14); c = mix3(c, TIDE, clamp(smooth(0, .55, run + n * .6) * .55 * (1 - t) + smooth(.75, .25, open) * .45)); c = mix3(c, SALT, clamp(t * .8 + smooth(.55, .95, ny + n * .3) * .7));
    return mul3(c, lerp(.12, 1.1, Math.pow(open, 1.85)) * lerp(.68, 1, smooth(-.8, .5, ny)));
  };
}
// Lays colour on a mesh made in units, from a field of the whole figure.
function paint(m, F, tint, k = 1) { const open = openness(F), c = []; for (let v = 0; v < m.p.length; v += 3) { const a = [m.p[v], m.p[v + 1], m.p[v + 2], m.n[v], m.n[v + 1], m.n[v + 2]]; c.push(...mul3(tint(...a, open(...a)), k), 0); } return { ...m, c }; }

/* ---------- hands, needles, faces: laid by hand, a few triangles each ---------- */
// A thin tapering thing through points [x, y, z, r], `seg` sides, open at its root and closed in one point at its tip.
function spike(pts, seg = 3, turn = 0) {
  const m = { p: [], n: [], uv: [], i: [] }, N = pts.length; let side = null;
  pts.forEach((p, k) => {
    const d = unit(add(pts[Math.min(N - 1, k + 1)], pts[Math.max(0, k - 1)], -1)); side = unit(side ? add(side, d, -dot(side, d)) : cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0])); const up = cross(d, side);
    if (k === N - 1) { m.p.push(...p.slice(0, 3)); m.n.push(...d); m.uv.push(0, 0); return; }
    for (let s = 0; s < seg; s++) { const a = turn + s / seg * 2 * PI, o = add(mul3(side, Math.cos(a)), up, Math.sin(a)); m.p.push(...add(p, o, p[3])); m.n.push(...o); m.uv.push(0, 0); }
  });
  for (let k = 0; k < N - 1; k++) for (let s = 0; s < seg; s++) { const a = k * seg + s, b = k * seg + (s + 1) % seg; if (k === N - 2) m.i.push(a, b, (N - 1) * seg); else m.i.push(a, b, a + seg, b, b + seg, a + seg); }
  return outward(m);
}
// A hand from its wrist: d the way it points, n the way its palm looks. curl: how far the fingers close (each its own), spread: how far apart.
function hand(w, d, n, { left = 1, curl = [.3, .25, .3, .4], spread = .16, thumb = .6, size = 1, lod = 0 } = {}) {
  d = unit(d); n = unit(add(n, d, -dot(n, d))); const s = mul3(cross(d, n), left), at = (a, b, c) => add(add(add(w, s, a * size), d, b * size), n, c * size);     // s: toward the thumb
  if (lod) { const m = spike([[...at(0, -.4, 0), 1.1 * size], [...at(0, 3.6, .1), 1.9 * size], [...at(-.2, 8, 1.2), 0]], 3); const t = spike([[...at(1, 1.6, 0), .8 * size], [...at(3, 5, 1), 0]], 3); return joined({ ...m, c: [] }, { ...t, c: [] }); }
  const ring4 = (y, hw, th, c) => [at(-hw, y, -th + c), at(hw, y, -th + c), at(hw, y, th + c), at(-hw, y, th + c)], P = [ring4(-.3, .95, .8, 0), ring4(1.9, 1.75, .75, -.1), ring4(4.3, 2, .55, .1)], m = { p: [], n: [], uv: [], i: [] };
  P.forEach((r, k) => { const c = r.reduce((a, b) => add(a, b, .25), [0, 0, 0]);  for (const p of r) { m.p.push(...p); m.n.push(...unit(add(add(p, c, -1), d, k === 2 ? .5 : 0))); m.uv.push(0, 0); } });
  for (let k = 0; k < 2; k++) for (let q = 0; q < 4; q++) { const a = k * 4 + q, b = k * 4 + (q + 1) % 4; m.i.push(a, b, a + 4, b, b + 4, a + 4); }
  m.i.push(8, 9, 10, 8, 10, 11); const all = [outward(m)]; [[1.5, 3.5], [.5, 4], [-.5, 3.7], [-1.45, 2.9]].forEach(([a, l], i) => { const k = curl[i], out = a * spread; all.push(spike([[...at(a, 3.9, .1), .56 * size], [...at(a + out * l * .5, 4.3 + l * .52 * Math.cos(k), .1 + l * .52 * Math.sin(k)), .48 * size], [...at(a + out * l, 4.3 + l * .5 * Math.cos(k) + l * .5 * Math.cos(k * 2.6), .1 + l * .5 * Math.sin(k) + l * .5 * Math.sin(k * 2.6)), 0]], 3, .5)); });
  all.push(spike([[...at(1.3, .9, .3), .68 * size], [...at(1.6 + 1.5 * thumb, 2.7, .8), .56 * size], [...at(1.8 + 2.2 * thumb, 4.4, 1.3), 0]], 3, .5)); return joined(...all.map(q => ({ ...q, c: [] })));
}
// Needles of salt: they hang where the brine dripped. l: length, r: thickness at the root; grown: they stand up from the ground instead.
const needle = (p, l, r = .32, bend = 0) => spike([[p[0], p[1] + .35, p[2], r], [p[0] + bend, p[1] - l, p[2] - bend * .6, 0]], 3, bend * 9);
const shard = (p, d, l, r) => spike([[...add(p, d, -.6), r], [...add(p, d, l), 0]], 4, p[0]);
// Where brine would drip from a fine mesh: its undersides (`ok` picks), no two needles nearer than `apart`.
function drips(m, count, seed, { ok = () => true, apart = 2.6, long = 4.4 } = {}) {
  const R = rng(seed), at = [], out = [], V = m.p.length / 3; for (let k = 0; k < 9000 && at.length < count; k++) { const v = Math.floor(R() * V) * 3, p = m.p.slice(v, v + 3); if (m.n[v + 1] > -.5 || p[1] < 7 || !ok(...p) || at.some(q => hyp(q[0] - p[0], q[1] - p[1], q[2] - p[2]) < apart)) continue; at.push(p); const l = Math.min(p[1] - 1, long * (.35 + R() ** 2 * 1.2)); out.push(needle(p, l, .2 + l * .045, R.range(-.25, .25))); }
  return out;
}
// Points of salt standing up out of the crust round its foot, leaning outward, in twos and threes.
function sprouts(m, count, seed) {
  const R = rng(seed), out = [], V = m.p.length / 3; for (let k = 0; k < 4000 && out.length < count; k++) { const v = Math.floor(R() * V) * 3, p = m.p.slice(v, v + 3), n = m.n.slice(v, v + 3); if (p[1] > 8 || p[1] < .6 || n[1] < -.1) continue; const d = unit([n[0] + R.range(-.4, .4), .9 + R() * .6, n[2] + R.range(-.4, .4)]), l = R.range(1.2, 3); for (let q = 0; q < 1 + R() * 2; q++) out.push(spike([[...add(p, d, -.7), .24 + l * .08], [...add(add(p, d, l * (1 - q * .35)), [R.range(-1, 1) * q, 0, R.range(-1, 1) * q]), 0]], 3, q)); }
  return out.slice(0, count);
}
// A face of salt in the shade of its hood: the sockets washed empty, the mouth as it was. (on the head's own axes)
function faceField(o) {
  const both = f => [f(-1), f(1)], open = o.mouth ?? .5;
  const base = S.blend(.8, S.ellipsoid([3.15, 4.5, 3.8], [0, .7, -.7]), S.ellipsoid([2.15, 3, 2.7], [0, -2.7 - open * .4, .7]), ...both(q => S.ellipsoid([1, .75, .9], [q * 1.9, -.9, 1.9])), ...both(q => S.ellipsoid([1.25, .45, .7], [q * 1.25, 1.35, 2.5])));
  const f = S.blend(.35, S.carve(.5, base, ...both(q => S.ellipsoid([1.05, .72, 1.1], [q * 1.35, .25, 3.3])), S.ellipsoid([.95, .28 + open * .75, 1.4], [0, -3.1 - open * .3, 2.9]), ...both(q => S.ellipsoid([.6, 1.3, .8], [q * 2.4, -2.5, 2.2]))), chain([[0, 1.1, 2.7, .42], [0, -.4, 3.5, .45], [0, -1.35, 3.85, .55]]));
  return (x, y, z) => f(x, y, z) + fbm(x / 1.7, y / 2.4, z / 1.7, 31, 2) * .22;
}
// A bare head: the same face on a skull drawn tight, a thin neck under it.
const headField = o => S.blend(.9, faceField(o), S.ellipsoid([3.3, 3.9, 4.3], [0, 1.6, -1]), chain([[0, -2, -1.6, 2.1], [0, -7, -1.4, 1.9]]), ...two(q => S.ellipsoid([.4, 1.1, .7], [q * 3.25, -.4, -.6])));
function face(o) { const m = weld(carve(o.skull ? headField(o) : faceField(o), [-5, -9, o.skull ? -6 : .4], [5, 6.4, 5.6], .22)), H = place(...o.head), c = H(0, 0, 0); const p = []; for (let v = 0; v < m.p.length; v += 3) p.push(...H(m.p[v], m.p[v + 1], m.p[v + 2])); const n = []; for (let v = 0; v < m.n.length; v += 3) n.push(...add(H(m.n[v], m.n[v + 1], m.n[v + 2]), c, -1)); return { ...m, p, n }; }

/* ---------------------------------------------------------------- the third level: a net pulled over the figure */
// Draws a mesh as depth into small square pictures from all sides (most from the south, where the living come from), at eye height and a little above.
const SIDES = [0, 45, 90, 125, 155, 180, 205, 235, 270, 315].map(a => [a, 4]).concat([[180, 28], [40, 28], [290, 28]]).map(([a, e]) => { a *= PI / 180; e *= PI / 180; return [[Math.cos(a), 0, -Math.sin(a)], [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)], [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], a > 1.7 && a < 4.6 ? 1.6 : 1]; });
function depths(p, idx, box, R, out, turned) {
  out.fill(-1e3); if (turned) turned.fill(0); const [cx, cy, cz, half] = box, k = R / 2 / half, n = p.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  SIDES.forEach(([r, u, f], s) => {
    for (let v = 0; v < n; v++) { const x = p[v * 3] - cx, y = p[v * 3 + 1] - cy, z = p[v * 3 + 2] - cz; X[v] = (x * r[0] + y * r[1] + z * r[2]) * k + R / 2; Y[v] = (x * u[0] + y * u[1] + z * u[2]) * k + R / 2; Z[v] = x * f[0] + y * f[1] + z * f[2]; }
    const o = s * R * R; for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2], A = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]); if (A < 1e-9 && (!turned || A > -1e-9)) continue; const away = A < 0 ? 1 : 0;   // (what looks away is only noted, in `turned`, where it would be seen from inside)
      const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]) - .5)), x1 = Math.min(R - 1, Math.floor(Math.max(X[a], X[b], X[c]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[c]) - .5)), y1 = Math.min(R - 1, Math.floor(Math.max(Y[a], Y[b], Y[c]) - .5));
      const ux = (Y[c] - Y[a]) / A, uy = -(X[c] - X[a]) / A, vx = -(Y[b] - Y[a]) / A, vy = (X[b] - X[a]) / A, zb = Z[b] - Z[a], zc = Z[c] - Z[a];
      for (let j = y0; j <= y1; j++) { let w1 = (x0 + .5 - X[a]) * ux + (j + .5 - Y[a]) * uy, w2 = (x0 + .5 - X[a]) * vx + (j + .5 - Y[a]) * vy; for (let i = x0, q = o + j * R + x0; i <= x1; i++, q++, w1 += ux, w2 += vx) { if (w1 < 0 || w2 < 0 || w1 + w2 > 1) continue; const z = Z[a] + zb * w1 + zc * w2; if (z > out[q]) { out[q] = z; if (turned) turned[q] = away; } } }
    }
  });
  return out;
}
// Moves the net's corners, one after another, wherever its outline and depth come nearer to the fine figure's. Corners given on the ground stay there.
function fit(net, fine, { R = 44, size = 1, rounds = 26, step = 2.6, tie = 0 } = {}) {
  const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let v = 0; v < fine.p.length; v += 3) for (let k = 0; k < 3; k++) { b[k] = Math.min(b[k], fine.p[v + k]); b[k + 3] = Math.max(b[k + 3], fine.p[v + k]); }
  const box = [(b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, Math.max(b[3] - b[0], b[4] - b[1], b[5] - b[2]) * .62], want = depths(fine.p, fine.i, box, R, new Float32Array(SIDES.length * R * R)), have = new Float32Array(want.length), turned = new Uint8Array(want.length), p = Float64Array.from(net.p), random = rng(5), n = p.length / 3;
  const heed = Float32Array.from({ length: R }, (_, j) => 1 + 3 * smooth(.6, .78, (box[1] + (j + .5 - R / 2) * 2 * box[3] / R) / b[4]));      // (heads and shoulders count for more: they make the outline of a crowd)
  const cost = () => { depths(p, net.i, box, R, have, turned); let e = 0; for (let s = 0, q = 0; s < SIDES.length; s++) { let c = 0; for (let k = 0; k < R * R; k++, q++) { const a = want[q] > -900, h = have[q] > -900; if (a !== h || turned[q]) c += heed[k / R | 0] * (a === h ? .7 : 1); else if (a) c += Math.min(1, Math.abs(want[q] - have[q]) / (6 * size)) * .3 * heed[k / R | 0]; } e += c * SIDES[s][3]; } if (tie) for (let v = 0; v < p.length; v++) e += tie * (p[v] - net.p[v]) ** 2; return e; };
  let best = cost(); step *= size; const first = best;
  for (let r = 0; r < rounds; r++) {
    let won = 0; for (let v = 0; v < n; v++) if (!net.hold?.includes(v)) for (let q = 0; q < 5; q++) {
      const o = v * 3, was = [p[o], p[o + 1], p[o + 2]], ground = was[1] < .05 * size; const m = q < 3 ? [0, 1, 2].map(k => k === q ? (random() < .5 ? -1 : 1) * step : 0) : [random() - .5, random() - .5, random() - .5].map(w => w * 2 * step); if (ground) m[1] = 0;
      let got = false; for (const w of [1, -1]) { for (let k = 0; k < 3; k++) p[o + k] = was[k] + m[k] * w; if (p[o + 1] < 0) p[o + 1] = 0; const c = cost(); if (c < best - .01) { best = c; got = true; won++; break; } } if (!got) for (let k = 0; k < 3; k++) p[o + k] = was[k];
    }
    if (won < n * .25) step *= .72; if (step < .12 * size) break;
  }
  return { ...net, p: Array.from(p), error: [first, best].map(v => +(v / SIDES.length / R / R * 100).toFixed(2)) };
}
// Light and colour of the fine figure round each corner of a coarse one.
function borrow(net, fine, r, hard = 0) {
  const o = { ...net, n: [], c: [], uv: new Array(net.p.length / 3 * 2).fill(0) }, own = normals({ ...net, n: net.p.slice(), uv: o.uv.slice() }, 180), at = new Map(); for (let v = 0; v < own.p.length; v += 3) at.set(own.p.slice(v, v + 3).join(), own.n.slice(v, v + 3));
  for (let v = 0; v < net.p.length; v += 3) {
    const P = net.p.slice(v, v + 3), g = at.get(P.join()) || [0, 1, 0]; let n = mul3(g, hard), c = [0, 0, 0], s = 1e-9;
    for (let q = 0; q < fine.p.length; q += 3) { const d = (fine.p[q] - P[0]) ** 2 + (fine.p[q + 1] - P[1]) ** 2 + (fine.p[q + 2] - P[2]) ** 2; if (d > r * r * 6) continue; const N = [fine.n[q], fine.n[q + 1], fine.n[q + 2]], w = Math.exp(-d / r / r) * Math.max(0, dot(N, g) + .2); if (!w) continue; s += w; n = add(n, N, w); c = add(c, fine.c.slice(q / 3 * 4, q / 3 * 4 + 3), w); }
    if (s < 1e-6) { n = g; c = IVORY; s = 1; } o.n.push(...unit(n)); o.c.push(...mul3(c, 1 / s), 0);
  }
  return o;
}

// For the third level: one pointed triangle seen from both sides (a raised hand; k: how light it is). From a, w wide, to b.
function leaf(a, b, w, k, side, tint, F) { const p = [add(a, side, -w), add(a, side, w), b], n = unit(cross(add(p[1], p[0], -1), add(p[2], p[0], -1))), m = { p: [...p, ...p].flat(), n: [n, n, n, mul3(n, -1), mul3(n, -1), mul3(n, -1)].flat(), uv: new Array(12).fill(0), c: [], i: [0, 1, 2, 3, 5, 4] }; for (let v = 0; v < 6; v++) m.c.push(...mul3(IVORY, .8 * k), 0); return m; }

/* ---------------------------------------------------------------- a kneeler */
// From units to metres, the texture laid on in metres too (`fine` times finer than on a wall).
// (kit's boxUV goes by the corners' normals; these come from the fine form and may differ from a coarse face, which would smear it)
function metres(m, k = K, fine = 1) {
  m = put(m, { scale: k }); const o = { p: [], n: [], uv: [], c: m.c ? [] : undefined, i: [] }, made = new Map();
  for (let t = 0; t < m.i.length; t += 3) {
    const P = [0, 1, 2].map(q => m.p.slice(m.i[t + q] * 3, m.i[t + q] * 3 + 3)), g = cross(add(P[1], P[0], -1), add(P[2], P[0], -1)), a = g.map(Math.abs), ax = a[1] > a[0] && a[1] > a[2] ? 1 : a[0] > a[2] ? 0 : 2, w = Math.sign(g[ax]) || 1;
    for (let q = 0; q < 3; q++) { const v = m.i[t + q], id = (v * 3 + ax) * 2 + (w > 0 ? 1 : 0), p = P[q]; let j = made.get(id); if (j === undefined) { made.set(id, j = o.p.length / 3); o.p.push(...p); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(...(ax === 1 ? [p[0], -p[2] * w] : ax === 0 ? [-p[2] * w, p[1]] : [p[0] * w, p[1]]).map(u => u * fine)); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); } o.i.push(j); }
  }
  return o;
}
// The linen's own brown taken out of it: bleached by salt.
const bleached = m => ({ ...m, c: m.c.map((v, i) => i % 4 === 3 ? v : v * [1.6, 1.76, 2.15][i % 4]) });
// One or several people, each [pose, at, yaw, pitch, roll], as one piece of salt. The first of them says how it is finished:
//   count, second, third     triangles of the three levels           cage     the lattice they are cut from
//   net(r), leaves(r)        a net laid by hand for the third level  mound    a field of drifted salt round them
function people(list, more = {}) {
  const o = { ...list[0][0], ...more }, cage = o.cage || CAGE, who = list.map(([p, at = [0, 0, 0], yaw = 0, pitch = 0, roll = 0]) => { const r = robe(p), own = p.more ? p.more(r) : null, lost = p.lost ? p.lost(r) : null; return { p, r, own, lost, at, turn: [pitch, yaw, roll], still: !at[0] && !at[1] && !at[2] && !yaw && !pitch && !roll, yaw, pitch, roll }; });
  const top = o.crust ?? 13, cr = crust(top, o.amp ?? 1.1, o.seed + 40), bodies = who.map(w => { const f = (x, y, z) => { let d = w.r.L(x, y, z); if (w.own) d = Math.min(d, w.own(x, y, z)); return w.lost && d > -3 ? Math.max(d, -w.lost(x, y, z)) : d; }; return w.still ? f : S.move(f, w.at, w.yaw, w.pitch, w.roll); });
  // (a crust would close the edges where somebody is eaten away, so there it is laid on before)
  const form = (x, y, z) => { let d = 1e9; for (const f of bodies) { const v = f(x, y, z); if (v < d) d = v; } if (o.mound) { const m = o.mound(x, y, z), k = o.soft ?? 3, h = clamp(.5 + .5 * (m - d) / k); d = lerp(m, d, h) - k * h * (1 - h); } if (d > 6 || d < -2.5) return o.shut ? Math.max(d, o.shut(x, y, z)) : d; const c = cr(x, y, z); d -= who[0].lost && who.length === 1 ? Math.min(c, Math.max(0, who[0].lost(x, y, z) + .4)) : c; if (o.shut) d = Math.max(d, o.shut(x, y, z)); return d + fbm(x / 3, y / 4, z / 3, o.seed + 9, 2) * .18; }, F = lattice(form, ...cage);
  const tint = stain(o.seed, top), main = paint(weld(carve(F, cage[0], cage[1], cage[2], 0, { floor: true })), F, tint), n = l => l.reduce((a, m) => a + m.i.length / 3, 0), at = { scale: K }, near = who.length > 1 ? who.map(w => [place(w.at, w.yaw, w.pitch, w.roll)(...w.p.head[0]), 9, 1.7]) : o.near || [o.head[0], 11, 2.2], nearer = k => Array.isArray(near[0][0]) ? near.map(q => [q[0], q[1], q[2] * k]) : [near[0], near[1], near[2] * k];
  const extra = who.flatMap(w => (w.p.extra ? w.p.extra(w.r) : []).map(e => lod => { const m = e(lod); return m && !w.still ? { ...put(m, { at: w.at, rot: w.turn }), salt: m.salt, bone: m.bone } : m; })); if (o.things) extra.push(...o.things(F));
  extra.push(lod => lod ? null : icicles(...drips(main, o.drips ?? 8, o.seed + 60, o.drip && o.drip(who[0].r)), ...sprouts(main, o.sprouts ?? 6, o.seed + 61)));
  const small = lod => extra.map(e => e(lod)).filter(Boolean).map(m => Object.assign(paint(m, F, m.salt ? (x, y, z, nx, ny, nz, open) => mul3(SALT, lerp(.62, 1, open)) : tint), { salt: m.salt, bone: m.bone }));
  const faces = who.filter(w => !w.p.headless && (w.p.face || w.p.skull)).map(w => { const f = w.p.skull ? headField(w.p) : faceField(w.p), g = S.move(S.move(f, ...w.p.head), w.at, w.yaw, w.pitch, w.roll); return { m: paint(put(face(w.p), { at: w.at, rot: w.turn }), S.union(F, g), tint, w.p.skull ? 1.06 : .9), count: w.p.skull || w.p.face, bare: w.p.skull }; });
  // eyes that are still there
  const eyes = (s, lod) => { for (const w of who) if (w.p.eyes) for (const q of [-1, 1]) { const h = w.p.head, e = lathe(lod ? [[.56, 0], [0, .42]] : [[.56, -.1], [.4, .3], [0, .44]], lod ? 4 : 6, { squash: .74 }), d = lathe([[.3, .4], [0, .47]], lod ? 4 : 6, { squash: .95 }); for (const [m, tint] of [[e, [1.12, 1.06, .96]], [d, [.05, .04, .04]]]) s.add(put(put(put(m, { rot: [PI / 2, 0, 0] }), { at: [q * 1.35, .24, 2.72] }), { at: h[0], rot: [h[2], h[1], h[3]] }), 'bone', { ...at, tint }); } };
  // linen where the salt has not reached it, salt below; hands and faces are of a paler, veined stone
  const line = crustTop(top, o.seed + 40), clothe = (s, m) => { const a = [], c = []; for (let t = 0; t < m.i.length; t += 3) { const [x, y, z] = [0, 1, 2].map(k => (m.p[m.i[t] * 3 + k] + m.p[m.i[t + 1] * 3 + k] + m.p[m.i[t + 2] * 3 + k]) / 3), up = (m.n[m.i[t] * 3 + 1] + m.n[m.i[t + 1] * 3 + 1] + m.n[m.i[t + 2] * 3 + 1]) / 3; (y < line(x, z) - .4 || o.mound && o.mound(x, y, z) < 1.2 && (y < 16 || up > .5) ? a : c).push(m.i[t], m.i[t + 1], m.i[t + 2]); } if (a.length) s.add(metres(compact({ ...m, i: a }), K, 3), 'salt'); if (c.length) s.add(metres(bleached(compact({ ...m, i: c }))), 'cloth'); };
  const little = (s, m) => s.add(metres(m, K, 2), m.salt ? 'salt' : m.bone ? 'bone' : 'marble');
  const small0 = small(0), small1 = small(1), s0 = new Shape(), s1 = new Shape(), s2 = new Shape(), count = o.count || 870, second = o.second || 218, third = o.third || 40, low = f => f.bare ? 34 : 18, b = cage[1][1] / 52;
  clothe(s0, reduce(main, count - n(small0) - faces.reduce((a, f) => a + f.count, 0), { near })); for (const m of small0) little(s0, m); for (const f of faces) little(s0, reduce(f.m, f.count, { wn: .5, wc: .6 })); eyes(s0, 0); if (o.dress0) o.dress0(s0, 0, F);
  const mid = fit(weld(reduce(main, second - n(small1) - faces.reduce((a, f) => a + low(f), 0), { wn: .2, wc: .4, near: nearer(1.1) })), main, { R: 60, rounds: 5, step: 1.1, size: b });
  clothe(s1, borrow(mid, main, 1.3)); for (const m of small1) little(s1, m); for (const f of faces) little(s1, reduce(f.m, low(f))); eyes(s1, 1); if (o.dress0) o.dress0(s1, 1, F);
  const leaves = (o.leaves ? o.leaves(who[0].r) : []).map(([a, b, w, k = 1, side = [1, 0, 0]]) => leaf(a, b, w, k, side, tint, F)), whole = joined(main, ...(leaves.length ? [] : small0), ...faces.map(f => f.m)), most = third - 2 * leaves.length;
  const nets = (o.net || o.rings ? [headed(o.net ? o.net(who[0].r) : rings(whole, o.headless ? null : o.head[0], o.rings), whole, o.head)] : [[.05, 1.5], [.02, 1.15], [.02, .8]].map(([wn, k]) => weld(reduce(main, most, { wn, wc: .1, near: nearer(k) })))).map(m => fit(m, whole, m.hold ? { R: 54, size: b, rounds: 40, step: 1.8, tie: .15 } : { size: b })), net = nets.sort((a, b) => a.error[1] - b.error[1])[0]; console.log('  second off by', mid.error.join(' -> '), '% third', nets.map(m => m.error.join(' -> ')).join(' or '), '%');
  clothe(s2, borrow(net, whole, 3.4 * b)); for (const l of leaves) little(s2, l); if (o.dress0) o.dress0(s2, 2, F); return [s0, s1, s2];
}
// The net of one who kneels closed in his mantle, laid round the fine figure itself: rings at the heights `ys` (the ground, the
// line of the salt, the elbows, the shoulders) of `ns` corners each, and a head of eight triangles that stays a head.
function rings(fine, H, { ys = [0, 10, 23, 36], ns = [5, 5, 5, 4], r = 4.3 } = {}) {
  const m = { p: [], i: [], hold: [] }, V = p => m.p.push(...p) / 3 - 1, p = fine.p, turn = 2 * PI;
  const ring = (y, k) => {
    const s = []; for (let v = 0; v < p.length; v += 3) if (Math.abs(p[v + 1] - y) < (y ? 1.6 : 1) && !(H && hyp(p[v] - H[0], p[v + 1] - H[1], p[v + 2] - H[2]) < 6)) s.push([p[v], p[v + 2]]);
    const mid = q => { let a = 1e9, b = -1e9; for (const w of s) { a = Math.min(a, w[q]); b = Math.max(b, w[q]); } return (a + b) / 2; }, c = [mid(0), mid(1)];
    return Array.from({ length: k }, (_, j) => { const a = j / k * turn, d = [Math.sin(a), Math.cos(a)]; let far = 0; for (const q of s) { const u = [q[0] - c[0], q[1] - c[1]], l = hyp(...u); if (l && (u[0] * d[0] + u[1] * d[1]) / l > .93) far = Math.max(far, l); } return { v: V([c[0] + d[0] * far, y, c[1] + d[1] * far]), a }; });
  };
  const stitch = (A, B) => { const at = (R, q) => R[q % R.length].a + (q >= R.length ? turn : 0), nth = (R, q) => R[q % R.length].v; for (let i = 0, j = 0; i < A.length || j < B.length;) if (j >= B.length || i < A.length && at(A, i + 1) <= at(B, j + 1)) { m.i.push(nth(A, i), nth(A, i + 1), nth(B, j)); i++; } else { m.i.push(nth(A, i), nth(B, j + 1), nth(B, j)); j++; } };
  const R = ys.map((y, k) => ring(y, ns[k])), T = R[R.length - 1]; for (let k = 0; k + 1 < R.length; k++) stitch(R[k], R[k + 1]); for (let k = 1; k + 1 < T.length; k++) m.i.push(T[0].v, T[k].v, T[k + 1].v);
  if (H) { const h = [0, 1, 2, 3].map(k => V([H[0] + Math.sin(k * PI / 2) * r, H[1] - .9, H[2] + Math.cos(k * PI / 2) * r * 1.15])), t = V([H[0], H[1] + 5, H[2]]), f = V([H[0] * .7, H[1] - 8, H[2] * .7]); m.head = [...h, t, f]; for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; m.i.push(h[k], h[q], t, h[q], h[k], f); } }
  return m;
}
// The head of a net, measured off the fine figure (its hood too): widest at the brow, blunt on top, narrow where it goes into
// the shoulders. It stays as it is laid: a fit of the whole would give it away for a better fold elsewhere.
function headed(m, fine, [at]) {
  if (!m.head) return m; const wide = [0, 0, 0, 0], ways = [[0, 1], [1, 0], [0, -1], [-1, 0]]; let top = 3.6;
  for (let v = 0; v < fine.p.length; v += 3) { const x = fine.p[v] - at[0], y = fine.p[v + 1] - at[1], z = fine.p[v + 2] - at[2], l = hyp(x, z); if (l < 3 && y < 7.4) top = Math.max(top, y); if (Math.abs(y - .6) < 1.6 && l < 8) ways.forEach(([a, b], k) => { if (x * a + z * b > .93 * l) wide[k] = Math.max(wide[k], x * a + z * b); }); }
  [...ways.map(([a, b], k) => { const w = clamp(wide[k], 3.4, 6.2) * 1.14; return [a * w, .4, b * w]; }), [0, top + .5, 0], [0, -11, -1]].forEach((q, k) => { for (let c = 0; c < 3; c++) m.p[m.head[k] * 3 + c] = at[c] + q[c]; }); m.hold.push(...m.head); return m;
}

// The net of a kneeling one: a skirt of five corners, a waist and shoulders of four, a head of six, and an arm of six triangles
// where it stands clear of the body. Only roughly right: fit() pulls it into place.
function net(b, { skirt, waist, arms = [], head = true } = {}) {
  const m = { p: [], i: [], hold: [] }, V = (...p) => m.p.push(...p) / 3 - 1, { o } = b;
  const a = skirt.map(p => V(p[0], 0, p[1])), w = waist.map(p => V(...p)), { on, H } = b.b, s = [on(o.neck, -9, -3, 0), on(o.neck, 0, -2, 4), on(o.neck, 9, -3, 0), on(o.neck, 0, -1.5, -5)].map(p => V(...p));
  // (skirt: left front, right front, right back, back, left back; the rings of four: left, front, right, back)
  m.i.push(a[0], a[1], w[1], a[1], a[2], w[2], a[1], w[2], w[1], a[2], a[3], w[3], a[2], w[3], w[2], a[3], a[4], w[3], a[4], w[0], w[3], a[4], a[0], w[0], a[0], w[1], w[0]);
  for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; m.i.push(w[k], w[q], s[k], w[q], s[q], s[k]); } m.i.push(s[0], s[1], s[2], s[0], s[2], s[3]);
  if (head) { const h = [H(-3.6, -1, -.6), H(0, -1.5, 4), H(3.6, -1, -.6), H(0, -1.5, -5)].map(p => V(...p)), t = V(...H(0, 5.6, -.4)), f = V(...mix3(H(0, -6, 0), o.chest, .4)); m.head = [h[1], h[2], h[3], h[0], t, f]; for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; m.i.push(h[k], h[q], t, h[q], h[k], f); } }
  for (const [p, q, e, r] of arms) { const d = unit(add(e || q, p, -1)), u = unit(cross(d, [0, 0, 1])), v = cross(d, u), P = V(...mix3(p, o.chest, .35)), E = e && V(...e), c = [0, 1, 2].map(k => V(...add(add(q, u, Math.cos(k * 2.094) * r), v, Math.sin(k * 2.094) * r))); m.hold.push(P); for (let k = 0; k < 3; k++) { const g = c[(k + 1) % 3]; if (e) m.i.push(c[k], g, E); m.i.push(g, c[k], P); } if (!e) m.i.push(...c);   // (no e: a wide sleeve, open before)
  }
  return m;
}

// A forearm out of its sleeve, or bare: from the elbow's side `k` of the way to the wrist.
const arm = (o, i, k = .3, r = 1.45) => lod => { const [, e, w] = o.arms[i], d = unit(add(w, e, -1)); return { ...spike([[...mix3(e, w, k), r], [...w, r * .78], [...add(w, d, 2.6), 0]], lod ? 3 : 5), c: [] }; };
// The same from the shoulder on, for sleeves that have slid down.
const reach = (o, i, r = 1.5) => lod => { const [s, e, w] = o.arms[i], d = unit(add(w, e, -1)); return { ...spike([[...mix3(s, e, .25), r * 1.1], [...e, r], [...w, r * .78], [...add(w, d, 2.6), 0]], lod ? 3 : 5), c: [] }; };
const both = (...l) => l.map(p => p.map(v => v)).concat(l.map(p => [-p[0], ...p.slice(1)])), left = p => [-p[0], ...p.slice(1)];
const pair = (...p) => [p.map(left), p];
const KNEES = { knees: [[-4.6, 3, 2.4], [4.8, 3, 3]], ankles: [[-4.2, 2.4, -14.5], [4.4, 2.4, -14]], toes: [[-4.8, 1.3, -23], [4.9, 1.3, -22.6]] };
const SKIRT = [ring([0, 19, 7.4], [0, 18, -7.4], 8.6), ring([0, 8, 8.6], [0, 8.6, -9.4], 9.6), ring([0, 1.4, 10.6], [0, 4.6, -15], 11), ring([0, .5, 14], [0, .8, -21.5], 14)];
const POSE = {
  // upright, both hands open to the sky
  a: { seed: 3, hip: [0, 19.5, -.6], chest: [0, 32, -.8], neck: [.2, 41, -1.4], head: [[.3, 47.2, .2], 0, -.2, .06], ...KNEES, lower: SKIRT, face: 110, mouth: .7,
    arms: [[[-7.6, 39.4, -1.6], [-11.4, 28.6, 3], [-14, 37.4, 9]], [[7.8, 39.6, -1.4], [11.6, 29.6, 3.6], [14.6, 39.6, 8.6]]], sleeves: [[.7, 5], [.62, 5]],
    extra: r => [arm(r.o, 0), arm(r.o, 1), lod => hand(r.o.arms[0][2], [-.3, .92, .1], [.1, -.05, 1], { left: 1, lod }), lod => hand(r.o.arms[1][2], [.35, .9, .16], [-.15, 0, 1], { left: -1, lod, curl: [.5, .2, .35, .7] }),
      lod => lod ? null : icicles(needle(r.b.H(0, -5.6, 3.4), 3.4, .42), needle(r.b.H(.9, -5.4, 3.2), 1.8), needle([-15, 32, 7.8], 3.6, .4), needle([-13.4, 30, 7], 2.4), needle([15.4, 33.4, 7], 3, .4), needle([13.8, 31, 6], 4.2, .4))],
    net: r => net(r, { skirt: [[-9, 12], [9, 12], [14, -8], [0, -22], [-14, -8]], waist: [[-7, 20, 0], [0, 19, 7], [7, 20, 0], [0, 19, -7]], arms: [[[-6, 37, 0], [-13.6, 32, 6], null, 6.4], [[6, 38, 0], [14, 33, 6], null, 6.4]] }), leaves: r => [[[-12.6, 29, 6.4], [-16.6, 47.5, 9.4], 1.8], [[12.8, 31, 6.2], [17.8, 49.5, 9.6], 1.8]] },
  // forehead to the ground, arms stretched out before it
  b: { seed: 11, hip: [0, 11, -17], chest: [0, 13, -3], neck: [0, 9.6, 5.6], head: [[.4, 5, 10], .06, 1.72, .08], knees: [[-5.4, 3, -2], [5.2, 3, -1.4]], ankles: [[-4.4, 2.2, -19.5], [4.6, 2.2, -19]], toes: [[-5, 1.2, -28], [5.2, 1.2, -27.6]], crust: 7,
    arms: [[[-7.6, 9.4, 5], [-11, 3, 14], [-8.4, 1.6, 23.4]], [[7.6, 9, 5.4], [11.6, 3, 13], [10.4, 1.6, 22.8]]], sleeves: [[.6, 3.6], [.7, 3.8]], near: [[0, 6, 8], 14, 1.3], count: 780,
    lower: [ring([0, 5.4, -6], [0, 17.4, -20.5], 9), ring([0, 1.6, -2], [0, 9, -27], 10.6), ring([0, .6, 0], [0, .6, -31], 13.6)],
    extra: r => [arm(r.o, 0, .4, 1.4), arm(r.o, 1, .4, 1.4), lod => hand(add(r.o.arms[0][2], [0, 0, 0]), [.12, -.08, 1], [0, -1, 0], { left: 1, lod, curl: [.15, .1, .2, .3], spread: .22 }), lod => hand(r.o.arms[1][2], [-.2, -.05, 1], [0, -1, .1], { left: -1, lod, curl: [.5, .4, .5, .7] })],
     },
  // the hood has fallen back: a bare head thrown up at the sun, the arms hanging, salt running from the fingers to the ground
  c: { seed: 21, bare: true, hip: [0, 19.4, .8], chest: [0, 31.6, 1.4], neck: [0, 40.2, -1.4], head: [[-.2, 45.6, -3.6], .08, -.98, .1], ...KNEES, lower: SKIRT, mouth: 1.15, skull: 190,
    arms: [[[-7.8, 38.6, -1.6], [-10.6, 26.4, -4.4], [-12.4, 16.6, .4]], [[7.8, 38.4, -1.4], [11, 26.2, -3.8], [12.4, 16.4, 1.8]]], sleeves: [[.6, 4], [.66, 4]],
    more: r => S.blend(.9, chain(curve([[0, 38, 3.4, 1], [-4.6, 40, .8, 1.5], [-6, 40.2, -3.6, 2.1], [-3.4, 38.4, -8, 2.5], [.6, 37, -9.4, 2.6], [4.2, 38.8, -7.4, 2.4], [6, 40.2, -3, 1.9], [4.4, 40, .8, 1.4], [0, 38, 3.4, 1]], 3)), chain(curve([[-4, 38, -7.6, 1.5], [-1.4, 34.6, -9.6, 2], [2, 33.6, -9.2, 1.7], [4.4, 37.4, -7, 1.3]], 3))),
    extra: r => [arm(r.o, 0), arm(r.o, 1), lod => hand(r.o.arms[0][2], [-.12, -1, .12], [.5, 0, 1], { left: -1, lod, curl: [.2, .35, .3, .5] }), lod => hand(r.o.arms[1][2], [.1, -1, .2], [-.4, 0, 1], { left: 1, lod, curl: [.5, .3, .4, .3] }),
      lod => lod ? null : icicles(needle([-13.6, 9, 1.6], 7, .4, -.4), needle([-12.4, 9.4, 2.2], 4.4, .34), needle([13, 9, 3.6], 7.4, .42, .3), needle([14.2, 9.6, 3], 3.6, .32), needle([-12, 21, -2], 3, .4), needle([12.4, 20, -1], 4, .4), needle(r.b.H(0, 1, -5.4), 3, .4))],
    net: r => net(r, { skirt: [[-9, 12], [9, 12], [14, -8], [0, -22], [-14, -8]], waist: [[-6, 24, 0], [0, 23, 6], [6, 24, 0], [0, 23, -6]], arms: [[[-8, 38, -2], [-11, 26, -3], [-13, 8, 1.6], 3.4], [[8, 38, -2], [11, 26, -3], [13, 8, 2.6], 3.4]] }) },
  // sagging: it sat back on its heels, then over on one hand
  d: { seed: 33, mantle: true, slit: [.34], hip: [-2, 10.6, -7], chest: [1.6, 21.6, -4.4], neck: [6.4, 28.4, -2], side: [.84, -.54, .06], hipSide: [1, -.06, 0], head: [[9.8, 32.4, .8], .25, .5, -.72], knees: [[-6.6, 3, 9], [5, 3, 10]], ankles: [[-7, 2.2, -8.6], [2.6, 2.2, -8]], toes: [[-8, 1.2, -17], [2.6, 1.2, -17]], face: 70, mouth: .4, crust: 10,
    arms: [[[-.6, 32, -4], [-6.6, 20.6, 1], [-.6, 12.4, 8.6]], [[12.8, 23.8, -1.8], [17.2, 13.2, -.4], [19, 2.8, 2.4]]],
    lower: [ring([0, 10, 12.4], [-2.4, 13, -12.8], 13.6, [1, -.12, 0]), ring([0, 3, 14], [-3, 5.6, -17], 15), ring([0, .5, 17.4], [-3, .6, -24], 17.6)],
    extra: r => [arm(r.o, 1, .55, 1.4), lod => hand(r.o.arms[1][2], [.5, -.12, 1], [0, -1, 0], { left: -1, lod, curl: [.1, .15, .1, .2], spread: .24 }), lod => lod ? null : hand(r.o.arms[0][2], [.6, -.35, .8], [.1, 1, .3], { left: -1, curl: [.8, .7, .8, .9] }), lod => lod ? null : icicles(needle(r.b.H(1, -5.4, 3), 5.4, .45), needle(r.b.H(2.4, -4.8, 3), 3, .36), needle([17.6, 10.4, 1], 4, .4))],
    net: r => net(r, { skirt: [[-13, 14], [13, 14], [18, -5], [-3, -24], [-17, -5]], waist: [[-10, 15, 0], [0, 14, 10], [12, 13, 0], [-2, 15, -11]], arms: [[[12, 24, -2], [18, 13, -1], [21, 0, 5], 3]] }) },
  // both hands over the face
  e: { seed: 47, mantle: true, slit: [.42], hip: [0, 17, -4.8], chest: [0, 28.6, .6], neck: [0, 36, 6], head: [[.2, 39.4, 11.4], .05, .74, -.06], knees: [[-5, 3, 4], [4.8, 3, 4.6]], ankles: [[-4.4, 2.2, -13], [4.4, 2.2, -12.4]], toes: [[-5, 1.2, -21.6], [5, 1.2, -21]], near: [[0, 38, 10], 15, 1.6],
    arms: [[[-7.8, 34.6, 4], [-8.8, 23.4, 10], [-3.8, 32, 15.8]], [[7.8, 34.6, 4], [8.6, 24.4, 10.6], [3.9, 32.6, 15.8]]],
    lower: [ring([0, 14, 12], [0, 17, -11.6], 11.6), ring([0, 5, 12], [0, 8, -13.4], 11.8), ring([0, 1.2, 13], [0, 3.6, -19.4], 12.6), ring([0, .5, 16.4], [0, .6, -25.5], 15.4)],
    extra: r => [arm(r.o, 0, .15), arm(r.o, 1, .15), lod => hand(r.o.arms[0][2], unit(add(r.b.H(-1.4, 3.6, 4.6), r.o.arms[0][2], -1)), [.1, -.05, -1], { left: 1, lod, curl: [.25, .15, .2, .3] }), lod => hand(r.o.arms[1][2], unit(add(r.b.H(1.6, 3.2, 4.8), r.o.arms[1][2], -1)), [-.1, -.05, -1], { left: -1, lod, curl: [.2, .3, .15, .35] }),
      lod => lod ? null : icicles(needle([-3.9, 31, 16.4], 5, .42), needle([4.2, 31.6, 16.4], 3.4, .4), needle([-7.4, 23, 11.4], 4.4, .42), needle([7.4, 24, 11.6], 6, .42))],
    net: r => net(r, { skirt: [[-10, 15], [10, 15], [15, -8], [0, -25], [-15, -8]], waist: [[-10, 18, 2], [0, 18, 13], [10, 18, 2], [0, 18, -11]], arms: [[[-7, 25, 9], [-5, 27, 15], [-1, 40, 15], 3], [[7, 25, 9], [5, 27, 15], [1, 40, 15], 3]] }) },
  // its head is gone, and some of the shoulder with it
  f: { seed: 58, headless: true, mantle: true, slit: [.3], hip: [0, 19, -1], chest: [.2, 31, -1.2], neck: [.4, 40, -1.6], side: [1, .06, 0], head: [[.5, 45, 0], 0, 0, 0], ...KNEES, near: [[1, 38, -1], 13, 1.6], count: 760,
    arms: [[[-7.8, 38, -2], [-10.4, 26.4, 2], [-1.6, 24.4, 8.4]], [[8.2, 39, -2], [10.4, 27, 2.6], [1.8, 25.6, 8.8]]],
    lower: [ring([0, 17, 10], [0, 18.6, -8.4], 10.6), ring([0, 8, 10.4], [0, 8.8, -10.6], 11), ring([0, 1.4, 12], [0, 4.4, -16.6], 11.8), ring([0, .5, 15.4], [0, .6, -23], 14.6)],
    more: () => chain([[.4, 36, -1.6, 3.2], [.5, 42.6, -1.2, 2.7]]), lost: () => (x, y, z) => Math.min(39.2 + (x < 2 ? 0 : (2 - x) * .5) + noise(x / 2.2, 3, z / 2.2, 5) * 1.5 + noise(x / .9, 7, z / .9, 6) * .4 - y, 9),
    extra: () => [lod => lod ? null : icicles(...[[-1.2, 39, -3], [1, 40, -.6], [2.4, 38, -3.4], [-1.6, 39.4, .4], [5.4, 36.6, -1]].map(([x, y, z], i) => shard([x, y, z], unit([(x - .6) * .12, 1, .1 * z]), [3.2, 4.6, 2.4, 2.2, 2.6][i], .55)), needle([-3.4, 24.6, 9.6], 4, .4), needle([2.4, 25, 10], 5.4, .44))],
    rings: { ys: [0, 10, 22, 34] } }
,
  // only its shell of salt stands: whoever was in it has run out at the back
  g: { seed: 63, mantle: true, hollow: true, slit: [.12], hip: [0, 18, -3], chest: [0, 30, -1], neck: [0, 38.6, 1.6], head: [[0, 43.4, 5], -.1, .36, .1], ...KNEES, near: [[0, 34, -4], 18, 1.25], count: 890, drips: 15, sprouts: 6,
    arms: [[[-7.8, 37, 0], [-10.6, 26, 3], [-2, 27, 9.6]], [[7.8, 37, 0], [10.6, 26.6, 3.4], [2, 28, 10]]],
    lower: [ring([0, 17, 11], [0, 18, -10], 11.4), ring([0, 8, 11.4], [0, 8.8, -12], 11.8), ring([0, 1.4, 12.6], [0, 4.4, -18], 12.6), ring([0, .5, 15.8], [0, .6, -24], 15)],
    lost: () => { const e = S.blend(2, S.ellipsoid([7.4, 14, 10], [.8, 24, -13]), S.ellipsoid([5.4, 9, 10], [1.8, 9, -20]), S.ellipsoid([3.4, 6, 6], [-.4, 38, -9])); return (x, y, z) => e(x, y, z) + noise(x / 3.2, y / 3.2, z / 6, 77) * 2.2 + noise(x / 1.1, y / 1.1, z / 3, 78) * .7; },
    drip: () => ({ ok: (x, y, z) => z < 2 && y > 12, apart: 1.5, long: 6.5 }),
    rings: { ns: [5, 5, 4, 4] }, leaves: () => [[[1, 5, -14.6], [1.4, 38, -7.4], 6, .16]] },
  // eaten away behind, down to its ribs
  h: { seed: 71, mantle: true, slit: [.34], hip: [0, 13.4, -6], chest: [0, 25.6, -4.8], neck: [.2, 34.4, -1.8], head: [[.8, 39, 3], -.2, .56, .16], knees: [[-5.4, 3, 8], [5.2, 3, 8.6]], ankles: [[-4.4, 2.2, -9.4], [4.6, 2.2, -9]], toes: [[-5, 1.2, -18], [5.2, 1.2, -17.6]], face: 50, count: 890, drips: 9, sprouts: 5,
    arms: [[[-7.8, 32.8, -3], [-10.4, 21.4, 1], [-3, 14, 9.6]], [[7.8, 32.6, -2.8], [10.6, 21, 1.4], [3.4, 13.4, 10]]],
    lower: [ring([0, 13, 11.6], [0, 15, -13], 12), ring([0, 4, 13.6], [0, 7, -15.6], 13), ring([0, .8, 15], [0, 2.4, -19.4], 14), ring([0, .5, 17], [0, .6, -24.4], 16)],
    lost: () => { const e = S.blend(2, S.ellipsoid([8.6, 10.4, 9], [4.6, 24, -11.4]), S.ellipsoid([5, 7, 8], [1.4, 15.4, -14])); return (x, y, z) => e(x, y, z) + noise(x / 3, y / 3, z / 5, 81) * 1.8 + noise(x / 1.1, y / 1.1, z / 3, 82) * .6; }, drip: () => ({ ok: (x, y, z) => z < -2 && y > 12, apart: 1.6, long: 5 }),
    extra: r => {
      const { on } = r.b, o = r.o, back = k => { const c = k < 0 ? mix3(o.chest, o.hip, -k) : mix3(o.chest, o.neck, k); return on(c, 0, 0, -4.7 + Math.abs(k) * .5); }, rib = (k, q, far) => { const c = k < 0 ? mix3(o.chest, o.hip, -k * .8) : mix3(o.chest, o.neck, k), w = 7.1 - Math.max(0, k) * 2.4 - Math.max(0, -k - .4) * 1.4, pts = []; for (let i = 0; i <= 4; i++) { const a = i / 4 * far; pts.push([...on(c, q * Math.sin(a) * w, 1.4 - 3.6 * (a / 1.9), .2 - Math.cos(a) * 5.4), .62 - i * .04]); } return pts; };
      const bones = lod => { const l = [tube(Array.from({ length: lod ? 5 : 13 }, (_, i) => { const n = lod ? 4 : 12; return [...back(-1 + i / n * 1.9), lod ? 1 : i & 1 ? .72 : 1.18]; }), lod ? 3 : 4, { cap: false })]; const n = lod ? 3 : 7; for (let i = 0; i < n; i++) { const k = lerp(-.62, .72, i / (n - 1)); l.push(tube(rib(k, 1, i === 1 && !lod ? 1 : 1.9).filter((_, j) => !lod || j % 2 === 0), 3, { cap: false })); if (!lod && i < 6) l.push(tube(rib(k, -1, 1.1).filter((_, j) => j < 3), 3, { cap: false })); } return { ...joined(...l.map(m => ({ ...m, c: [] }))), bone: true }; };
      return [bones];
    }, near: [[3, 28, -7], 15, 1.7], rings: { ns: [5, 5, 4, 4] }, leaves: () => [[[4, 14, -12.2], [3.4, 34, -6.8], 4.4, .34]] }
};
// The ninth: it kneels as they do, but it has turned its head and looks back at who is coming. Its eyes are still there.
const AWAKE = { ...POSE.c, seed: 91, chest: [0, 32, -.6], neck: [.2, 40.6, -1.2], side: [.84, 0, -.54], head: [[-.2, 46, -1.4], 2.86, .06, -.16], mouth: .2, skull: 230, eyes: true, count: 850, second: 204, drips: 5, sprouts: 5, near: [[-.2, 44, -2], 12, 1.7],
  arms: [[[-6.6, 38.6, 3], [-9, 26.8, 7.6], [-2.4, 27.4, 13.4]], [[6.8, 38.8, -5.4], [10.8, 27.2, -2.6], [7, 24.6, 8.4]]], sleeves: [[.8, 3.8], [.8, 3.8]], extra: r => [lod => hand(r.o.arms[0][2], [.8, .5, .2], [0, .4, -1], { left: -1, lod }), lod => hand(r.o.arms[1][2], [-.7, .5, .6], [0, .5, -1], { left: 1, lod })],
  net: r => net(r, { skirt: [[-9, 12], [9, 12], [14, -8], [0, -22], [-14, -8]], waist: [[-6, 24, 0], [0, 23, 6], [6, 24, 0], [0, 23, -6]], arms: [[[-7, 37, 4], [-9, 28, 8], [0, 30, 14], 3], [[8, 37, -5], [11, 27, -2], [4, 26, 10], 3]] }) };

/* ---------------------------------------------------------------- the dead who did not kneel */
const STAND = { knees: [[-4, 20.5, .8], [4.2, 20.5, 2.2]], ankles: [[-4.4, 3, -1.4], [4.8, 3, .4]], toes: [[-5.4, 1.3, 4.6], [6, 1.3, 6.4]] };
const FALL = [ring([0, 38, 7.6], [0, 38, -7.4], 9.6), ring([0, 20, 8.4], [0, 20, -7.8], 10), ring([0, 6, 9.4], [0, 6, -8.8], 11), ring([0, .5, 13], [0, .5, -14], 14)], TALL = [[-26, 0, -26], [26, 78, 28], .5];
const DEAD = {
  // a sentry asleep on his spear: the pole takes his weight, his brow rests on his hands
  sentry: { seed: 101, mantle: true, slit: [.3], hip: [0, 38.4, -2], chest: [.4, 50.4, .4], neck: [.8, 59, 4], side: [1, -.1, .06], head: [[1.4, 63.6, 7.6], .1, .62, -.14], ...STAND, lower: FALL, face: 110, mouth: .3, cage: TALL, near: [[1, 61, 6], 13, 1.8], crust: 17, count: 1500, second: 380, third: 40, drips: 12, sprouts: 8,
    arms: [[[-7.4, 58, 1.6], [-9.6, 46.6, 6.4], [.4, 54.8, 13]], [[8.4, 56.6, 2], [10, 45.4, 7], [2.6, 50.8, 13.6]]],
    extra: r => [lod => hand([.2, 54.8, 12.4], [.9, .25, .35], [-.1, .2, 1], { left: -1, lod, curl: [1.1, 1.2, 1.15, 1.3], spread: .05 }), lod => hand([3.8, 50.6, 13], [-.95, .15, .2], [.1, .1, 1], { left: 1, lod, curl: [1.2, 1.1, 1.2, 1.3], spread: .05 })],
    dress0(s, lod) { const at = { scale: K }, pole = [[4, -2, 15.4], [1.4, 56, 15.2], [-.4, 98, 14.6]]; s.add(tube(pole.map(p => [...p, .62]), lod > 1 ? 3 : 5, { cap: false }), 'planks', { ...at, tint: (x, y) => mul3([1.05, 1, .9], .8 + .3 * noise(x, y * 8, 1, 3)) });
      if (lod < 2) s.add(put(lathe([[0, 0], [.7, .5], [.9, 3], [1.9, 5], [1.5, 8], [0, 14]], 4, { squash: .3 }), { at: [-.4, 96, 14.6], rot: [-.01, 0, .04] }), 'verdigris', at); s.add(spike([[3.8, 2, 15.4, 2.6], [3.6, 8, 15.4, 1.1], [3.2, 17, 15.4, 0]], lod ? 3 : 6), 'salt', { ...at, tint: SALT }); } },
  // an old man on a block, his beard run out in needles
  seated: { seed: 113, bare: true, hip: [0, 22, -6.4], chest: [0, 33, -4.6], neck: [0, 41, -.6], head: [[.2, 45.6, 3.4], .12, .42, .06], knees: [[-6, 20.4, 9.6], [6.6, 20.8, 9]], ankles: [[-5.6, 3, 8.4], [6.4, 3, 6.6]], toes: [[-6.4, 1.3, 15], [8, 1.3, 13]], skull: 200, mouth: .35, cage: [[-25, 0, -26], [25, 62, 31], .5], count: 1300, second: 340, third: 64, crust: 11, drips: 14, near: [[0, 43, 2], 12, 1.8],
    arms: [[[-7.6, 39, -2.4], [-10.6, 28, .6], [-6.6, 24, 11]], [[7.6, 39, -2.4], [11, 28.4, .4], [7.6, 24.6, 11]]], sleeves: [[.75, 3.8], [.8, 3.8]],
    lower: [ring([0, 24, 6], [0, 22, -13.4], 10), ring([0, 18, 15.6], [0, 14, -14.6], 12.4), ring([0, 6, 15.4], [0, 5, -15.4], 12.8), ring([0, 1, 18], [0, 1, -17.6], 14)],
    more: r => S.blend(.9, chain(curve([[0, 38.6, 3.6, 1], [-4.8, 40.6, 1, 1.5], [-6, 41, -3, 2], [-3.4, 39.6, -7, 2.4], [.6, 38.6, -8, 2.5], [4.2, 39.8, -6.4, 2.3], [6, 41, -2.4, 1.8], [4.6, 40.6, 1, 1.4], [0, 38.6, 3.6, 1]], 3)), S.rough(S.box([13.4, 8, 10], [0, 7, -8.4], 1), .8, 5, 4), chain([[...r.b.H(0, -4.4, 2.4), 2], [...r.b.H(0, -9, 3.4), 1.6], [...add(r.b.H(0, -9, 3.4), [0, -6, .4]), .4]])),
    drip: r => ({ ok: (x, y, z) => y > 16 && z > -4, apart: 1.6, long: 5.4 }),
    extra: r => [lod => hand(r.o.arms[0][2], [.1, -.5, .8], [0, -1, -.4], { left: 1, lod, curl: [.7, .5, .6, .8] }), lod => hand(r.o.arms[1][2], [-.2, -.7, .7], [0, -1, -.4], { left: -1, lod, curl: [.4, .5, .7, .6] }), arm(EX_ARM.seated, 0, .6, 1.4), arm(EX_ARM.seated, 1, .6, 1.4),
      lod => lod ? null : icicles(...[-1.4, -.6, .2, 1, 1.7].map((x, i) => needle(add(r.b.H(x, -7 - (i % 2) * 1.4, 3.4), [0, 0, 0]), [6, 9.4, 11, 7.6, 5][i], .5)))] },
  // it crawled away from the sun, toward the stair, and nearly reached it
  crawl: { seed: 127, hip: [0, 6.6, -14], chest: [.4, 9, 1], neck: [1, 11.4, 9], head: [[1.6, 14, 13.6], -.12, -.12, .1], side: [1, .08, 0], knees: [[-5.4, 3, -31], [8.6, 3.2, -25]], ankles: [[-5, 2, -47], [7, 2.2, -41]], toes: [[-6, 1.4, -54], [7.4, 1.4, -48.6]], face: 130, mouth: .95, crust: 5, amp: .9, cage: [[-24, 0, -62], [24, 30, 40], .5], count: 1300, second: 330, third: 40, near: [[1.4, 12, 14], 13, 1.8], drips: 7, sprouts: 10,
    arms: [[[-7, 10, 8], [-13, 3.4, 11.6], [-9.6, 1.8, 21]], [[8.4, 11.4, 8.4], [10.4, 5.6, 19.4], [7.4, 4.4, 29.6]]], sleeves: [[.62, 3.4], [.5, 3.6]],
    lower: [ring([0, 1.2, -16], [0, 12.4, -20], 9.4), ring([0, .6, -30], [0, 7.4, -32], 11.4), ring([0, .5, -46], [0, 3.6, -45], 12.4), ring([0, .5, -56], [0, 1, -56], 14)],
    extra: r => [arm(r.o, 0, .4, 1.4), arm(r.o, 1, .3, 1.4), lod => hand(r.o.arms[0][2], [.24, -.06, 1], [0, -1, 0], { left: 1, lod, curl: [.6, .5, .6, .8], spread: .24 }), lod => hand(r.o.arms[1][2], [-.12, .16, 1], [0, -1, .1], { left: -1, lod, curl: [.15, .3, .4, .6], spread: .26 })] },
  // stooped, a pole in either hand
  porter: { seed: 173, hip: [0, 37, -3], chest: [0, 48, 1.8], neck: [0, 55.8, 6.6], head: [[.4, 59.8, 11], .1, .72, .08], ...STAND, lower: FALL, face: 70, mouth: .5, cage: TALL, arms: [[[-7.8, 54, 3.6], [-10.8, 43, .4], [-11, 34, 1]], [[7.8, 54, 3.6], [10.8, 43, .4], [11, 34, 1]]], sleeves: [[.5, 4], [.55, 4]],
    extra: r => [arm(r.o, 0, .3, 1.5), arm(r.o, 1, .3, 1.5), lod => hand([-11.6, 34.4, 1], [.1, -1, .05], [1, 0, 0], { left: -1, lod, curl: [1.2, 1.25, 1.2, 1.3], spread: .04 }), lod => hand([11.6, 34.4, 1], [-.1, -1, .05], [-1, 0, 0], { left: 1, lod, curl: [1.2, 1.25, 1.2, 1.3], spread: .04 })] },
  // pressed to a door, the arms up on it
  door_a: { seed: 131, hip: [0, 37, 0], chest: [.6, 49.4, 2.4], neck: [.4, 58, 4.4], head: [[-1, 63.4, 6.6], .9, -.05, -.12], ...STAND, lower: FALL, arms: [[[-7.4, 56.6, 4.4], [-10, 63, 11], [-8, 74, 12.6]], [[8, 56, 4.6], [12.4, 61, 11], [13, 71.4, 12.6]]], sleeves: [[.4, 4.4], [.5, 4.2]], cage: TALL,
    extra: r => [reach(r.o, 0), reach(r.o, 1), lod => hand(r.o.arms[0][2], [.1, 1, .1], [0, 0, 1], { left: 1, lod, spread: .22, curl: [.1, .1, .1, .2] }), lod => hand(r.o.arms[1][2], [-.2, 1, .1], [0, 0, 1], { left: -1, lod, spread: .22, curl: [.5, .6, .4, .5] })] }
};
const EX_ARM = { seated: DEAD.seated };
/* ---------------------------------------------------------------- the statues of the cult */
// Marble that stood six hundred years in the sun and a day in the sea: ivory, brown where water ran, black under its ledges, salt at the foot.
function marbled(seed, foot = 6, s = 1, soot = .5) {
  return (x, y, z, nx, ny, nz, open) => {
    x /= s; y /= s; z /= s; const n = fbm(x / 9, y / 12, z / 9, seed, 3), run = noise(x / 2.4, y / 22, z / 2.4, seed + 5), run2 = noise(x / 1.1, y / 14, z / 1.1, seed + 6), t = smooth(foot * 1.2, foot * .3, y + n * foot * .6);
    let c = mul3([1.02, .99, .92], 1 + n * .12); c = mix3(c, TIDE, clamp(smooth(.05, .6, run + n * .5) * .5 + smooth(.7, .2, open) * .4) * (1 - t)); c = mix3(c, [.2, .19, .19], smooth(.25, .6, run2 + run * .5 - ny * .3) * soot * (1 - t) * smooth(.95, .5, open)); c = mix3(c, SALT, t);
    return mul3(c, lerp(.14, 1.08, Math.pow(open, 1.5)) * lerp(.7, 1, smooth(-.8, .5, ny)));
  };
}
// A field cut out of its lattice and finished in three levels. k: metres a unit; counts: triangles of each; salt: up to where
// (units) the foot is crusted; more: [[lod => mesh or null, layer, tint], ...] in units, laid by hand; near: a lens.
function carved({ field, cage, k = K, counts, layer = 'marble', tint, salt = 0, seed = 1, near = null, more = [], drip = 0, dripOk, rough = .14, hard = 0, saltTo = null }) {
  const F = lattice((x, y, z) => { let d = field(x, y, z); if (d > 6 || d < -2.5) return d; if (salt) d -= crust(salt, .8, seed + 3)(x, y, z); return d + fbm(x / 3, y / 4, z / 3, seed, 3) * rough; }, ...cage), main = paint(weld(carve(F, cage[0], cage[1], cage[2], 0, { floor: true })), F, tint), all = more.map(([f, l, t]) => [f, l, t]);
  if (drip) { const d = icicles(...drips(main, drip, seed + 60, { ok: dripOk, apart: (cage[1][0] - cage[0][0]) / 14, long: (cage[1][1]) / 11 })); all.push([lod => lod ? null : d, 'salt', () => SALT]); }
  const crusted = (s, m) => {                         // what the salt reached is of salt, the rest of its stone
    m = hard ? { ...m, ...normals(m, hard) } : m; const a = [], b = []; for (let t = 0; t < m.i.length; t += 3) { const y = (m.p[m.i[t] * 3 + 1] + m.p[m.i[t + 1] * 3 + 1] + m.p[m.i[t + 2] * 3 + 1]) / 3; ((saltTo ? saltTo(...[0, 1, 2].map(k => (m.p[m.i[t] * 3 + k] + m.p[m.i[t + 1] * 3 + k] + m.p[m.i[t + 2] * 3 + k]) / 3)) < .12 : salt && y < salt * .62) ? a : b).push(m.i[t], m.i[t + 1], m.i[t + 2]); }
    if (a.length) s.add(metres(compact({ ...m, i: a }), k, 1.6), 'salt'); if (b.length) s.add(metres(compact({ ...m, i: b }), k), layer);
  };
  const b = Math.max(cage[1][0] - cage[0][0], cage[1][1], cage[1][2] - cage[0][2]) / 66, out = counts.map((n, lod) => {
    const s = new Shape(); let m = reduce(main, n, { wn: lod ? .15 : .3, wc: lod ? .3 : .5, near: near && lod > 1 ? [near[0], near[1], near[2] * 1.6] : near });     // (far off a head is all there is to a statue)
     if (lod) { const f = fit(weld(m), main, lod > 1 ? { size: b } : { R: 60, rounds: 5, step: 1.1, size: b }); console.log('  level', lod, 'off by', f.error.join(' -> '), '%'); m = borrow(f, main, (lod > 1 ? 3.4 : 1.4) * b); }
    crusted(s, m); for (const [f, l, t] of all) { const q = f(lod); if (q) s.add(metres(paint({ ...q, c: [] }, F, typeof t === 'function' ? t : (x, y, z, nx, ny, nz, open) => mul3(t, lerp(.4, 1.05, open))), k), l); } return s;
  });
  return out;
}
// The same tints for something worked in other units (k of theirs to one of ours).
const scaled = (f, k) => (x, y, z, ...n) => f(x * k, y * k, z * k, ...n);
// Gold leaf half gone from its red clay.
const GILT = (x, y, z, nx, ny, nz, open) => mul3(mix3([1.15, 1.08, .95], [.7, .5, .4], smooth(.1, .5, fbm(x / 5, y / 5, z / 5, 9, 3))), lerp(.35, 1.1, open));
// The plainest sun: a cone too flat to see, a short rim. seg corners.
const coin = (r, seg, deep = .3) => put(lathe([[r, -r * .1], [r, r * .06], [r * .82, r * .12], [0, r * deep]].slice(seg < 8 ? 1 : 0), seg, { hard: 50 }), { rot: [PI / 2, 0, 0] });
// A sun: a shallow boss in a ring, and rays round it (some broken short). In its own plane, looking +z.
function sun(r, lod, { rays = 16, long = .7, seed = 2, broken = .2, deep = .16, ring = 0 } = {}) {
  if (!rays && lod) return { ...coin(r, lod > 1 ? 7 : 12, deep), c: [] };
  const e = r * deep, R = rng(seed), l = [put(lathe(ring ? [[r * ring, -e / 2], [r, -e / 2], [r, e / 2], [r * ring, e / 2], [r * ring, -e / 2]] : [[0, -e * .5], [r, -e * .5], [r, r * deep * .4], [r * .86, r * deep * .5], [r * .8, r * deep * .2], [r * .5, r * deep * .8], [0, r * deep]], [22, 12, 7][lod], { hard: 30 }), { rot: [PI / 2, 0, 0] })];
  const n = lod > 1 ? rays >> 1 : rays; for (let i = 0; i < n; i++) { const a = i / n * 2 * PI, k = (i & 1 && lod < 2 ? .62 : 1) * (R() < broken ? .4 : 1) * long, d = [Math.sin(a), Math.cos(a), 0], s = [Math.cos(a), -Math.sin(a), 0], w = r * .13, P = [add(mul3(d, r * .98), s, -w), add(mul3(d, r * .98), s, w), mul3(d, r * (1 + k))], z = r * deep * .35, m = { p: [], n: [], uv: [], i: [] };
    const top = add(mul3(d, r * 1.02), [0, 0, 1], z), bot = add(mul3(d, r * 1.02), [0, 0, 1], -z); for (const [A, B, C] of [[P[0], P[2], top], [top, P[2], P[1]], [P[2], P[0], bot], [P[1], P[2], bot]]) { const g = unit(cross(add(B, A, -1), add(C, A, -1))), f = (g[2] > 0) === (C === top || A === top) ? 1 : -1; for (const v of f > 0 ? [A, B, C] : [A, C, B]) { m.i.push(m.p.length / 3); m.p.push(...v); m.n.push(...mul3(g, f)); m.uv.push(0, 0); } } l.push(m); }
  return joined(...l.map(m => ({ ...m, c: [] })));
}
// A hand in the round, on its own axes: the wrist at the origin, the fingers toward +y, the palm to +z, the thumb at +x; some eleven units long.
function handField({ curl = [.3, .25, .3, .4], spread = .14, thumb = .6, arm = 6, lost = [] } = {}) {
  const f = [[1.55, 3.4, 5.1], [.52, 3.8, 5.45], [-.52, 3.6, 5.25], [-1.5, 2.8, 4.7]].map(([x, l, y0], i) => { const c = curl[i], s = x * spread; let p = [x * 1.02, y0, 0], a = c * .8; const pts = [[x * .8, 3, -.1, .62], [...p, .62]]; for (const [q, r] of [[.46, .5], [.3, .47], [.24, .34]]) { p = add(p, [s * l * q, Math.cos(a) * l * q, Math.sin(a) * l * q]); pts.push([...p, r]); a += c * 1.15; } return chain(lost.includes(i) ? pts.slice(0, 3) : pts); });
  const knots = [[1.6, 5, -.32], [.55, 5.35, -.4], [-.5, 5.15, -.36], [-1.5, 4.6, -.25]].map(c => S.sphere(.56, c)), palm = S.blend(.8, S.ellipsoid([2.15, 2.9, .85], [0, 3, 0]), S.ellipsoid([1, 1.7, .85], [1.35, 2.3, .45]), S.ellipsoid([.7, 1.8, .75], [-1.45, 2.4, .3]), chain([[0, -arm, 0, 1.55], [0, -1, 0, 1.12], [0, 1, 0, 1.25]]), S.ellipsoid([.4, .4, .4], [-.95, -.5, -.75]));
  const th = chain([[1.3, 1.1, .4, .8], [1.7 + thumb * 1.1, 3, 1, .68], [1.8 + thumb * 1.8, 4.6, 1.5, .55], [1.8 + thumb * 2, 5.5, 1.7, .36]]), cords = [[1.2, 4.9], [.4, 5.2], [-.4, 5], [-1.1, 4.5]].map(([x, y]) => chain([[x * .3, .6, -.95, .16], [x, y, -.62, .26]]));
  return S.blend(.3, palm, th, ...f, ...knots, ...cords);
}
// A mesh laid on other axes: x along X, y along Y, z where it must be (turned over when the hand is the other one).
function basis(m, at, X, Y) { Y = unit(Y); X = unit(add(X, Y, -dot(X, Y))); let Z = cross(X, Y); if (Z[1] < 0) Z = mul3(Z, -1); const f = l => { const o = []; for (let v = 0; v < l.length; v += 3) o.push(...add(add(mul3(X, l[v]), Y, l[v + 1]), Z, l[v + 2])); return o; }, p = f(m.p); for (let v = 0; v < p.length; v++) p[v] += at[v % 3]; return outward({ ...m, p, n: f(m.n), i: m.i.slice() }); }
// A still face, eyes shut, as the carvers of kings made them; a man of ten units from chin to crown.
const calm = S.carve(.14, S.blend(.26,
  S.carve(.55, S.blend(.8, S.ellipsoid([3.45, 4.9, 4.3], [0, .7, -.7]), S.ellipsoid([2.5, 3.2, 3], [0, -2.4, .9]), S.ellipsoid([1.05, .85, .9], [0, -4.95, 2.75]), ...two(q => S.ellipsoid([1.3, 1.15, 1.15], [q * 1.95, -1.25, 2.3])), ...two(q => chain([[q * .5, 1.45, 3.5, .42], [q * 1.6, 1.75, 3.25, .4], [q * 2.7, 1.2, 2.3, .36]]))), ...two(q => S.ellipsoid([1.15, .66, .8], [q * 1.55, .45, 3.85]))),
  ...two(q => S.ellipsoid([1, .66, .8], [q * 1.55, .32, 2.9])), chain([[0, 1.4, 3.45, .42], [0, -.3, 4.2, .42], [0, -1.15, 4.6, .52]]), ...two(q => S.sphere(.4, [q * .5, -1.4, 4.05])), S.ellipsoid([.95, .3, .55], [0, -2.65, 3.72]), S.ellipsoid([.74, .38, .55], [0, -3.2, 3.68])),
  chain([[-1.05, -2.88, 3.8, .09], [0, -2.95, 4.35, .11], [1.05, -2.88, 3.8, .09]]), ...two(q => chain([[q * .75, .06, 3.75, .07], [q * 1.55, -.14, 3.75, .09], [q * 2.4, .1, 3.3, .07]])), ...two(q => S.sphere(.16, [q * .32, -1.62, 4.35])));

const V3 = (m, p) => { m.p.push(...p); m.n.push(0, 0, 1); m.uv.push(0, 0); return m.p.length / 3 - 1; };
const STATUES = {
  // The priest, seven metres of him: a veil, and a sun where the face should be; its rays go through his hands
  priest_giant() {
    const o = { seed: 201, mantle: true, slit: [.72], hip: [0, 39, -1], chest: [0, 51.4, -1.4], neck: [0, 60.4, -1], head: [[0, 66.6, 1.4], 0, .06, 0], ...STAND, knees: [[-4, 20.5, 2.6], [4.2, 20.5, .6]], cage: [[-27, 0, -24], [27, 82, 26], .5], wet: 16, flute: [24, 2.6], folds: 14, tight: 1.04, full: 1.7,
      arms: [[[-8, 58.4, -1.6], [-11, 46.6, 3.4], [-9.4, 42.4, 13.6]], [[8, 58.4, -1.6], [11, 46.6, 3.4], [9.4, 42.4, 13.6]]], lower: [ring([0, 38, 9], [0, 38, -8.6], 11), ring([0, 20, 10.4], [0, 20, -9.4], 12), ring([0, 6, 11.6], [0, 6, -10.6], 13), ring([0, .5, 14], [0, .5, -13.4], 14.6)], dress: [ring([0, 55, 5], [0, 55, -5], 6.8), ring([0, 44, 5.8], [0, 44, -5.6], 6.4), ring([0, 24, 7.6], [0, 24, -6.6], 7.8), ring([0, .5, 11], [0, .5, -9], 10)] };
    const r = robe(o), UP = 5.4;
    const base = S.union(S.box([17.5, 1.9, 16.5], [0, 1.9, -.5], .3), S.box([15.6, 1.5, 14.6], [0, 4.6, -.5], .3), S.ellipsoid([14.8, 2.8, 14], [0, 5.8, -.4])), body = (x, y, z) => Math.min(y > UP - 1 ? r.L(x, y - UP, z) : 9, base(x, y, z)), disc = [0, 66.4 + UP, 5.6];
    // palms up, the wrist toward the elbow: the rays come down from the disc through them
    const P = Object.fromEntries([-1, 1].map(q => [q, basis(weld(carve(handField({ curl: [.2, .16, .22, .34], spread: .2, thumb: .9, arm: 4 }), [-4.4, -4.6, -2.4], [5.2, 10.4, 4.6], .3)), [q * 9.4, 42.6 + UP, 13.4], [q * .96, 0, -.26], [q * .24, .2, .95])]));
    const ray = (q, i) => { const at = [q * (10.1 + (i - 1) * 1.15), 43.6 + UP, 16.4 + (i === 1 ? .7 : 0)], d = unit(add(at, disc, -1)), l = [9, 20, 13][(i + (q > 0 ? 1 : 0)) % 3]; return [add(disc, d, 3), add(at, d, l)]; };
    return carved({ field: body, cage: [[-27, 0, -24], [27, 90, 26], .5], k: .0833, counts: [2500, 640, 60], tint: marbled(201, 9, 1, .75), salt: 11.5, seed: 202, near: [[0, 66 + UP, 2], 14, 1.6], drip: 14, dripOk: (x, y) => y > 30,
      more: [[lod => put(sun(5.1, lod, { rays: 0, deep: .26 }), { at: disc, rot: [.02, 0, 0] }), 'gold', GILT],
        [lod => put(sun(10.4, lod, { rays: 20, long: .62, seed: 4, deep: .07, ring: .8 }), { at: [0, 67.6 + UP, -3.4], rot: [-.04, 0, 0] }), 'verdigris', [1, 1, 1]],
        ...[-1, 1].map(q => [lod => lod > 1 ? { ...reduce({ ...P[q], c: P[q].p.flatMap((_, i) => i % 3 ? [] : [1, 1, 1, 0]) }, 14, { wc: 0 }) } : { ...reduce({ ...P[q], c: P[q].p.flatMap((_, i) => i % 3 ? [] : [1, 1, 1, 0]) }, lod ? 70 : 300, { wc: 0 }) }, 'marble', marbled(203, 1, 1, .5)]),
        ...[-1, 1].map(q => [lod => joined(...(lod > 1 ? [1] : [0, 1, 2]).map(i => { const [a, b] = ray(q, i); return { ...spike([[...a, .34], [...mix3(a, b, .75), .3], [...b, 0]], lod ? 3 : 4), c: [] }; })), 'gold', GILT])] });
  },
  // The guardian of the cult: a lion lying with a veiled human head, a gold sun held between its paws
  sphinx_veiled() {
    const lion = S.blend(1.6, chain([[0, 12.6, -25, 9.4], [0, 12.4, -10, 9.4], [0, 16, 8, 10]]), S.ellipsoid([8.4, 12, 9], [0, 18, 13]), ...two(q => S.ellipsoid([5.2, 10.6, 11], [q * 9, 11.4, -22])), ...two(q => S.ellipsoid([4.4, 9.4, 7], [q * 8.6, 14, 11])), ...two(q => chain([[q * 9, 6, 9, 4.4], [q * 7.8, 4.2, 22, 3.5], [q * 7.6, 3.6, 33, 3.4]])), ...two(q => chain([[q * 12, 5, -28, 3.6], [q * 12.4, 3, -16, 3], [q * 12.2, 2.8, -7, 2.9]])), S.limb([0, 26, 11], [0, 34, 15], 6, 4.4));
    const ribs = (x, y, z) => { if (z < -14 || z > 6 || y < 7) return 0; return Math.max(0, Math.sin(z * .95 + y * .12)) * .5 * smooth(-14, -9, z) * smooth(6, 2, z) * smooth(6, 9, Math.abs(x)); }, toes = S.union(...two(q => S.union(...[-1, 0, 1].map(i => S.limb([q * 7.6 + i * 1.9, 6.4, 38.4], [q * 7.6 + i * 1.8, 1, 37.6], .34, .3)))), ...two(q => S.union(...[-1, 0, 1].map(i => S.limb([q * 12.2 + i * 1.6, 5, -3.4], [q * 12.2 + i * 1.6, 1, -4], .3, .3)))));
    const paws = S.union(...two(q => S.ellipsoid([4.1, 3.5, 5], [q * 7.6, 3.1, 34])), ...two(q => S.ellipsoid([3.5, 2.9, 3.6], [q * 12.2, 2.6, -6.6]))), tail = chain(curve([[0, 12, -34, 1.7], [6, 5, -37, 1.6], [14, 2.6, -33, 1.5], [17.4, 2.4, -24, 1.4], [16.4, 2.6, -15, 1.5], [13.8, 4.4, -11, 2.1]], 4)), H = [[0, 40, 16.4], 0, .06, 0, 1.55], head = S.move(calm, ...H);
    const body = lattice(S.blend(1, lion, head), [-20, -2, -40], [20, 54, 42], .7), under = lattice(S.blend(1.2, S.blend(1, lion, paws), head), [-20, -2, -40], [20, 54, 42], .7), h = place(H[0], 0, .06, 0), hp = (x, y, z) => h(x * 1.55, y * 1.55, z * 1.55);
    // the veil: laid on the crown, it falls over the face to the breast and down the back
    const list = [ring(hp(0, 5.72, .7), hp(0, 5.72, -1.7), 1.7), ring(hp(0, 4.4, 3.1), hp(0, 4.2, -4.5), 4.7), ring(hp(0, 1.6, 4.3), hp(0, 1, -5.3), 5.9), ring(hp(0, -1.4, 5), hp(0, -2, -4.8), 5.8), ring(hp(0, -4.6, 4.2), hp(0, -5, -4.2), 5.8), ring([0, 28, 23.6], [0, 28.6, 2], 10.6), ring([0, 21, 24.6], [0, 26.4, -5], 13.4), ring([0, 12, 25], [0, 25.4, -12], 15.4)], surf = loft(list), full = rows([[0, 1.02, 1], [surf.at[3], 1.05, 1.01], [surf.at[4], 1.16, 1.02], [surf.at[5], 1.32, 1.02], [1, 1.5, 1.02]]);
    const cling = (x, y, z) => { const k = 34 * smooth(24, 32, y) + 130 * smooth(31, 35, y); const d = hyp(x, z - 15) || 1; return [-x / d * k, 0, (15 - z) / d * k]; };
    const veil = kept('sphinx' + drape + list.map(f => f(1)), () => drape({ surf, closed: true, full: (u, v) => full(v), pin: (u, v) => !v, pleat: waves(13, full, 1.3, 9), body: under, nu: 190, nv: 96, steps: 1100, wind: cling, gap: .3 }));
    const L = soften(solid([veil], S.blend(1.2, lion, S.move(S.ellipsoid([3, 4.4, 3.6], [0, .4, -1]), ...H)), [-20, 0, -40], [20, 54, 42], .5, { thick: .8, ball: y => 1.6 })), sole = S.box([15.6, 2.3, 41], [0, 2.3, 0], .4), UP = 4;
    const field = (x, y, z) => { const Y = y - UP; let d = L(x, Y, z); if (Y > 28) { const f = x * .3 + noise(x * .16, Y * .07, 2, 5) * .9 + .2, g = f - Math.floor(f), m = smooth(17.4, 19.6, z) * smooth(33.4, 36, Y) * smooth(49.4, 47, Y) * smooth(5.4, 4.2, Math.abs(x)), face = head(x, Y, z) - .3 - .3 * Math.exp(-(((g - .5) * 6.5) ** 2)); d = lerp(Math.min(d, face), face, m); } if (Y < 12) { d = Math.min(d, S.carve(.4, paws, toes)(x, Y, z), tail(x, Y, z)); } if (Y > 0) d -= ribs(x, Y, z); return Math.min(Y > -1 ? d : 9, sole(x, y, z)); }, gold = [0, 12.6 + UP, 33.4];
    return carved({ field, cage: [[-20, 0, -44], [20, 58, 44], .55], k: .0585, counts: [3300, 800, 118], tint: marbled(211, 6, 1, .65), salt: 6.5, seed: 212, near: [[0, 40 + UP, 20], 11, 2.1], drip: 12, dripOk: (x, y) => y > 14 && y < 32, more: [[lod => put(lod > 1 ? sun(8, lod, { rays: 0 }) : sun(6.4, lod, { rays: 14, long: .42, seed: 8 }), { at: gold, rot: [-.1, 0, 0] }), 'gold', GILT], [lod => lod ? null : put(box(5, 7, 2, .3), { at: [0, 4, 32.2], rot: [-.1, 0, 0] }), 'marble', [.9, .87, .8]]] });
  },
  // A king's head of three metres, a crack through it, half sunk in salt. It looks up and out toward +z.
  fallen_head() {
    const cap = (x, y, z) => { const a = Math.atan2(x, y - 1), e = S.ellipsoid([4.15, 5.5, 5], [0, .8, -1.3])(x, y, z) - .2 * Math.sin(a * 17 + noise(x, y, z, 4)) * smooth(2.4, -1, z); return Math.max(e, z - 2.35 + .06 * y * y * (y < 0 ? .3 : 1)); }, band = S.move(S.torus(4.25, .42, [0, 0, 0]), [0, 2.7, -.9], 0, .3);
    const whole = S.blend(.22, calm, cap, band), cut = (x, y, z) => x * .93 - y * .3 + z * .08 - .62 + noise(x / 2.2, y / 2.2, z / 2.2, 5) * .5 + noise(x / .7, y / .7, z / .7, 6) * .2, neck = (x, y, z) => -y - 5.6 - z * .2 + noise(x / 1.4, y, z / 1.4, 8) * .7;
    const broken = (x, y, z) => { const c = cut(x, y, z), far = c > 0, d = Math.max(far ? whole(x - .12, y + .1, z + .2) : whole(x, y, z), neck(x, y, z)); return Math.max(d, .1 + .05 * smooth(-2, 5, y) - Math.abs(c) * .8, S.sphere(1.5, [2.6, 4.6, 2.2])(x, y, z) * -1 + noise(x, y, z, 9) * .5); };
    const AT = [[-.2, 4, -.6], .12, -.3, .62], lie = S.move(broken, ...AT), ground = (x, y, z) => (y - 1.5 - noise(x / 3, 0, z / 3, 11) * .9 + smooth(3.4, 8.4, hyp(x, z)) * 2.6) * .8, field = (x, y, z) => { const d = lie(x, y, z), g = ground(x, y, z), h = clamp(.5 + .5 * (g - d) / .7); return lerp(g, d, h) - .7 * h * (1 - h); };
    const H = place(...AT), stubs = lod => lod > 1 ? null : joined(...[-1.3, -.8, -.28, .25, .8, 1.3].map((a, i) => { const d = unit([Math.sin(a) * .9, .75, Math.cos(a) * .75]), p = [Math.sin(a) * 4.5, 2.7 + Math.cos(a) * -1.35, Math.cos(a) * 4.2 - .9], l = [2.4, .7, 3, 1.1, .6, 2.2][i], w = add(H(...p), H(...add(p, d)), 0); return { ...spike([[...w, .5], [...H(...add(p, d, l * .9)), l > 2 ? .22 : .36], [...H(...add(p, d, l)), 0]], 4), c: [] }; }));
    return carved({ field, cage: [[-8, 0, -7.4], [8, 9.4, 7.6], .15], k: .285, counts: [2700, 680, 132], tint: scaled(marbled(221, 1.5, 1, .8), 5), salt: 0, seed: 222, rough: .03, near: [H(0, -.6, 3.4), 3.6, 1.7], more: [[stubs, 'verdigris', [1, 1, 1]]], saltTo: ground });
  },
  // A hand of two and a half metres that came up out of the ground, or never went down
  hand_reaching() {
    const h = handField({ curl: [.42, .3, .5, .85], spread: .2, thumb: 1, arm: 7, lost: [2] }), at = S.move(h, [-.3, 3.4, 0], .25, -.14, .1), crack = (x, y, z) => .1 - Math.abs(y - 5.4 + x * .5 + noise(x / 1.4, y / 1.4, z / 1.4, 3) * .7) * .9 - Math.max(0, -.2 - x) * .4, ground = (x, y, z) => (y - .9 - noise(x / 2.4, 0, z / 2.4, 12) * .5 + smooth(1.6, 5, hyp(x, z)) * 1.6) * .8;
    const field = (x, y, z) => { const d = Math.max(at(x, y, z), crack(x, y, z)), g = ground(x, y, z), k = clamp(.5 + .5 * (g - d) / .9); return lerp(g, d, k) - .9 * k * (1 - k); };
    return carved({ field, cage: [[-5.4, 0, -4.8], [6, 15.4, 6.2], .16], k: .185, counts: [1500, 380, 84], tint: scaled(marbled(231, 2, 1, .7), 4), seed: 232, rough: .035, saltTo: ground });
  },
  // Under the kings of the avenue: something dark has run down it for a very long time
  plinth_weep() {
    const R2 = Math.SQRT2, turn = { rot: [0, PI / 4, 0] }, ivory = marbled(241, 4, .04, .35), INK = [.1, .095, .105], full = [[.8, 0], [.8, .19], [.765, .215], [.75, .26], [.69, .3], [.672, .33], [.672, .84], [.7, .87], [.75, .9], [.765, .925], [.8, .94], [.8, 1.08], [.785, 1.1], [0, 1.1]], small = [[.8, 0], [.8, .19], [.672, .32], [.672, .84], [.8, .94], [.8, 1.1], [0, 1.1]], least = [[.8, 0], [.68, .3], [.68, .84], [.8, .94], [.8, 1.1], [0, 1.1]];
    const worn = m => warp(m, (x, y, z) => { const c = Math.min(Math.abs(x), Math.abs(z)), e = Math.max(Math.abs(x), Math.abs(z)), hit = smooth(.52, .8, c) * smooth(.62, .8, e) * Math.max(0, noise(x * 2.3 + 4, y * 5, z * 2.3, 12) + .15) * .16, w = 1 - hit; return [x * w + noise(x * 4, y * 5, z * 4, 2) * .008, y < .01 ? 0 : y - (y > 1.05 ? hit * .5 + smooth(.5, 0, e) * .015 : 0) + noise(x * 5, y * 5, z * 5, 3) * .005, z * w + noise(x * 4, y * 5, z * 4, 4) * .008]; }, 34);
    const face4 = f => [0, 1, 2, 3].map(q => ({ m: f(q), rot: [0, q * PI / 2, 0] })), R = rng(17), runs = [0, 1, 2, 3].map(() => Array.from({ length: 5 }, (_, i) => [-.54 + i * .27 + R.range(-.07, .07), R.range(.05, .12), R.range(.3, 1)]));
    // a stain: soft edged, black in its middle, fading as it goes down; it hugs the stone, so the marble's veins run on through it
    const run = (x, w, y0, y1, z0, z1 = z0) => { const m = { p: [], n: [], uv: [], i: [], c: [] }; [[y0, 1, 1], [lerp(y0, y1, .55), .75, .85], [y1, .3, 0]].forEach(([y, k, d], j) => { for (const s of [-1, 0, 1]) { m.p.push(x + s * w * k, y, lerp(z0, z1, j / 2)); m.n.push(0, 0, 1); m.uv.push(0, 0); m.c.push(...mix3([.7, .665, .59], INK, s ? 0 : d), 0); } }); for (let j = 0; j < 2; j++) for (let s = 0; s < 2; s++) { const a = j * 3 + s; m.i.push(a, a + 3, a + 1, a + 1, a + 3, a + 4); } return m; };
    const relief = lod => { const l = [], z = .672, arc = lod ? 5 : 9; const m = { p: [], n: [], uv: [], i: [] }, c = V3(m, [0, .4, z + .045]); for (let i = 0; i <= arc; i++) { const a = -PI / 2 + i / arc * PI; V3(m, [Math.sin(a) * .17, .4 + Math.cos(a) * .17, z + .03]); V3(m, [Math.sin(a) * .185, .4 + Math.cos(a) * .185, z - .01]); } for (let i = 0; i < arc; i++) { const a = 1 + i * 2; m.i.push(c, a + 2, a, a, a + 2, a + 1, a + 2, a + 3, a + 1); } l.push(normals(m, 30));
      for (let i = 0; i < 7; i++) { const a = -1.25 + i * 2.5 / 6, d = [Math.sin(a), Math.cos(a)], s = [d[1] * .022, -d[0] * .022], q = { p: [], n: [], uv: [], i: [] }, A = [d[0] * .225, .4 + d[1] * .225], B = [d[0] * .36, .4 + d[1] * .36], v = [[A[0] - s[0], A[1] - s[1], z - .005], [A[0] + s[0], A[1] + s[1], z - .005], [A[0], A[1], z + .026], [B[0], B[1], z]].map(p => V3(q, p)); q.i.push(v[0], v[2], v[3], v[2], v[1], v[3], v[0], v[1], v[2]); l.push(normals(q, 30)); } return l.map(m => m); };
    return [full, small, least].map((prof, lod) => {
      const s = new Shape(), base = put(lathe(prof.map(([r, y]) => [r * R2, y]), 4, { hard: 12 }), turn), m = boxUV(lod ? normals(base, 30) : worn(split(base, .62))), wet = (x, y, z, nx, ny, nz) => { const c = ivory(x, y, z, nx, ny, nz, 1); return ny > .6 && y > 1 ? mix3(c, INK, smooth(.72, .25, hyp(x, z) + noise(x * 4, z * 4, 1, 4) * .2) * .85) : lod > 1 ? mul3(c, y > .3 && y < .9 ? .62 : .85) : c; };
      if (lod) s.add(m, 'marble', { tint: wet }); else { const low = [], up = []; for (let t = 0; t < m.i.length; t += 3) { const y = (m.p[m.i[t] * 3 + 1] + m.p[m.i[t + 1] * 3 + 1] + m.p[m.i[t + 2] * 3 + 1]) / 3; (y < .13 ? low : up).push(m.i[t], m.i[t + 1], m.i[t + 2]); } s.add(compact({ ...m, i: up }), 'marble', { tint: wet }); s.add(compact({ ...m, i: low }), 'salt', { tint: SALT }); }
      if (lod < 2) for (let q = 0; q < 4; q++) { const rot = [0, q * PI / 2, 0]; for (const r of relief(lod)) s.add(boxUV(r), 'marble', { rot, tint: (x, y, z) => mul3(IVORY, .82) }); runs[q].forEach(([x, w, k], i) => { if (lod && i % 2) return; s.add(boxUV(run(x, w, 1.09, .95, .818)), 'marble', { rot }); s.add(boxUV(run(x + .01, w * .9, .84, .84 - .5 * k, .7, .694)), 'marble', { rot }); }); }
      return s.shade({ reach: .5, dark: .3, bias: .012 });
    });
  },
  // A stone to the sun, taller than a man: a disc, its rays, and rows of signs nobody reads any more
  stele_sun() {
    const flat = (x, y, z, w, d, r) => { const a = y > 54 ? hyp(x, y - 54) - w : Math.abs(x) - w - (54 - y) * .035, b = Math.abs(z) - d; return hyp(Math.max(a + r, 0), Math.max(b + r, 0)) + Math.min(Math.max(a, b) + r, 0) - r; };
    const field = (x, y, z) => { let d = flat(x, y, z, 12.4, 4, .7); const inside = Math.max(flat(x, y, z, 10.6, 9, .3), 2.9 - z, 32.6 - y); d = Math.max(d, -inside); const low = Math.max(Math.abs(x) - 10.6, Math.abs(y - 19) - 11.4, 2.9 - z); d = Math.max(d, -low); d = Math.min(d, S.torus(5.8, .5)(x, z - 2.9, y - 52), S.box([15.4, 2.4, 7], [0, 2.2, 0], .5)(x, y, z)); return Math.max(d, -(S.sphere(5.4, [12.6, 64, 1])(x, y, z) + noise(x / 2, y / 2, z / 2, 3) * 1.4), -(S.sphere(3, [-13.4, 36, 4])(x, y, z) + noise(x / 1.4, y / 1.4, z / 1.4, 4))); };
    return carved({ field, cage: [[-17, 0, -9], [17, 68, 9], .5], k: .04, counts: [640, 170, 26], hard: 38, seed: 252, salt: 8, rough: .12, tint: marbled(251, 8, 1, .8), more: [[lod => lod > 1 ? null : joined(...[-1.25, -.94, -.63, -.31, 0, .31, .63, .94, 1.25].map(a => { const d = [Math.sin(a), -Math.cos(a), 0], e = [d[1], -d[0], 0], z = [0, 52, 2.9], A = add(z, d, 7.4), B = add(z, d, 17.4 - 6.4 * Math.abs(a)), m = { p: [], n: [], uv: [], i: [] }, v = [add(A, e, -.7), add(A, e, .7), add(A, [0, 0, .9]), B].map(p => V3(m, p)); m.i.push(v[0], v[1], v[2], v[1], v[3], v[2], v[3], v[0], v[2]); return { ...outward(normals(m, 30)), c: [] }; })), 'marble', [1, .97, .9]], [lod => lod > 1 ? null : put(box(21, 22.4, .5), { at: [0, 7.8, 3] }), 'glyph', (x, y, z, nx, ny, nz, open) => mul3(mix3([1, .97, .9], TIDE, smooth(0, .5, noise(x / 3, y / 14, 1, 5)) * .6), lerp(.5, 1.05, open))], [lod => put(sun(4.9, lod, { rays: 0, deep: .3 }), { at: [0, 52, 3.1] }), 'gold', GILT]] });
  }
};
// The votive: a robed little one with a sun for a face. In units of a centimetre, forty tall.
const votive = S.blend(1.4, chain([[0, 3, 0, 8.4], [0, 14, 0, 6.2], [0, 24, 0, 5]]), S.ellipsoid([7.2, 4.6, 4.6], [0, 24, 0]), S.ellipsoid([5, 6, 4.6], [0, 33.4, -.8]), ...two(q => chain([[q * 6.4, 24, 1, 2.4], [q * 7, 17, 3.4, 2.1], [q * 1.4, 17.6, 6.6, 1.6]])));
const idolField = (x, y, z) => Math.min(votive(x, y, z) + Math.sin(Math.atan2(x, z) * 9 + y * .04) * .45 * smooth(22, 8, y), S.cylinder(9.6, 0, 2.6, [0, 0], .5)(x, y, z));
function idols(counts, list) {
  const cage = [[-11, 0, -11], [11, 41, 11], .55], F = lattice(idolField, ...cage), tint = marbled(261, 5, 1, .7), main = paint(weld(carve((x, y, z) => F(x, y, z) + noise(x / 2, y / 2, z / 2, 5) * .16, cage[0], cage[1], .55, 0, { floor: true })), F, tint);
  const levels = counts.map((n, lod) => { let m = reduce(main, n, { wn: lod ? .15 : .3, near: [[0, 33, 0], 8, 1.3] }); if (lod > 1) m = borrow(fit(weld(m), main, { size: .7 }), main, 3); return [m, paint({ ...put(coin(4.2, [9, 7, 5][lod]), { at: [0, 33.4, 4], rot: [-.06, 0, 0] }), c: [] }, F, GILT)]; });
  return levels.map(([m, d]) => { const s = new Shape(); for (const [at, yaw = 0, k = 1, roll = 0] of list) for (const [q, l] of [[m, 'marble'], [d, 'gold']]) s.add(metres(put(q, { at, rot: [0, yaw, roll], scale: k }), .01), l); return s; });
}
const parts = {
  ...STATUES,
  idol_small: () => idols([230, 70, 14], [[[0, 0, 0]]]),
  // seven of them on a shelf of stone, one gone, one fallen: its back (-z) goes against a wall, y = 0 is the foot of its brackets
  idol_shelf() {
    const R = rng(7), list = [-66, -45, -23, 0, 44, 66].map((x, i) => i === 3 ? [[x - 6, 27.6, 3], .9, .8, 1.52] : [[x + R.range(-2, 2), 20, R.range(-1.5, 1.5)], R.range(-.3, .3), R.range(.78, 1.02)]), all = idols([112, 46, 12], list), tint = (x, y, z, nx, ny) => mul3(mix3([1, .97, .9], TIDE, smooth(-.1, .5, noise(x * 9, y * 2, z * 9, 3)) * .6), ny < -.4 ? .42 : lerp(.75, 1.05, smooth(-.5, .6, ny)));
    return all.map((s, lod) => { s.add(put(box(1.7, .06, .3, lod ? 0 : .012), { at: [0, .14, 0] }), 'marble', { tint }); for (const q of [-1, 1]) if (lod < 2) s.add(put(box(.1, .14, .24, lod ? 0 : .02), { at: [q * .6, 0, -.02] }), 'marble', { tint }); if (!lod) for (let i = 0; i < 12; i++) s.add(put(needle([0, 0, 0], R.range(2, 9), .5), { at: [R.range(-.8, .8), .142, .12 + R.range(-.03, .025)], scale: .01 }), 'salt', { tint: SALT }); return s.shade({ reach: .25, bias: .004, dark: .45 }); });
  },
  ...Object.fromEntries(Object.entries(POSE).map(([k, o]) => ['kneel_' + k, () => people([[o]])])),
  one_awake: () => people([[AWAKE]]),
  // shoulder to shoulder, grown together, and the salt drifted up behind them: for the backs of rows
  kneel_row: () => people([[POSE.e, [-46, 0, 1], .05], [{ ...POSE.f, extra: undefined }, [-23, 0, -1], -.06], [{ ...POSE.d, extra: undefined, face: 0 }, [-1, 0, 1], .02], [{ ...POSE.h, lost: undefined, extra: undefined }, [23.4, 0, -1.4], -.04], [{ ...POSE.b, hip: POSE.b.hip }, [46.6, 0, 4], .06]].slice(0, 5), {
    seed: 141, cage: [[-68, 0, -40], [70, 60, 40], .6], count: 1380, second: 420, third: 134, crust: 15, amp: 1.4, soft: 6, near: [[-10, 38, 4], 60, 1.15], drips: 14, sprouts: 16, leaves: undefined, net: undefined, rings: undefined, lost: undefined,
    mound: (x, y, z) => { const top = 10 + noise(x / 16, 0, z / 14, 6) * 6 - Math.max(0, z + 6) * .8 - Math.max(0, -z - 16) * .75 - Math.max(0, Math.abs(x) - 44) * .5; return (y - top) * .78; } }),
  dead_sentry: () => people([[DEAD.sentry]]),
  dead_seated: () => people([[DEAD.seated]]),
  dead_crawl: () => people([[DEAD.crawl]]),
  // two who carried a third: the one behind went down with the poles still in his hands
  dead_litter: () => people([[DEAD.porter, [0, 0, 44]], [{ ...POSE.b, extra: undefined }, [0, 0, -52]]], { seed: 171, cage: [[-24, 0, -86], [24, 74, 64], .6], count: 2100, second: 560, third: 110, crust: 9, drips: 18, sprouts: 12, net: undefined, rings: undefined, leaves: undefined,
    mound: S.blend(1.4, chain([[0, 14, -22, 3], [0, 19, -8, 5], [0, 25, 8, 6.4], [0, 28, 18, 4.4], [0, 31, 25, 4.2]]), (x, y, z) => { const t = (z + 36) / 81, mid = 4 + t * 27 - 4.6 * smooth(11, 0, Math.abs(x)) * smooth(-34, -14, z) * smooth(36, 20, z); return Math.max(Math.abs(y - mid - 1) - .5, Math.abs(x) - 11, z - 33, -29 - z) * .8; }), soft: 1.6,
    dress0(s, lod) { for (const q of [-1, 1]) s.add(tube([[q * 11, 3, -40, .85], [q * 11.2, 18, 6, .95], [q * 11, 34.6, 56, .8]], [5, 4, 3][lod], { cap: lod < 1 }), 'planks', { scale: K, tint: (x, y, z) => mul3([1.05, 1, .9], .8 + .3 * noise(x, y * 8, z * 8, 1)) }); } }),
  // two who held each other
  dead_embrace: () => people([
    [{ ...POSE.e, seed: 151, hip: [0, 18.8, -1.4], chest: [0, 31, 1], neck: [0, 39.4, 3.4], head: [[-4, 43.6, 6.6], -.35, .3, .34], face: 0, arms: [[[-7.6, 38, 1.8], [-9.4, 30, 9.6], [-3, 33.4, 18]], [[7.8, 37.6, 1.8], [9.6, 28, 9], [4, 27.6, 18.4]]], extra: r => [lod => hand(r.o.arms[0][2], [.9, .2, .5], [0, 0, -1], { left: 1, lod }), lod => hand(r.o.arms[1][2], [-.9, .3, .4], [0, 0, -1], { left: -1, lod })] }, [-8.4, 0, 0], PI / 2],
    [{ ...POSE.e, seed: 157, hip: [0, 18, -1.8], chest: [0, 30, .6], neck: [0, 38, 3.2], head: [[-3.8, 41, 7], -.3, .5, .4], face: 0, arms: [[[-7.6, 36.6, 1.6], [-9.6, 27, 9.4], [-4, 26.4, 18]], [[7.8, 36.4, 1.6], [9.6, 29.6, 9.4], [3, 34, 17.6]]], extra: r => [lod => hand(r.o.arms[1][2], [-.8, .5, .4], [0, 0, -1], { left: -1, lod })] }, [8.8, 0, 0], -PI / 2]
  ], { seed: 151, cage: [[-38, 0, -28], [38, 58, 28], .5], count: 1600, second: 420, third: 90, near: [[0, 42, 0], 16, 1.6], crust: 14, drips: 14, sprouts: 9, net: undefined, rings: undefined }),
  // a heap where they pressed against a door that did not open: its back (-z) is flat, for the door
  dead_heap: () => people([
    [{ ...DEAD.door_a, face: 0 }, [-10, 0, -17], PI + .1], [{ ...AWAKE, skull: 0, bare: false, eyes: false, more: undefined, head: [[0, 45, 3], .5, .3, .2], face: 0, extra: undefined }, [17, 0, -14], PI - .35], [{ ...POSE.d, face: 0, extra: undefined }, [-26, 0, 0], PI * .8], [{ ...POSE.b }, [8, 5, 12], PI + .5, .16, .12], [{ ...POSE.c, extra: undefined, skull: 150 }, [30, -9, 6], 2.2, -.7, .3]
  ], { seed: 163, cage: [[-52, 0, -31], [58, 80, 44], .6], count: 2400, second: 640, third: 110, crust: 11, amp: 1.5, soft: 5, near: [[0, 50, 0], 40, 1.2], drips: 20, sprouts: 14, more: undefined, net: undefined, rings: undefined, lost: undefined, leaves: () => [[[-1.2, 59, -28.4], [-3.4, 81, -30], 2], [[-23.4, 57, -26.6], [-24.4, 78.6, -28.4], 2]], shut: (x, y, z) => -30 - z,
    mound: (x, y, z) => { const top = 11 + noise(x / 14, 0, z / 12, 9) * 8 - Math.max(0, z - 2) * .55 - Math.max(0, Math.abs(x) - 30) * .5; return (y - top) * .8; } })
};
await build(parts);
