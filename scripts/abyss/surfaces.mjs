// The Hollow: the eight surfaces of The Hollow Heart's own (tiles.mjs), in the plain's format (scripts/plain/surfaces.mjs):
//   public/textures/abyss/<name>/c-<size>.webp   base colour (sRGB), ambient occlusion folded in
//   public/textures/abyss/<name>/n-<size>.webp   normal X (R) and Y (G, +Y up), roughness (B)
// Sizes 1024 and 512, seamless both ways, v runs up.
//
//   node scripts/abyss/surfaces.mjs [name ...]     all of them without names; ABYSS_SURFACES=<dir> writes elsewhere
//
// skulls, femurs and dead are baked from modelled bodies: signed distance fields are meshed, laid out in the tile (which
// wraps), and seen straight from the front; what is seen gives height, normal, whose it is; the height gives the
// occlusion, and the occlusion the grime. The others are grown: runs of wax and flowstone, fibres, veins, threads. The
// grain on all of them is from CC0 scans (public/textures/abyss/CREDITS.md).
import fs from 'node:fs';
import path from 'node:path';
const { TILE, S, carve, rng, clamp, lerp, smooth, fbm, noise: noise3 } = await import('./kit.mjs');
const { THREE, sharp, REPO } = await import('../plain/tools.mjs');
const { lay, fit, noise, W } = await import('../plain/surfaces.mjs');

const OUT = process.env.ABYSS_SURFACES || path.join(REPO, 'public/textures/abyss');
const N = W * W, R = 2 * W, WHITE = .74;
const wrap = (v, n) => ((v % n) + n) % n, lum = (r, g, b) => .2126 * r + .7152 * g + .0722 * b, srgb = v => 255 * (v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055);
const F = fn => { const o = new Float32Array(N); for (let i = 0; i < N; i++) o[i] = fn(i); return o; };
const mean = a => { let s = 0; for (const v of a) s += v; return s / a.length; };

/* ---------------------------------------------------------------- pictures that wrap */
// A soft blur (three box blurs), rx across and ry down, in pixels.
function blur(a, rx, ry = rx) {
  let s = a;
  for (let pass = 0; pass < 3; pass++) for (const across of [true, false]) {
    const r = Math.round(across ? rx : ry); if (r < 1) continue;
    const o = new Float32Array(N), k = 1 / (2 * r + 1), at = across ? (l, q) => l * W + (q & W - 1) : (l, q) => (q & W - 1) * W + l;
    for (let l = 0; l < W; l++) { let t = 0; for (let q = -r; q <= r; q++) t += s[at(l, q)]; for (let q = 0; q < W; q++) { o[at(l, q)] = t * k; t += s[at(l, q + r + 1)] - s[at(l, q - r)]; } }
    s = o;
  }
  return s;
}
// A picture read between its pixels, anywhere on the endless tiling.
const tap = (a, x, y) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, x0 = i & W - 1, x1 = i + 1 & W - 1, y0 = (j & W - 1) * W, y1 = (j + 1 & W - 1) * W; return lerp(lerp(a[y0 + x0], a[y0 + x1], u), lerp(a[y1 + x0], a[y1 + x1], u), v); };
// A scan's grain alone: its light and dark round 1, its relief, its roughness round 0; slow changes are taken out.
const grains = new Map();
async function grain(id, repeat = 1, r = 40, how = {}) {
  const key = [id, repeat, r, JSON.stringify(how)].join(); if (grains.has(key)) return grains.get(key);
  const a = await lay(id, { repeat, ao: .5, ...how }), l = F(i => lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])), b = blur(l, r), m = mean(a.r), nx = F(i => a.n[i * 2]), ny = F(i => a.n[i * 2 + 1]), bx = blur(nx, r / 2), by = blur(ny, r / 2);
  const g = { l: F(i => l[i] / Math.max(1e-4, b[i])), nx: F(i => nx[i] - bx[i]), ny: F(i => ny[i] - by[i]), r: F(i => a.r[i] - m) }; grains.set(key, g); return g;
}
// The slope of a height picture (heights in pixels) as a normal's x and y.
function slope(h, k = 1) { const nx = new Float32Array(N), ny = new Float32Array(N); for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, a = (h[y * W + (x + 1 & W - 1)] - h[y * W + (x - 1 & W - 1)]) * .5 * k, b = (h[(y + 1 & W - 1) * W + x] - h[(y - 1 & W - 1) * W + x]) * .5 * k, l = 1 / Math.sqrt(1 + a * a + b * b); nx[i] = -a * l; ny[i] = b * l; } return { nx, ny }; }
// How open every point of a height picture (in pixels) is to the light: 1 open, 0 shut in. Sixteen ways round, the horizon
// over the point's own slope in each. reach: pixels; it falls off toward its end.
function open(h, { reach = 90, nx = null, ny = null, ways = 16, power = 1 } = {}) {
  const o = new Float32Array(N), steps = []; for (let r = 1.5; r < reach; r = r * 1.45 + .5) steps.push(r);
  for (let d = 0; d < ways; d++) {
    const t = (d + .37) / ways * Math.PI * 2, cx = Math.cos(t), cy = Math.sin(t), L = steps.map(r => [Math.round(cx * r), Math.round(cy * r), 1 / Math.hypot(Math.round(cx * r), Math.round(cy * r)), 1 - (r / reach) ** 2]);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
      const i = y * W + x, z = h[i], tilt = nx ? clamp(-(nx[i] * cx - ny[i] * cy), -.9, .9) : 0; let top = Math.max(0, tilt), had = 0;
      for (const [dx, dy, inv, fall] of L) { const s = (h[(y + dy & W - 1) * W + (x + dx & W - 1)] - z) * inv; if (s <= 0) continue; const e = s / Math.sqrt(1 + s * s); if (e > top) { had += (e - top) * fall; top = e; } }
      o[i] += had;
    }
  }
  for (let i = 0; i < N; i++) o[i] = clamp(1 - o[i] / ways) ** power;
  return o;
}

/* ---------------------------------------------------------------- the baking table: shapes laid in the tile, seen from the front */
const table = metres => ({ k: R / metres, z: new Float32Array(R * R).fill(-1e3), nx: new Float32Array(R * R), ny: new Float32Array(R * R), id: new Uint16Array(R * R), tag: new Uint8Array(R * R) });
const turn = (at = [0, 0, 0], rot = [0, 0, 0], s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')), new THREE.Vector3(...(Array.isArray(s) ? s : [s, s, s])));
// Lays a mesh on the table (M: its place in metres; x right, y up, z toward the eye). What lies over an edge comes in at the other.
function stamp(b, m, M, id = 0, tag = 0) {
  const e = M.elements, V = m.p.length / 3, P = new Float32Array(V * 5), Q = new THREE.Matrix3().getNormalMatrix(M).elements, k = b.k, flip = M.determinant() < 0;
  for (let v = 0; v < V; v++) {
    const x = m.p[v * 3], y = m.p[v * 3 + 1], z = m.p[v * 3 + 2], a = m.n[v * 3], c = m.n[v * 3 + 1], d = m.n[v * 3 + 2], o = v * 5;
    P[o] = (e[0] * x + e[4] * y + e[8] * z + e[12]) * k; P[o + 1] = R - (e[1] * x + e[5] * y + e[9] * z + e[13]) * k; P[o + 2] = (e[2] * x + e[6] * y + e[10] * z + e[14]) * k;
    const nx = Q[0] * a + Q[3] * c + Q[6] * d, ny = Q[1] * a + Q[4] * c + Q[7] * d, nz = Q[2] * a + Q[5] * c + Q[8] * d, l = 1 / (Math.hypot(nx, ny, nz) || 1); P[o + 3] = nx * l; P[o + 4] = ny * l;
  }
  for (let t = 0; t < m.i.length; t += 3) {
    const a = m.i[t] * 5, c = m.i[t + (flip ? 2 : 1)] * 5, d = m.i[t + (flip ? 1 : 2)] * 5, ax = P[a], ay = P[a + 1], bx = P[c], by = P[c + 1], cx = P[d], cy = P[d + 1], area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (area >= -1e-7) continue;
    const inv = 1 / area, x0 = Math.ceil(Math.min(ax, bx, cx) - .5), x1 = Math.floor(Math.max(ax, bx, cx) - .5), y0 = Math.ceil(Math.min(ay, by, cy) - .5), y1 = Math.floor(Math.max(ay, by, cy) - .5);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, u = ((bx - px) * (cy - py) - (cx - px) * (by - py)) * inv, v = ((cx - px) * (ay - py) - (ax - px) * (cy - py)) * inv, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue;
      const z = u * P[a + 2] + v * P[c + 2] + w * P[d + 2], i = (y & R - 1) * R + (x & R - 1); if (z <= b.z[i]) continue;
      b.z[i] = z; b.nx[i] = u * P[a + 3] + v * P[c + 3] + w * P[d + 3]; b.ny[i] = u * P[a + 4] + v * P[c + 4] + w * P[d + 4]; b.id[i] = id; b.tag[i] = tag;
    }
  }
}
// The table at the tile's own size: height (in its pixels, no deeper than `floor` metres), normal, whose pixel it is, what kind.
function seen(b, floor = -.3) {
  const o = { h: new Float32Array(N), nx: new Float32Array(N), ny: new Float32Array(N), id: new Uint16Array(N), tag: new Uint8Array(N) }, low = floor * b.k;
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const i = y * W + x, q = [0, 1, R, R + 1].map(k => (y * 2) * R + x * 2 + k); let top = q[0]; for (const j of q) { const gone = b.z[j] < low; o.h[i] += Math.max(low, b.z[j]) / 8; if (!gone) { o.nx[i] += b.nx[j] / 4; o.ny[i] += b.ny[j] / 4; } if (b.z[j] > b.z[top]) top = j; } o.id[i] = b.id[top]; o.tag[i] = b.tag[top]; }
  return o;
}

/* ---------------------------------------------------------------- the surface in hand and its file */
const blank = () => ({ c: new Float32Array(N * 3), nx: new Float32Array(N), ny: new Float32Array(N), r: new Float32Array(N) });
// Brings the mean brightness to `want`, with a soft ceiling so that nothing is whiter than bone in the sun.
function level(a, want) {
  const l = F(i => lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])), knee = WHITE * .62, top = v => v < knee ? v : knee + (WHITE - knee) * (1 - Math.exp(-(v - knee) / (WHITE - knee))); let g = want / mean(l);
  for (let t = 0; t < 12; t++) { let s = 0; for (let i = 0; i < N; i++) s += top(l[i] * g); g *= want / (s / N); }
  for (let i = 0; i < N; i++) { const k = top(l[i] * g) / Math.max(1e-6, l[i]); for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= k; }
  return a;
}
// Evens out slow changes of brightness, so that a tile's own light and dark corners do not march over the wall.
function even(a, r = 100, k = .7) { const l = F(i => lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2])), b = blur(l, r), m = mean(b); for (let i = 0; i < N; i++) { const g = (m / Math.max(1e-4, b[i])) ** k; for (let q = 0; q < 3; q++) a.c[i * 3 + q] *= g; } return a; }
const soften = (a, k) => { const b = blur(a, 1); return F(i => lerp(a[i], b[i], k)); };
async function write(name, a, { q = [76, 74], relief = .15 } = {}) {
  const dir = path.join(OUT, name), c = Buffer.alloc(N * 3), n = Buffer.alloc(N * 3), sizes = []; fs.mkdirSync(dir, { recursive: true }); let s = 0; const avg = [0, 0, 0];
  const nx = soften(a.nx, relief), ny = soften(a.ny, relief), r = soften(a.r, .7);
  for (let i = 0; i < N; i++) {
    for (let k = 0; k < 3; k++) { const v = Math.max(0, a.c[i * 3 + k]); avg[k] += v / N; c[i * 3 + k] = clamp(Math.round(srgb(v)), 0, 255); } s += lum(a.c[i * 3], a.c[i * 3 + 1], a.c[i * 3 + 2]) / N;
    const l = Math.hypot(nx[i], ny[i]), k = l > .92 ? .92 / l : 1; n[i * 3] = Math.round((nx[i] * k + 1) * 127.5); n[i * 3 + 1] = Math.round((ny[i] * k + 1) * 127.5); n[i * 3 + 2] = Math.round(clamp(r[i], .05, 1) * 255);
  }
  for (const size of [1024, 512]) for (const [f, b, k] of [['c', c, q[0]], ['n', n, q[1]]]) {
    const d = size === W ? b : Buffer.from(await fit(await sharp(b, { raw: { width: W, height: W, channels: 3 } }).png({ compressionLevel: 1 }).toBuffer(), size, size)), file = path.join(dir, `${f}-${size}.webp`), tmp = file + '.' + process.pid;
    await sharp(d, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: size === W ? k : k + 4, smartSubsample: true, effort: 6 }).toFile(tmp); fs.renameSync(tmp, file); sizes.push(fs.statSync(file).size);   // (renamed into place: others are looking at these files)
  }
  console.log(name.padEnd(8), 'albedo', s.toFixed(3), 'rgb', avg.map(v => v.toFixed(3)).join(' '), '| KB', sizes.map(v => (v / 1024).toFixed(0)).join(' '));
}

/* ---------------------------------------------------------------- bones (centimetres, front +z, the eyes' height at y = 0) */
const both = f => S.mirror(f);
// A skull without its jaw. `long`, `wide`: the face's own measures; `hole`: a broken vault.
function cranium({ long = 1, wide = 1, brow = 1, hole = null, cell = .24 } = {}) {
  const L = long, w = wide;
  const vault = S.blend(2, S.ellipsoid([6.9 * w, 6.3, 8.6], [0, 3.3, -4]), S.ellipsoid([5.2 * w, 5.3, 5.3], [0, 3.8, 1]), S.ellipsoid([5.9 * w, 3.6, 5], [0, -.2, -5]));
  const face = both(S.blend(.9,
    S.limb([.9, 1.85, 5.9], [4 * w, 2.3, 4.7], .66 * brow, .6 * brow), S.limb([4 * w, 2.3, 4.7], [5.2 * w, .6, 3.6], .64, .6),                 // brow, and down the outer rim
    S.limb([5.2 * w, .4, 3.7], [5.35 * w, -2.1 * L, 3.7], .62, 1), S.limb([5.35 * w, -2.1 * L, 3.7], [2.6, -3.7 * L, 5.4], 1.05, 1.15),        // cheekbone
    S.limb([1.1, 1.6, 6], [1.75, -2.8 * L, 6.2], .55, .85),                                                                                     // beside the nose
    S.ellipsoid([3.15, 2.5 * L, 3.1], [0, -4.9 * L, 3.9])));
  const arch = both(S.bend(S.union(S.limb([5.5 * w, -1.3 * L, 3.2], [6.55 * w, -1.45 * L, .2], .42, .30), S.limb([6.55 * w, -1.45 * L, .2], [6.2 * w, -1.2, -4], .30, .5)), (x, y, z) => [x, y * .62, z]));   // (a strip, taller than it is thick)
  const bridge = S.blend(.8, S.ellipsoid([1.9, 1.5, 1.3], [0, 2.2, 5.3]), S.bend(S.limb([0, 1.3, 5.9], [0, -1.2, 7.2], 1, .72), (x, y, z) => [x * 1.35, y, z]));
  const nose = S.blend(.5, S.ellipsoid([1.22, .95, 3], [0, -2.9 * L, 7.2]), S.ellipsoid([.55, 1.7, 3], [0, -1.7 * L, 7.4]));
  const eye = both(S.move(S.box([1.98 * w, 1.72, 3.8], [0, 0, 0], 1.35), [3.05 * w, .05, 6], .2, .05, -.15));
  const deep = both(S.limb([2.9 * w, .1, 4], [1.9 * w, 0, -.6], 1.5, 1));
  let f = S.carve(1.4, S.blend(1.3, vault, face, bridge), both(S.ellipsoid([1.7, 3.3, 3.1], [7.1 * w, .4, 1.6])));                                  // the temples
  f = S.blend(1.8, f, both(S.ellipsoid([1.1, 1.6, 1.4], [5.1 * w, -3.3, -5.2]))); f = S.blend(.5, f, arch); f = S.carve(.4, f, eye, nose); f = S.cut(f, deep, S.ellipsoid([1.3, 1.6, 4], [0, -2.1 * L, 4.2]));
  f = S.blend(.3, f, S.limb([.1, -1.6, 5.4], [-.1, -3.5 * L, 6], .1, .16));                                                                 // the septum
  f = S.carve(.9, f, both(S.ellipsoid([1.1, 1.5, 1], [3.7, -4.5 * L, 6.7])));                                                               // the hollow under the cheek
  f = S.carve(1, f, S.box([12, 6, 7], [0, -10.6, -5], 1.5));
  f = S.rough(f, .2, 2.6, 5, 3);
  if (hole) { const e = S.rough(S.ellipsoid(hole.r, hole.at), 1.2, 1.5, 9, 2); f = S.cut(f, e, S.both(S.union(S.ellipsoid([6.3 * w, 5.7, 8], [0, 3.3, -4]), S.ellipsoid([4.6 * w, 4.7, 4.7], [0, 3.8, 1])), S.ellipsoid(hole.r.map(v => v + 6), hole.at))); }
  return carve(f, [-8.2, -7.8, -13.2], [8.2, 10.6, 8.4], cell, 24000);
}
// The lower jaw, its hinge at the skull's; opened by turning it about [0, -2, -1.4].
function jawbone(cell = .24) {
  const f = both(S.blend(.9, S.limb([0, -11, 5.7], [2.1, -10.8, 5.2], 1.2, 1.15), S.limb([2.1, -10.8, 5.2], [5, -8.8, 0], 1.05, 1), S.limb([5, -8.8, 0], [5.5, -3.2, -1.8], 1, .7), S.limb([4.8, -8.4, 1.7], [5.3, -3.6, 1.1], .8, .5), S.limb([5, -6.5, .2], [5.2, -5.6, -.2], .8, .7), S.limb([0, -9.3, 5.4], [2.3, -9.2, 4.6], .8, .8), S.limb([2.3, -9.2, 4.6], [4.5, -7.8, .8], .75, .65)));
  return carve(S.rough(S.carve(.6, f, S.ellipsoid([2.6, .8, 1], [0, -10.1, 7.1])), .12, 1.6, 7, 2), [-7.2, -12.8, -3.2], [7.2, -1.6, 7.6], cell, 7000);
}
const tooth = carve(S.blend(.12, S.box([.4, .62, .3], [0, 0, 0], .2), S.limb([0, .5, 0], [0, 1.5, -.15], .33, .22)), [-.6, -.9, -.7], [.6, 1.9, .6], .1, 180);
// Where the teeth stand: across the arch, [x, z, yaw, width]; k 0 is beside the middle.
const arcade = side => Array.from({ length: 7 }, (_, k) => { const t = (k + .5) * .205, x = Math.sin(t) * 3.15 * side, z = 2.6 + Math.cos(t) * 3.8 - (k > 4 ? (k - 4) * .25 : 0); return [x, z, t * side * .92, [1.12, .9, 1, .95, .95, 1.2, 1.15][k]]; });
function skullKit() {
  const heads = [cranium(), cranium({ long: 1.1, wide: .95, brow: .8 }), cranium({ long: .94, wide: 1.05, brow: 1.25 }), cranium({ hole: { r: [2.4, 2.8, 2.6], at: [3, 7.4, 3.4] } }), cranium({ long: 1.04, wide: .98, hole: { r: [1.7, 1.5, 3], at: [-2.4, 6.2, 5] } })], long = [1, 1.1, .94, 1, 1.04], jaw = jawbone();
  // Lays one skull. jawed: 0 none, 1 shut, 2 fallen open.
  return (b, kind, M, id, r, { jawed = 0, gaps = .2 } = {}) => {
    stamp(b, heads[kind], M, id); const drop = -6.75 * long[kind];
    for (const side of [-1, 1]) for (const [x, z, yaw, w] of arcade(side)) { if (r() < gaps) continue; stamp(b, tooth, M.clone().multiply(turn([x, drop + r.range(-.12, .1), z + .35], [r.range(-.1, .1), yaw, r.range(-.08, .08)], [w, 1, 1])), id, 1); }
    if (!jawed) return;
    const J = M.clone().multiply(turn([0, -2 - (long[kind] - 1) * 6, -1.4], [jawed === 2 ? r.range(.22, .42) : r.range(.02, .07), r.range(-.05, .05), r.range(-.04, .04)])).multiply(turn([0, 2, 1.4])); stamp(b, jaw, J, id);
    for (const side of [-1, 1]) for (const [x, z, yaw, w] of arcade(side)) { if (r() < gaps * 1.3) continue; stamp(b, tooth, J.clone().multiply(turn([x * .94, -8.35 + r.range(-.1, .1), z - .1], [Math.PI, yaw, r.range(-.08, .08)], [w * .85, .9, 1])), id, 1); }
  };
}
// Long bones seen end on (the shaft runs back along -z).
function knuckles(cell = .17) {
  const shaft = (r, z) => S.limb([0, 0, z], [0, 0, -12], r * 1.15, r), go = (f, r = 4.6, n = 5200) => carve(S.rough(f, .13, 1.3, 11, 3), [-r, -r, -7], [r, r, 4], cell, n);
  return [
    go(S.carve(.7, S.blend(1.5, S.ellipsoid([1.95, 2.7, 2.7], [-2.1, -.4, 0]), S.ellipsoid([1.85, 2.5, 2.6], [2.1, -.3, 0]), S.ellipsoid([2.9, 2, 1.8], [0, 1.2, -.6]), shaft(1.9, -3)), S.ellipsoid([.95, 2.1, 2], [0, -1.7, 2]), S.ellipsoid([1.2, 1.2, 1], [0, 2.9, 1.6]))),    // the knee's two knobs
    go(S.blend(.8, S.sphere(2.35, [-1.7, .7, .7]), S.limb([-1.7, .7, .2], [1.2, -.5, -2.2], 1.45, 1.8), S.ellipsoid([1.5, 2, 1.7], [2, -.8, -1]), S.sphere(1, [.6, -2.6, -2.2]), shaft(1.7, -3))),                                                                               // the hip's ball and its spur
    go(S.carve(.6, S.blend(.9, S.ellipsoid([3.6, 2.35, 1.5], [0, 0, -.2]), S.ellipsoid([1.4, 1.3, 1.6], [0, 1.7, -1.2]), shaft(1.8, -3)), S.ellipsoid([1.4, 1.5, .7], [-1.75, -.1, 1.5]), S.ellipsoid([1.3, 1.4, .7], [1.75, -.1, 1.5]))),                                                    // the shin's flat top
    go(S.carve(.5, S.blend(1, S.sphere(2.5, [-.3, .3, 0]), S.ellipsoid([1.2, 1.5, 1.3], [1.9, -.7, -.3]), shaft(1.45, -3)), S.limb([1, 1.6, 2], [1.3, -1.9, 1.6], .3, .3))),                                                                                                           // the shoulder's ball
    go(S.cut(S.rough(S.limb([0, 0, 1.2], [0, 0, -12], 1.55, 1.45), .35, 1.1, 21, 2), S.rough(S.limb([0, 0, 4], [0, 0, -4], .85, .6), .25, .8, 23, 2), S.rough(S.plane([-.25, -.1, -1], -.7), .8, .9, 25, 2)), 2.6, 1800)                                                               // a shaft broken through
  ];
}
const chip = seed => { const r = rng(seed); return carve(S.rough(S.both(S.ellipsoid([r.range(.7, 1.5), r.range(.4, .8), r.range(.3, .6)]), S.plane([r.range(-.6, .6), r.range(-1, 1), .5], .35)), .22, .6, seed, 2), [-1.8, -1.2, -1.1], [1.8, 1.2, 1.1], .13, 260); };
// Old bone: ivory, ochre and chalk by whose bone it is; brown where light and rain never came; dust on what looks up.
// holes: how much the spongy inside shows as pores.
async function boneSkin(o, { reach, depth, seed, want, holes }) {
  const p = await grain('marble_rock_02', 2, 40, { turn: 1 }), q = await grain('rock_2', 4, 30), a = blank(), oa = open(o.h, { reach, nx: o.nx, ny: o.ny }), fine = open(o.h, { reach: 9, nx: o.nx, ny: o.ny }), n = noise(9, seed, 5), m = noise(28, seed + 3, 5), far = blur(o.h, reach * .6), r = rng(seed), worn = noise(150, seed + 7, 2);
  const own = Array.from({ length: 4096 }, () => { const t = r(), k = r.range(.70, 1.12); return { c: t < .44 ? [1, .885, .66] : t < .76 ? [.95, .765, .50] : t < .87 ? [.96, .89, .73] : [.62, .45, .275], k, age: r.range(-.25, .3), x: Math.floor(r() * W), y: Math.floor(r() * W) }; });
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, w = own[o.id[i] & 4095], s = (y + w.y & W - 1) * W + (x + w.x & W - 1), pit = clamp((far[i] - o.h[i]) / depth), up = smooth(.1, .8, o.ny[i]) * oa[i], under = smooth(.05, -.8, o.ny[i]), t = o.tag[i];
    const stain = smooth(-.25, .7, n[s] + w.age + .25 * under), g = clamp((1 - oa[i]) * 1.45 + pit * .55 + stain * .34 + m[s] * .12 - .08);                                // (stained in clouds, most of all where it lies against another)
    const shade = w.k * lerp(.045, 1, oa[i] ** 1.5) * lerp(1, .3, pit) * lerp(.66, 1, fine[i]) * p.l[s] ** .6 * q.l[s] ** .4 * lerp(1, .74, stain) * (1 + .1 * up - .16 * under);
    const pore = t ? 0 : smooth(.42, .8, worn[s]) * smooth(-.3, .5, m[s] + n[s] * .5) * holes, col = t ? [1, .87, .60] : w.c, mud = [.40, .245, .125];
    for (let k = 0; k < 3; k++) a.c[i * 3 + k] = lerp(col[k], mud[k], clamp(g * (t ? .7 : 1))) * shade * (t ? 1.06 : 1) * (1 - .5 * pore);
    a.nx[i] = o.nx[i] + (p.nx[s] * .5 + q.nx[s] * .3) * (t ? .3 : 1); a.ny[i] = o.ny[i] + (p.ny[s] * .5 + q.ny[s] * .3) * (t ? .3 : 1); a.r[i] = clamp((t ? .36 : .58) + g * .32 + p.r[s] * .5, .3, .97);
  }
  return level(a, want);
}

/* ---------------------------------------------------------------- the dead: starved bodies posed by their joints (metres; front +z, the hips at 0) */
const X = THREE.Vector3, vec = (...a) => new X(...a), aim = d => vec(...d).normalize();
// Smoothly joined tapered limbs: [ax, ay, az, bx, by, bz, ra, rb, softness]; everything a body needs, and quick to ask.
function flesh(limbs, holes = [], more = null, trunk = 0) {                 // more: what is carved on the first `trunk` limbs alone (the ribs)
  const L = limbs.map(l => { const d = [l[3] - l[0], l[4] - l[1], l[5] - l[2]], q = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 || 1e-9; return [...l.slice(0, 3), ...d, l[6], l[7], l[8] ?? .02, 1 / q]; }), n = L.length;
  return (x, y, z) => {
    let d = 1e3;
    for (let k = 0; k < n; k++) { if (k === trunk && more) d = more(x, y, z, d); const l = L[k], px = x - l[0], py = y - l[1], pz = z - l[2]; let t = (px * l[3] + py * l[4] + pz * l[5]) * l[9]; t = t < 0 ? 0 : t > 1 ? 1 : t; const a = px - l[3] * t, b = py - l[4] * t, c = pz - l[5] * t, v = Math.sqrt(a * a + b * b + c * c) - (l[6] + (l[7] - l[6]) * t), s = l[8], e = v - d; if (e >= s) continue; if (e <= -s) { d = v; continue; } const h = .5 - .5 * e / s; d = d + (v - d) * h - s * h * (1 - h); }

    for (const h of holes) { const px = x - h[0], py = y - h[1], pz = z - h[2], v = h[3] - Math.sqrt(px * px + py * py * (h[4] ?? 1) + pz * pz); if (v > d - .012) { const q = clamp(.5 + .5 * (v - d) / .012); d = d + (v - d) * q + .012 * q * (1 - q); } }
    return d;
  };
}
const fingers = (l, w, dir, palm, curl, r, fan = 1) => {              // a hand at w, reaching along dir, its palm looking to `palm`
  const side = vec().crossVectors(dir, palm).normalize(), P = (a, b, c) => w.clone().addScaledVector(dir, a).addScaledVector(side, b).addScaledVector(palm, c), add = (a, b, ra, rb, s = .008) => l.push([a.x, a.y, a.z, b.x, b.y, b.z, ra, rb, s]);
  add(P(.0, 0, 0), P(.085, -.022, 0), .022, .017, .02); add(P(0, 0, 0), P(.085, .024, 0), .022, .016, .02);
  for (let k = 0; k < 4; k++) { const b = (k - 1.5) * .021, f = (k - 1.5) * .13 * fan * r.range(.6, 1.6), c = curl * r.range(.5, 1.3), a = P(.09, b, 0), m = P(.09 + .045 * Math.cos(c * .6), b + f * .045, .045 * Math.sin(c * .6)), e = P(.09 + .045 * Math.cos(c * .6) + .043 * Math.cos(c * 1.5), b + f * .09, .045 * Math.sin(c * .6) + .043 * Math.sin(c * 1.5)); add(a, m, .0115, .0105); add(m, e, .0105, .0085); }
  add(P(.02, -.026, .005), P(.065, -.066 * (.7 + .3 * fan), .022), .013, .010); add(P(.065, -.066 * (.7 + .3 * fan), .022), P(.10, -.074 * (.7 + .3 * fan), .036), .010, .0085);
};
// pose: { low, high: [pitch, yaw, roll] of the waist and the chest, head: the same, mouth: 0..1, meat: how much is left on
// the bones, arms and legs: [[the upper bone's direction], [the lower one's], curl of the hand or stretch of the foot] left then right }
function figure({ low = [0, 0, 0], high = [0, 0, 0], head = [0, 0, 0], mouth = .7, meat = 1, arms, legs, seed = 1, cell = .0145, count = 9000 }) {
  const r = rng(seed), l = [], holes = [], M = (a, rot) => new THREE.Matrix4().compose(vec(...a), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot, 'YXZ')), vec(1, 1, 1)), at = (m, ...p) => vec(...p).applyMatrix4(m), way = (m, d) => vec(...d).transformDirection(m), add = (a, b, ra, rb = ra, s = .025) => l.push([a.x, a.y, a.z, b.x, b.y, b.z, ra, rb, s]);
  // a limb's flesh: [how far along, radius, pushed aside by] from joint a along d
  const limb = (a, d, aside, prof, s = .02) => { let was = null, n = 0; for (const [t, q, o = 0] of prof) { const p = a.clone().addScaledVector(d, t).addScaledVector(aside, o); if (was) add(was[0], p, was[1], q, n++ ? .006 : s); was = [p, q]; } }, m = meat;
  const hip = M([0, 0, 0], [0, 0, 0]), waist = M([0, .10, -.01], low), chest = waist.clone().multiply(M([0, .13, 0], high)), neck = chest.clone().multiply(M([0, .315, -.02], [head[0] * .45, head[1] * .4, head[2] * .4])), skull = neck.clone().multiply(M([0, .095, .015], [head[0] * .55, head[1] * .6, head[2] * .6]));
  for (const s of [-1, 1]) { add(at(hip, .045 * s, .03, -.02), at(hip, .11 * s, .065, .012), .056, .04, .03); add(at(hip, .055 * s, .0, -.045), at(hip, .08 * s, -.06, -.035), .07 * m, .062 * m, .03); }                                            // hips
  add(at(hip, 0, .05, -.02), at(waist, 0, .03, -.01), .066, .056, .04); add(at(waist, -.035, 0, .0), at(chest, -.045, -.02, .01), .056 * m, .062, .04); add(at(waist, .035, 0, .0), at(chest, .045, -.02, .01), .056 * m, .062, .04);                 // the hollow belly
  for (const s of [-1, 1]) {
    add(at(chest, .05 * s, .02, .005), at(chest, .062 * s, .14, .0), .082, .096, .04); add(at(chest, .062 * s, .14, .0), at(chest, .045 * s, .255, -.005), .096, .064, .04);                                                                          // ribs
    add(at(chest, .02 * s, .295, .05), at(chest, .155 * s, .31, .0), .016, .018, .012); add(at(chest, .055 * s, .265, -.085), at(chest, .08 * s, .14, -.10), .024, .015, .02); add(at(chest, .055 * s, .265, -.08), at(chest, .15 * s, .29, -.045), .021, .026, .02);      // collarbone, shoulder blade
    add(at(chest, .02 * s, .225, .062), at(chest, .115 * s, .24, .045), .030 * m, .032 * m, .025); add(at(chest, .115 * s, .2, -.045), at(chest, .06 * s, -.03, -.045), .030 * m, .026 * m, .03); add(at(neck, .01 * s, .03, -.025), at(chest, .14 * s, .305, -.025), .026 * m, .024 * m, .025);   // breast, flank, nape
  }
  const trunk = l.length;
  for (let k = 0; k < 10; k++) { const t = k / 9, q = t < .4 ? waist : chest, p = at(q, 0, t < .4 ? -.05 + t * .4 : (t - .4) * .5, t < .4 ? -.066 : -.092 + Math.max(0, t - .75) * .1); add(p, p, .0145, .0145, .014); }                              // the spine's knobs
  add(at(chest, 0, .29, -.03), at(neck, 0, .06, .0), .044, .037, .02); for (const s of [-1, 1]) add(at(chest, .02 * s, .29, .045), at(neck, .036 * s, .09, .0), .012, .013, .014);
  const big = 1.06, H = (a, b, ra, rb, s = .015) => add(at(skull, ...a.map(v => v * big)), at(skull, ...b.map(v => v * big)), ra * big, rb * big, s), open = .042 * mouth;                                                                                                                             // the head, a little too large, as a mason would cut it
  H([0, .085, -.025], [0, .093, .015], .080, .072, .03); H([-.028, .02, .056], [.028, .02, .056], .026, .026); for (const s of [-1, 1]) { H([.012 * s, .062, .083], [.047 * s, .057, .066], .012, .011, .01); H([.052 * s, .015, .056], [.03 * s, -.008, .068], .015, .014, .012); H([.056 * s, .012, .03], [.05 * s, -.045 - open, .018], .016, .015, .014); H([.05 * s, -.045 - open, .018], [.012 * s, -.062 - open * 1.5, .062], .015, .017, .014); H([.068 * s, .03, -.005], [.07 * s, .05, -.015], .012, .010, .008); }
  H([0, .05, .088], [0, .018, .107], .008, .012, .008); H([-.02, -.018, .072], [.02, -.018, .072], .013, .013, .008);
  for (const s of [-1, 1]) { const e = at(skull, .033 * s, .044, .106); holes.push([e.x, e.y, e.z, .023]); } if (mouth > .15) { const e = at(skull, 0, -.04 - open * .66, .099); holes.push([e.x, e.y, e.z, .019 + .02 * mouth]); }
  arms.forEach(([u, f, curl = .5], k) => {
    const s = k ? 1 : -1, du = way(chest, aim(u).toArray()).normalize(), df = way(chest, aim(f).toArray()).normalize(), up = Math.max(0, aim(u).y), a = at(chest, (.175 - .025 * up) * s, .28 + .045 * up, -.012), b = a.clone().addScaledVector(du, .30), c = b.clone().addScaledVector(df, .255), hinge = vec().crossVectors(du, df); if (hinge.lengthSq() < .01) hinge.copy(way(chest, [s, 0, .2])); hinge.normalize(); const palm = vec().crossVectors(df, hinge).normalize().negate(), front = vec().crossVectors(hinge, du).normalize();
    add(at(chest, .11 * s, .25, .0), a, .046, .044 * m, .04); add(at(chest, .10 * s, .19, -.02), a.clone().addScaledVector(du, .09), .034 * m, .028 * m, .04);
    limb(a, du, front, [[0, .046 * m], [.07, .044 * m], [.15, .038 * m, .009], [.24, .030, .003], [.30, .031]]); limb(b, df, front, [[0, .031], [.035, .034 * m], [.09, .035 * m, .003], [.17, .026], [.255, .0205]]); fingers(l, c, df, palm, curl, r, r.range(.6, 1.5));
  });
  legs.forEach(([u, f, foot = .3], k) => {
    const s = k ? 1 : -1, a = at(hip, .09 * s, -.01, 0), du = way(hip, aim(u).toArray()).normalize(), df = way(hip, aim(f).toArray()).normalize(), b = a.clone().addScaledVector(du, .44), c = b.clone().addScaledVector(df, .42), bend = vec().crossVectors(du, df), fwd = bend.lengthSq() > .01 ? vec().crossVectors(df, bend).normalize() : way(hip, [0, 0, 1]), t = fwd.clone().multiplyScalar(1 - foot).addScaledVector(df, foot).normalize(), heel = c.clone().addScaledVector(fwd, -.03).addScaledVector(df, .035);
    limb(a, du, fwd, [[-.02, .066 * m], [.08, .073 * m], [.2, .062 * m, .012], [.32, .047 * m, .008], [.41, .042], [.44, .045, .006]], .03); limb(b, df, fwd, [[0, .044], [.05, .042, -.008], [.12, .047 * m, -.020], [.20, .040 * m, -.016], [.30, .027, -.004], [.42, .027]]); add(b.clone().addScaledVector(fwd, .022), c.clone().addScaledVector(fwd, .006), .020, .017, .012);
    add(heel, c.clone().addScaledVector(t, .15).addScaledVector(df, .035), .027, .023, .02); add(c, c.clone().addScaledVector(t, .11).addScaledVector(df, .025), .027, .023, .02); const w = vec().crossVectors(t, df).normalize(); for (let q = -2; q <= 2; q++) { const e = c.clone().addScaledVector(t, .15).addScaledVector(df, .04).addScaledVector(w, q * .014); add(e, e.clone().addScaledVector(t, .045 - Math.abs(q) * .004), .011, .009, .006); }
  });
  const inv = chest.clone().invert().elements, ribs = (x, y, z, d) => { if (d > .03 || d < -.03) return d; const a = inv[0] * x + inv[4] * y + inv[8] * z + inv[12], b = inv[1] * x + inv[5] * y + inv[9] * z + inv[13], c = inv[2] * x + inv[6] * y + inv[10] * z + inv[14]; if (b < -.06 || b > .27 || Math.abs(a) > .17) return d; const k = smooth(-.06, .0, b) * smooth(.27, .2, b) * smooth(.012, .045, Math.abs(a)) * (.75 + .5 * noise3(a * 16, b * 16, c * 16, seed)), w = Math.cos((b + (c + .1) * .55 + Math.abs(a) * .1) * Math.PI * 2 / .039); return d - .0074 * k * w; };
  const f = flesh(l, holes, ribs, trunk), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of l) for (const o of [0, 3]) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], q[o + k] - .1); hi[k] = Math.max(hi[k], q[o + k] + .1); }
  return carve((x, y, z) => { const d = f(x, y, z); return Math.abs(d) > .03 ? d : d + fbm(x * 14, y * 14, z * 14, seed, 2) * .005; }, lo, hi, cell, count);
}
// How the dead stand, hang and climb (back: their backs are to us).
const POSES = [
  { back: 1, meat: 1.2, low: [.1, 0, .1], high: [-.1, .1, .12], head: [-.5, .3, 0], arms: [[[-.25, 1, .15], [.05, 1, .1], .5], [[.8, .35, .35], [-.1, 1, .3], .9]], legs: [[[-.75, .1, .75], [-.1, -1, -.2]], [[.12, -1, -.05], [.05, -1, -.12], .7]] },          // climbing
  { back: 1, low: [.2, .1, -.15], high: [.05, -.2, -.1], head: [-.8, -.2, .2], arms: [[[-.7, .7, .2], [.35, .9, .2], 1], [[.3, .95, .2], [.12, 1, .15], .3]], legs: [[[-.2, -1, .15], [-.1, -.9, -.45], .7], [[.8, -.25, .6], [-.15, -1, .0]]] },
  { meat: 1.12, low: [-.25, 0, .1], high: [-.3, .15, .1], head: [-.6, .3, .2], mouth: 1, arms: [[[-.45, .95, -.1], [.1, 1, .25], .6], [[.35, 1, .1], [.5, .9, .1], .2]], legs: [[[-.2, -1, .1], [-.1, -1, -.2], .6], [[.35, -.8, .5], [0, -1, -.35]]] },       // hanging, crying out
  { meat: 1.15, low: [.5, 0, .1], high: [.6, 0, .1], head: [.5, .2, .1], mouth: .2, arms: [[[-.35, .6, .9], [.75, .6, -.1], 1.2], [[.4, .5, .9], [-.8, .5, -.2], 1.2]], legs: [[[-.3, .55, .9], [-.05, -1, -.15]], [[.3, .5, .9], [.1, -1, -.25]]] },       // huddled, arms over the head
  { low: [-.1, .2, -.1], high: [-.2, .3, -.15], head: [-.3, -.6, .3], mouth: 1, arms: [[[-.7, -.2, .6], [.2, .7, .8], .8], [[.6, .85, .15], [.3, 1, .2], .3]], legs: [[[-.4, -.7, .7], [.1, -1, -.4]], [[.15, -1, 0], [.05, -1, -.1], .6]] },
  { back: 1, meat: 1.25, low: [.7, 0, -.1], high: [.5, .1, 0], head: [.3, .3, 0], mouth: .3, arms: [[[-.5, .3, .9], [.1, .2, 1], .7], [[.3, -.8, .6], [-.1, -.9, .4], .5]], legs: [[[-.2, -.6, .8], [-.05, -.8, -.6]], [[.25, -.9, .3], [.05, -.9, -.45]]] },    // bent over the next one
  { back: 1, meat: 1.1, low: [-.1, 0, 0], high: [-.25, 0, .05], head: [-.9, 0, 0], arms: [[[-.35, 1, .1], [-.05, 1, .05], .2], [[.4, 1, .1], [-.1, 1, .1], .3]], legs: [[[-.12, -1, 0], [-.05, -1, -.1], .8], [[.15, -1, .05], [.05, -1, -.25], .7]] },        // both arms up
  { low: [.15, .3, .2], high: [.1, .4, .2], head: [.1, .8, .2], mouth: .5, arms: [[[-.6, -.6, .4], [.8, .1, .7], .8], [[.75, .3, .4], [-.7, .65, .3], 1]], legs: [[[-.5, .2, .8], [.3, -1, .1]], [[.4, -.9, .3], [-.1, -.9, -.4]]] },                             // an arm across the face
  { back: 1, meat: 1.2, low: [.1, -.2, .3], high: [.0, -.3, .25], head: [-.2, -.7, .2], mouth: .8, arms: [[[-.9, .2, .3], [-.35, .9, .2], 1], [[.45, -.8, .3], [.3, -.4, .9], .8]], legs: [[[-.85, -.1, .5], [.2, -1, -.1]], [[.5, -.8, .3], [.3, -.9, -.3], .6]] },
  { meat: 1.05, low: [-.3, 0, -.15], high: [-.35, -.1, -.1], head: [-.9, .1, -.1], mouth: 1, arms: [[[-.8, .3, -.1], [-.3, .9, .3], .5], [[.6, -.75, -.1], [.35, -.8, .4], .4]], legs: [[[-.35, -.95, -.1], [.1, -.95, -.35], .6], [[.45, -.7, .5], [.05, -1, -.3]]] },   // thrown back
  { meat: 1.1, low: [.35, -.2, 0], high: [.3, -.1, .1], head: [-.7, -.1, .1], mouth: 1, arms: [[[-.3, .35, .9], [-.1, .75, .7], .4], [[.35, .55, .8], [.1, .9, .5], .3]], legs: [[[-.3, -.75, .6], [0, -.7, -.75], .8], [[.25, -.95, .1], [.05, -.9, -.5], .8]] },          // reaching out of the wall
  { back: 1, meat: 1.05, low: [.45, .3, .2], high: [.4, .3, .2], head: [.7, .4, .2], mouth: .2, arms: [[[-.5, .8, .5], [.8, .5, .2], 1.2], [[.4, .75, .6], [-.85, .4, .3], 1.2]], legs: [[[-.3, .25, 1], [-.1, -.8, -.7]], [[.35, -.1, 1], [.05, -.85, -.6]]] },            // folded up, its back to us
  { meat: 1.2, low: [.05, .5, .1], high: [0, .5, .15], head: [-.4, .5, .3], mouth: 1, arms: [[[-.2, .5, .9], [.3, .9, .3], .7], [[.4, -.5, -.6], [.3, -.8, .3], .6]], legs: [[[-.25, -.4, .95], [-.1, -.9, -.5]], [[.2, -1, -.2], [.05, -.85, -.6], .8]] },                      // sideways, one knee up
  { back: 1, low: [.25, -.4, -.1], high: [.15, -.5, -.2], head: [-.3, -.8, -.2], mouth: .9, arms: [[[-.1, .9, .5], [.2, .95, .25], .3], [[.7, .1, .7], [.1, .9, .5], .8]], legs: [[[-.1, -.9, .5], [0, -.95, -.3]], [[.45, .1, .9], [.1, -1, -.15]]] }
];

/* ---------------------------------------------------------------- what is grown or run: lines drawn into pictures that wrap */
// Draws one line along points [x, y, radius] (pixels, y down) and calls fn(i, q, r, t, side) once for each pixel it covers:
// q how far from its middle (0..1), r its radius there, t how far along (0..1), side -1..1 across.
const near1 = new Float32Array(N).fill(9), atR = new Float32Array(N), atT = new Float32Array(N), atS = new Float32Array(N);
function line(P, fn) {
  const hit = [], n = P.length - 1;
  for (let k = 0; k < n; k++) {
    const [ax, ay, ar] = P[k], [bx, by, br] = P[k + 1], dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy || 1e-6, big = Math.max(ar, br, .7) + 1, len = Math.sqrt(l);
    for (let y = Math.floor(Math.min(ay, by) - big); y <= Math.max(ay, by) + big; y++) for (let x = Math.floor(Math.min(ax, bx) - big); x <= Math.max(ax, bx) + big; x++) {
      const t = clamp(((x - ax) * dx + (y - ay) * dy) / l), px = x - ax - dx * t, py = y - ay - dy * t, r = Math.max(.7, ar + (br - ar) * t), q = Math.sqrt(px * px + py * py) / r; if (q >= 1) continue;
      const i = (y & W - 1) * W + (x & W - 1); if (near1[i] === 9) hit.push(i); if (q < near1[i]) { near1[i] = q; atR[i] = r; atT[i] = (k + t) / n; atS[i] = (px * dy - py * dx) / len / r; }
    }
  }
  for (const i of hit) { fn(i, near1[i], atR[i], atT[i], atS[i]); near1[i] = 9; }
}
const over1 = (a, b, k) => { const e = (b - a) / k; return e >= 1 ? b : e <= -1 ? a : (a + b) / 2 + (b - a) * e / 2 + k * (1 - e * e) / 4; };       // the higher of two, joined softly
// A picture pulled long: read kx times as fast across, ky down (whole numbers keep it seamless), pushed about by `push`.
const pull = (a, kx, ky, push = null, amp = 0) => F(i => tap(a, (i % W) * kx + (push ? push[i] * amp : 0), Math.floor(i / W) * ky));
// A wandering line downward: from (x, y), `len` long, radius by fn(t).
function runPath(r, x, y, len, rad, { wander = .12, step = 8, slope = 0 } = {}) { const P = [], n = Math.max(3, Math.ceil(len / step)); let v = slope, px = x; for (let k = 0; k <= n; k++) { P.push([px, y + k * len / n, rad(k / n)]); v = v * .9 + slope * .1 + r.range(-1, 1) * wander; px += v * len / n; } return P; }
// Veins. A trunk runs right through the tile and meets itself again (n tiles down, m across), swaying; branches leave it
// to both sides, fork, thin and fade. Returns lines, the trunk's first.
function veins(r, x, y, down, over, rad, { every = 70, fork = .1, thin = .972, wild = .13, min = .9, step = 8, spread = .7, sway = 60, max = 90 } = {}) {
  const out = [], K = 160, p1 = r() * 6.28, p2 = r() * 6.28, L = Math.hypot(down, over) * W, sx = down * W / L, sy = -over * W / L, trunk = Array.from({ length: K + 1 }, (_, k) => { const t = k / K * Math.PI * 2, e = sway * (Math.sin(t + p1) + .45 * Math.sin(3 * t + p2) + .2 * Math.sin(7 * t + p1 * 3)); return [x + over * W * k / K + sx * e, y + down * W * k / K + sy * e, rad * (1 + .18 * Math.sin(2 * t + p2))]; });
  const grow = (x, y, a, q, n = 0) => { const P = [[x, y, q]]; let bend = 0; for (let k = 0; k < max && q > min; k++) { bend = bend * .75 + r.range(-1, 1) * wild; a += bend; x += Math.cos(a) * step; y += Math.sin(a) * step; q *= thin; P.push([x, y, q]); if (r() < fork) { const s = r() < .5 ? -1 : 1; grow(x, y, a + s * r.range(.45, 1) * spread, q * r.range(.55, .85), n + 1); a -= s * .2; q *= .92; } } if (P.length > 2) { P[P.length - 1][2] *= .3; out.push(P); } };
  let run = 0; for (let k = 1; k < K; k++) { const [ax, ay] = trunk[k - 1], [bx, by] = trunk[k]; run += Math.hypot(bx - ax, by - ay); if (run > every * r.range(.6, 1.4)) { run = 0; const s = r() < .5 ? -1 : 1; grow(bx, by, Math.atan2(by - ay, bx - ax) + s * r.range(.5, 1.1), trunk[k][2] * r.range(.4, .75)); } }
  return [trunk, ...out.sort((a, b) => b[0][2] - a[0][2])];
}

// All of one grey-green stone, and grown out of it: a bed of run stone fills what lies between them and takes some of them
// back. Pitted, black where they lie on one another, pale where water has worn them.
async function stoneDead(o) {
  const px = W / TILE.dead, warp = noise(3, 13, 3), low = noise(3, 12, 3), mid = noise(8, 14, 3), pleat = pull(noise(7, 15, 3), 3, 1, warp, 110), bed = F(i => (-.80 + .26 * low[i] + .12 * mid[i] + .17 * (1 - Math.abs(pleat[i])) ** 2.2) * px), sb = slope(blur(bed, 1), 1), h = new Float32Array(N), nx = new Float32Array(N), ny = new Float32Array(N), k = 5;
  for (let i = 0; i < N; i++) { const w = smooth(-k, k, bed[i] - o.h[i]); h[i] = over1(o.h[i], bed[i], k); nx[i] = lerp(o.nx[i], sb.nx[i], w); ny[i] = lerp(o.ny[i], sb.ny[i], w); }
  const g = await grain('rock_08', 2, 40), q = await grain('rock_2', 4, 30), a = blank(), oa = open(h, { reach: 66, nx, ny }), near = open(h, { reach: 12, nx, ny }), far = blur(h, 40), n = noise(6, 71, 5), run = pull(noise(30, 72, 4), 4, 1, warp, 40);
  for (let i = 0; i < N; i++) {
    const pit = clamp((far[i] - h[i]) / 42), up = smooth(.1, .8, ny[i]), green = clamp(.45 + n[i] * .22 + pit * .5), top = smooth(-.85, .05, h[i] / px);                      // (the further in, the darker: that is what reads from afar)
    const deep = (1 - oa[i]) * .6 + pit * .5, v = .035 + lerp(.035, 1, oa[i] ** 1.7) * lerp(1, .3, pit) * lerp(.5, 1, near[i]) * lerp(.34, 1.15, top) * g.l[i] ** .6 * q.l[i] ** .35 * (1 + .25 * up * oa[i]) * (1 + .16 * n[i] + .16 * run[i]), c = [lerp(1.03, .82, green), lerp(1, 1.02, green), lerp(.91, .90, green)].map((w, e) => lerp(w, [.66, 1.03, 1.02][e], clamp(deep)));      // (the deepest dark is still a colour)
    for (let e = 0; e < 3; e++) a.c[i * 3 + e] = c[e] * v;
    a.nx[i] = nx[i] + g.nx[i] * .35 + q.nx[i] * .3; a.ny[i] = ny[i] + g.ny[i] * .35 + q.ny[i] * .3; a.r[i] = clamp(lerp(.96, .74 + g.r[i] * .6 - smooth(.2, .9, run[i]) * .14, oa[i] * (1 - pit)), .3, 1);      // (no lamp glints in a hole)
  }
  return level(even(a), .16);
}

/* ---------------------------------------------------------------- the eight */
export const SURFACES = {
  async skulls() {
    const T = TILE.skulls, b = table(T), r = rng(41), lay1 = skullKit(), rows = 10, cols = 8, cm = .0172, chips = [1, 2, 3, 4].map(chip), knobs = knuckles(), crown = cranium({ cell: .4 }); let id = 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i + (j & 1) * .5 + .25 + r.range(-.07, .07)) * T / cols, y = (j + .5 + r.range(-.1, .1)) * T / rows, t = r(), kind = t < .28 ? 0 : t < .54 ? 1 : t < .8 ? 2 : t < .9 ? 3 : 4, s = cm * r.range(.92, 1.08);
      const away = r(), yaw = away < .07 ? Math.PI + r.range(-.7, .7) : away < .17 ? r.pick([-1, 1]) * r.range(.9, 1.5) : r.range(-.45, .45);
      lay1(b, kind, turn([x, y, r.range(-.05, .025)], [away < .12 ? r.range(0, .5) : r.range(-.22, .22), yaw, r.range(-.2, .2)], [s * r.range(.95, 1.05), s, s]), id++, r, { jawed: away > .12 && r() < .24 ? 1 : 0, gaps: r() < .15 ? 1 : r.range(.08, .5) });
      if (r() < .8) stamp(b, knobs[Math.floor(r() * 4)], turn([x + T / cols / 2 + r.range(-.02, .02), y + r.range(-.05, .06), r.range(-.13, -.08)], [r.range(-.3, .3), r.range(-.3, .3), r() * 6.28], cm * r.range(.8, 1.05)), id++);      // (what shows between them: more of the dead, further in)
      stamp(b, crown, turn([x + r.range(-.05, .05), y + T / rows * .5, -.17 + r.range(-.02, .02)], [r.range(-.4, .8), r() * 6.28, r.range(-.4, .4)], s), id++);
    }
    for (let k = 0; k < 900; k++) stamp(b, chips[k & 3], turn([r() * T, r() * T, r.range(-.14, -.05)], [r() * 6, r() * 6, r() * 6], .011 * r.range(.6, 1.9)), id + k % 300, 0);
    return boneSkin(seen(b, -.2), { reach: 70, depth: 70, seed: 5, want: .385, holes: .6 });
  },
  async femurs() {
    const T = TILE.femurs, b = table(T), r = rng(17), K = knuckles(), rows = 22, cols = 17, chips = [5, 6].map(chip); let id = 1;
    const lay1 = (x, y, z, s, k) => stamp(b, K[k], turn([x, y, z], [r.range(-.2, .2), r.range(-.2, .2), r.range(-.45, .45) + (r() < .5 ? Math.PI : 0)], [s * (r() < .5 ? -1 : 1), s, s]), id++), kind = () => { const t = r(); return t < .5 ? 0 : t < .72 ? 1 : t < .86 ? 2 : t < .965 ? 3 : 4; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const x = (i + (j & 1) * .5 + r.range(-.07, .07)) * T / cols, y = (j + .5 + r.range(-.17, .17)) * T / rows, q = kind();
      lay1(x, y, r.range(-.024, .016), .0134 * r.range(.88, 1.08) * [1, 1.06, 1.06, 1.14, 1.1][q], q);
      lay1(x + T / cols * .5, y + r.range(-.01, .01), r.range(-.075, -.05), .0125 * r.range(.8, 1.05), kind());                              // (another behind every gap)
    }
    for (let k = 0; k < 500; k++) stamp(b, chips[k & 1], turn([r() * T, r() * T, r.range(-.07, -.035)], [r() * 6, r() * 6, r() * 6], .006 * r.range(.6, 1.6)), id + k % 200);
    return boneSkin(seen(b, -.11), { reach: 40, depth: 44, seed: 9, want: .385, holes: 1 });
  },
  async wax() {
    const r = rng(7), slow = pull(noise(4, 3, 3), 2, 1), a = blank(), pore = noise(90, 26, 2), tone = new Float32Array(N); let h = F(i => slow[i] * 9);
    for (let k = 0; k < 760; k++) {                                                                                     // runs over runs: the last are the thinnest and lie on top
      const f = Math.min(1, k / 520), w = (k < 520 ? lerp(27, 6, f ** .6) : r.range(1.8, 4.5)) * r.range(.7, 1.3), len = r.range(.16, .8) * W * lerp(1.1, .75, f), lift = r.range(0, 5) + f * 8, own = r.range(-1, 1);
      if (k === 200 || k === 360) h = blur(h, k === 200 ? 3 : 1);                                                          // (the old runs have melted into one another)
      const P = runPath(r, r() * W, r() * W, len, t => w * (lerp(.35, .78, smooth(0, .3, t)) + .44 * smooth(1 - w * 6 / len, 1 - w * 1.3 / len, t)), { wander: .012, step: 6 });
      line(P, (i, q, R1, t) => { const up = smooth(0, .3, t), v = slow[i] * 6 + lift * up + Math.sqrt(1 - q * q) * R1 * lerp(.2, 1, up); if (v > h[i]) tone[i] = lerp(tone[i], own, up * smooth(1, .7, q)); h[i] = over1(h[i], v, 3); });
    }
    { const m = blur(h, 1); h = F(i => (h[i] + m[i]) / 2); } const s = slope(h, 1), oa = open(h, { reach: 60, ...s }), n = noise(5, 21, 5), soot = pull(noise(7, 23, 3), 7, 1), lee = pull(noise(5, 24, 4), 2, 1), body = blur(h, 14), tint = blur(tone, 3);
    for (let i = 0; i < N; i++) {
      const thick = clamp((h[i] - body[i]) / 14, -1, 1), up = smooth(.12, .8, s.ny[i]), dirt = clamp(smooth(-.1, 1, soot[i]) * smooth(-.4, .7, lee[i]) * .8 + up * .55 + (1 - oa[i]) * .35 - .04) * .85, k = lerp(.30, 1, oa[i] ** 1.15) * (1 + .06 * n[i] + .05 * pore[i] + .07 * tint[i]);
      const lit = clamp(oa[i] * .85 + thick * .3), c = [1, lerp(.66, .86, lit) - .015 * tint[i], lerp(.27, .595, lit) - .03 * tint[i]];      // (light goes into wax: its shadows are honey, never black)
      for (let q = 0; q < 3; q++) a.c[i * 3 + q] = c[q] * k * lerp(1, [.36, .32, .28][q], dirt);
      a.nx[i] = s.nx[i] * .95 + pore[i] * .012; a.ny[i] = s.ny[i] * .95; a.r[i] = clamp(.33 + dirt * .5 + n[i] * .07, .22, .9);
    }
    return level(even(a), .55);
  },
  async flow() {
    const r = rng(19), warp = noise(3, 61, 4), low = noise(3, 62, 3), a = blank(), g = await grain('rock_2', 4, 40), tone = new Float32Array(N), tip = new Float32Array(N); let h = F(i => low[i] * 24);
    // Lobe over lobe, as if a fall had frozen: each swells as it comes down and hangs over the one below.
    for (let k = 0; k < 330; k++) {
      const f = k / 330, w = lerp(80, 13, f ** .7) * r.range(.7, 1.3), len = Math.max(w * 2.6, r.range(.24, .72) * W), own = r.range(-1, 1), lift = lerp(42, 22, f) * r.range(.7, 1.3); if (k === 90 || k === 200) h = blur(h, k === 90 ? 4 : 2);
      const P = runPath(r, r() * W, r() * W, len, t => w * lerp(.35, 1, smooth(0, .85, t)), { wander: .022, step: 8 });
      line(P, (i, q, R1, t) => { const v = low[i] * 22 + lift * t * t + Math.sqrt(1 - q * q) * R1 * .62 * smooth(0, .5, t), top = smooth(-3, 3, v - h[i]) * smooth(0, .25, t); tone[i] = lerp(tone[i], own, top); tip[i] = lerp(tip[i], t, top); h[i] = over1(h[i], v, 6); });
    }
    const big = blur(h, 2), flute = pull(noise(5, 63, 2), 5, 1, warp, 60), much = noise(4, 64, 4), lie = F(i => Math.floor(i / W) / W * 40 + warp[i] * 1.6 + (big[i] - low[i] * 22) * .07);
    for (let i = 0; i < N; i++) h[i] = big[i] + (1 - Math.abs(flute[i])) ** 2 * 5 + (.5 + .5 * Math.sin(lie[i] * 6.283)) ** .7 * 2.4 * smooth(-.1, .5, much[i]);      // (little dams of lime, one below the other, in places)
    const s = slope(h, 1), oa = open(h, { reach: 70, ...s }), near = open(h, { reach: 10, ...s }), streak = pull(noise(7, 66, 3), 5, 1, warp, 60), wide = pull(noise(4, 68, 3), 4, 1, warp, 40), wet = pull(noise(5, 67, 4), 2, 1);
    for (let i = 0; i < N; i++) {
      const pale = smooth(-.75, .95, tone[i] * .42 + (tip[i] - .5) * .8 + streak[i] * .26 + wide[i] * .40 + (near[i] - .85) * 1.5), w = smooth(-.3, .4, wet[i] - pale * .3), rust = smooth(.0, .8, wide[i] * .8 - streak[i] * .6 + tone[i] * .3);
      const k = lerp(.05, 1, oa[i] ** 1.6) * lerp(.5, 1, near[i]) * lerp(.17, 1.45, pale) * g.l[i] ** .14 * lerp(1.05, .76, w), c = [lerp(.72, 1.06, pale), lerp(.83, 1, pale), lerp(.82, .78, pale)]; for (let q = 0; q < 3; q++) a.c[i * 3 + q] = c[q] * lerp(1, [1.12, .92, .60][q], rust * .6) * k;
      a.nx[i] = s.nx[i] + g.nx[i] * lerp(.25, .05, w); a.ny[i] = s.ny[i] + g.ny[i] * lerp(.25, .05, w); a.r[i] = clamp(lerp(.46, .13, w) + g.r[i] * .2 + (1 - oa[i]) * .1, .08, .9);
    }
    return level(even(a), .18);
  },
  async flesh() {
    const r = rng(23), low = noise(3, 31, 3), warp = noise(4, 32, 4), kind = new Float32Array(N), a = blank(), g = await grain('rock_2', 4, 30), h = F(i => low[i] * 14 - 10);
    for (let k = 0; k < 520; k++) { const f = k / 520, w = lerp(44, 9, f ** .55) * r.range(.7, 1.3), len = r.range(.45, 1.2) * W * lerp(1, .6, f), own = r(), P = runPath(r, r() * W, r() * W, len, t => w * Math.sin(Math.PI * lerp(.04, .96, t)) ** .7 + 1, { wander: .022, step: 9 }); line(P, (i, q, R1, t) => { const v = low[i] * 14 + lerp(-8, 6, Math.sin(Math.PI * t)) + f * 5 + Math.sqrt(1 - q * q) * R1 * .8; if (v > h[i]) kind[i] = own; h[i] = over1(h[i], v, 1.5); }); }      // bundles, thick in the middle, their ends under others
    const fibre = pull(noise(32, 33, 4), 6, 1, warp, 240), fine = pull(noise(48, 35, 3), 10, 1, warp, 300), body = blur(h, 12), fatN = pull(noise(5, 36, 5), 3, 1, warp, 90), skinN = pull(noise(4, 39, 4), 2, 1, warp, 130), lob = noise(44, 37, 2), fat = F(i => smooth(.16, .5, fatN[i] * .75 + (body[i] - h[i]) * .055)), fell = F(i => smooth(.12, .6, skinN[i]) * smooth(-.6, .6, fine[i] + fibre[i] * .6 + .35));
    const flat = blur(h, 5); for (let i = 0; i < N; i++) h[i] = lerp(h[i] + fibre[i] * 1.6 * (1 - fell[i] * .8) + fine[i] * .5, flat[i] + 1 - Math.abs(lob[i]) * 5, fat[i]);
    const under = blur(h, 3), vein = new Float32Array(N), old = new Float32Array(N); [[1, 0, 5.6], [1, 1, 4.8], [1, -1, 5], [2, 1, 4.2]].forEach(([d, e, w], j) => { for (const P of veins(r, r() * W, r() * W, d, e, w, { every: 95, fork: .07, thin: .978, min: 1.1, wild: .10 })) line(P, (i, q, R1) => { h[i] = Math.max(h[i], under[i] + Math.sqrt(1 - q * q) * R1 * 1.3 + .5); const m = smooth(1, .5, q); if (m > vein[i]) { vein[i] = m; old[i] = j & 1; } }); });
    const s = slope(h, 1), oa = open(h, { reach: 60, ...s }), near = open(h, { reach: 9, ...s }), n = noise(5, 38, 5);
    for (let i = 0; i < N; i++) {
      const k = lerp(.07, 1, oa[i] ** 1.5) * lerp(.55, 1, near[i]) * (1 + .3 * fibre[i] * (1 - fat[i])) * (1 + .22 * n[i]) * g.l[i] ** .2, m = [lerp(.27, .50, kind[i]), lerp(.045, .105, kind[i]), lerp(.045, .075, kind[i])], f = [1.04, .60, .31], v = old[i] ? [.19, .055, .08] : [.40, .05, .04], sheen = [.62, .42, .36];
      for (let q = 0; q < 3; q++) a.c[i * 3 + q] = lerp(lerp(lerp(m[q], sheen[q], fell[i] * .38), f[q] * .75, fat[i] * .8), v[q], vein[i] * .85) * k;
      a.nx[i] = s.nx[i]; a.ny[i] = s.ny[i]; a.r[i] = clamp(.24 + fat[i] * .1 - fell[i] * .06 + (1 - oa[i]) * .2 + n[i] * .07, .12, .7);
    }
    return level(even(a), .06);
  },
  async hide() {
    const r = rng(29), warp = noise(3, 41, 4), wa2 = noise(5, 42, 4), a = blank(), g = await grain('brown_leather', 2, 40), h = new Float32Array(N), low = noise(3, 43, 3), thinN = noise(4, 47, 4), vein = new Float32Array(N), crease = pull(noise(18, 45, 3), 3, 1, wa2, 90);
    for (let i = 0; i < N; i++) h[i] = low[i] * 20;
    for (let k = 0; k < 130; k++) {                                                                                     // drawn tight: long folds that rise and die away, leaning as the pull turns
      const w = r.range(5, 24), len = r.range(.3, .95) * W, P = [], x0 = r() * W, y0 = r() * W, lean = .30 * Math.sin(x0 / W * 6.283 + 1) + .16 * Math.sin(y0 / W * 6.283) + r.range(-.09, .09); for (let q = 0; q <= 40; q++) { const t = q / 40; P.push([x0 + lean * len * t + Math.sin(t * 3.14) * len * .05 * lean, y0 + len * t, w * (.35 + .65 * Math.sin(Math.PI * t))]); }
      line(P, (i, q, R1, t) => { h[i] += (1 - q * q) ** 2 * Math.sin(Math.PI * t) * w * .44; });
    }
    for (let i = 0; i < N; i++) h[i] += (1 - Math.abs(crease[i])) ** 6 * 2.2;
    const base = blur(h, 3); [[1, 0, 5], [0, 1, 4.6], [1, 1, 4.8], [1, -1, 4.4], [2, 1, 4], [1, -2, 4.2], [1, 0, 4], [0, 1, 3.6]].forEach(([d, e, w]) => { for (const P of veins(r, r() * W, r() * W, d, e, w, { every: 64, fork: .13, thin: .97, wild: .13, min: .75, sway: 95 }))      // (many of one size, so that none is seen again next door)
      line(P, (i, q, R1) => { h[i] = Math.max(h[i], base[i] + Math.sqrt(1 - q * q) * R1 * .8); vein[i] = Math.max(vein[i], smooth(1, .3, q) * smooth(.5, 2.6, R1)); }); });
    const s = slope(h, 1), oa = open(h, { reach: 70, ...s }), n = noise(5, 46, 5), halo = blur(vein, 6);
    for (let i = 0; i < N; i++) {
      const t = smooth(-.75, .75, thinN[i] + low[i] * .35), k = lerp(.12, 1, oa[i] ** 1.3) * (1 + .18 * n[i]) * g.l[i] ** .7 * lerp(.80, 1.12, t), c = [lerp(.56, .78, t), lerp(.31, .47, t), lerp(.21, .29, t)], v = [.15, .055, .07], m = clamp(vein[i] * .5 + halo[i] * .55);      // (where it is thin, light comes through)
      for (let q = 0; q < 3; q++) a.c[i * 3 + q] = lerp(c[q], v[q], m) * k; a.nx[i] = s.nx[i] + g.nx[i] * .4; a.ny[i] = s.ny[i] + g.ny[i] * .4; a.r[i] = clamp(.44 + n[i] * .1 + (1 - oa[i]) * .25 - vein[i] * .1, .2, .85);
    }
    return level(even(a), .12);
  },
  async silk() {
    const r = rng(37), warp = noise(3, 51, 4), wa2 = noise(5, 57, 2), a = blank(), v = new Float32Array(N).fill(.10), felt = pull(noise(20, 52, 4), 4, 1, warp, 260), web = pull(noise(5, 53, 5), 2, 1, warp, 190), web2 = pull(noise(4, 58, 5), 2, 1, wa2, 120), billow = pull(noise(5, 54, 3), 3, 1, warp, 230), h = F(i => -16 + billow[i] * 9);
    const sheet = (m0, th, lift, shine) => { for (let i = 0; i < N; i++) { const e = m0[i] + felt[i] * .16, m = smooth(th, th + .3, e) * .78, rim = smooth(th - .02, th + .1, e) * smooth(th + .3, th + .12, e); v[i] = lerp(v[i], shine * (1 + felt[i] * .3 + rim * .25), m); h[i] = lerp(h[i], lift + billow[i] * 13 + felt[i] * 1.6 + rim * 2, m); } };
    sheet(web, -.42, -8, .46);
    const draw = (n, from, to, thick) => { for (let k = 0; k < n; k++) {                                                    // threads by the thousand; all of them hang along the same folds
      const f = k / n, rope = r() < thick, w = rope ? r.range(2.6, 6) : r.range(.7, 1.5), across = r() < .1, len = r.range(.3, 1.1) * W, lift = lerp(from, to, f) + r.range(-2, 2), b = r.range(.42, .9) * lerp(.75, 1.1, f), x = r() * W, y = r() * W, sag = r.range(.04, .22), dip = r.range(-.25, .25), P = [];
      const S1 = across ? 30 : 72; for (let q = 0; q <= S1; q++) { const t = q / S1, px = across ? x + t * len * .6 : x, py = across ? y + Math.sin(Math.PI * t) * len * sag + t * len * dip : y + t * len, push = across ? 0 : tap(warp, px, py) * 80 + tap(wa2, px, py) * 9; P.push([px + push, py, w * (rope ? 1 - .45 * Math.sin(Math.PI * t) : 1)]); }
      line(P, (i, q, R1, t) => { const m = smooth(1, .2, q) * smooth(0, .08, t) * smooth(1, .92, t) * (rope ? .95 : .62); v[i] = lerp(v[i], b, m); h[i] = lerp(h[i], Math.max(h[i], lift + billow[i] * 12 + Math.sqrt(1 - q * q) * R1), m); });
    } };
    draw(700, -12, -4, .04); sheet(web2, -.02, -2, .58); draw(620, -4, 3, .06);
    for (let k = 0; k < 240; k++) { const x = r() * W, y = r() * W, w = r.range(1.5, 5); line([[x, y, w], [x + r.range(-3, 3), y + r.range(2, 9), w * .7]], (i, q) => { const m = smooth(1, .3, q) * .9; v[i] = lerp(v[i], r() < .5 ? .5 : .32, m * .8); h[i] += (1 - q * q) * w * .8; }); }      // (what was caught, wrapped small)
    const s = slope(h, .9), oa = open(h, { reach: 46, ...s }), n = noise(4, 55, 5), dust = pull(noise(9, 56, 5), 2, 1, warp, 60);
    for (let i = 0; i < N; i++) { const k = v[i] * lerp(.16, 1, oa[i] ** 1.35) * (1 + .14 * n[i]), d = clamp(smooth(-.1, .9, dust[i]) * .75 + (1 - oa[i]) * .6); for (let q = 0; q < 3; q++) a.c[i * 3 + q] = k * lerp([1, .97, .86][q], [.62, .50, .345][q], d); a.nx[i] = s.nx[i]; a.ny[i] = s.ny[i]; a.r[i] = clamp(.68 + d * .25, .4, .97); }
    return level(even(a), .40);
  },
  async dead() {
    const T = TILE.dead, b = table(T), r = rng(83), bodies = POSES.map((p, k) => ({ ...p, m: figure({ ...p, seed: 31 + k }) })), at = (x, y, z) => new THREE.Matrix4().makeTranslation(x, y, z), about = (x, y, z) => turn([0, 0, 0], [x, y, z]); let id = 1, last = -1;
    // Three layers, the deepest closest packed. They climb in streams that sway over the wall; some come out of the stone
    // toward us, some are on their way down.
    for (const [rows, cols, z, s0, s1] of [[10, 11, -.62, .95, 1.1], [9, 10, -.38, .95, 1.12], [7, 8, -.1, 1, 1.2]]) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      let k; do k = Math.floor(r() * bodies.length); while (k === last || (bodies[k].back && r() < .4)); last = k;                       // (more faces than backs)
      const p = bodies[k], x = (i + (j & 1) * .5 + r.range(-.3, .3)) * T / cols, y = (j + r.range(-.3, .3)) * T / rows, u = x / T * Math.PI * 2, v = y / T * Math.PI * 2, t = r(), out = r() < .22 ? r.range(.5, 1) : r.range(-.25, .3), s = r.range(s0, s1);
      const roll = .5 * Math.sin(u + 1.3 * Math.sin(v)) + .22 * Math.sin(2 * v + 1) + r.range(-.35, .35) + (t < .1 ? Math.PI : t < .2 ? r.pick([-1, 1]) * r.range(.9, 1.4) : 0);
      stamp(b, p.m, at(x, y, z + r.range(-.12, .12) - (out > .4 ? .3 : 0)).multiply(about(0, 0, roll)).multiply(about(out, 0, 0)).multiply(turn([0, 0, 0], [0, (p.back ? Math.PI : 0) + r.range(-.8, .8), 0], [r() < .5 ? -s : s, s, s])), id++);
    }
    return stoneDead(seen(b, -1.2));
  }
};

if (process.argv[1] === new URL(import.meta.url).pathname) {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SURFACES), PACK = { silk: { q: [68, 62], relief: .7 }, dead: { q: [76, 72], relief: .3 }, wax: { q: [84, 84], relief: 0 }, flow: { q: [80, 80], relief: 0 } };
  for (const name of names) { if (!SURFACES[name]) { console.error('no such surface:', name); process.exitCode = 1; continue; } await write(name, await SURFACES[name](), PACK[name]); }
}
