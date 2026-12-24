// The vault over the country of The Hollow Heart, modelled here in numbers and lit once and for all: one piece of ceiling,
// 1024 m by 1024 m, that public/abyss/vault.js hangs over the whole land. It is the inside of a chest turned to stone: a
// backbone runs north and south through its middle (x = 0, over the Processional), eight ribs leave it on either side,
// and between them hang the old muscles, run over with flowstone, hollowed by water, and full of glow-worms.
//   public/textures/abyss/vault/rock-<2048|1024>.webp   the light on the rock (square root), as the worms throw it: baked,
//       with what is wet, pale or in a crack. u: x from -512 to 512, v: z from 0 to 1024 (row 0 is z 0). Repeats in z;
//       in x, vault.js goes back and forth between 160 and 512 m, where all runs straight (SEAMS).
//   public/textures/abyss/vault/form-<1024|512>.webp    four pictures one under the other: how far the rock hangs down
//       (LOW .. HIGH metres), how thick the worms sit, and the surface's slope, east and south (128: level).
// Heights are metres below (+) or above (-) the vault's level. Everything is grey in the files: channels of one lossy
// colour picture bleed into each other.
//
// usage: node scripts/abyss/vault.mjs [--half]     (--half: half as fine and four times as fast, to try things; OUT: another place)
import fs from 'node:fs'; import path from 'node:path';
import { sharp, REPO } from '../plain/tools.mjs';
const OUT = path.resolve(process.env.OUT || path.join(REPO, 'public/textures/abyss/vault')), half = process.argv.includes('--half');
const SIZE = 1024, N = half ? 1024 : 2048, M = N / 2, CELL = SIZE / N, LOW = -32, HIGH = 56, SEAMS = [160, 512], T0 = Date.now(), say = s => console.log(((Date.now() - T0) / 1000).toFixed(1) + ' s', s);
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, ease = (a, b, v) => { v = clamp((v - a) / (b - a)); return v * v * (3 - 2 * v); }, bump = v => Math.exp(-v * v);
const smax = (a, b, k) => { const h = clamp(.5 + .5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); };

/* ---------------------------------------------------------------- noise that closes on itself after 1024 m in z */
let seed = 20261; const rnd = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const PERM = new Uint8Array(1024), GX = new Float32Array(256), GZ = new Float32Array(256);
{ const p = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 1024; i++) PERM[i] = p[i & 255]; for (let i = 0; i < 256; i++) { const a = rnd() * 6.283185; GX[i] = Math.cos(a) * 1.5; GZ[i] = Math.sin(a) * 1.5; } }
// Waves `a` metres long east to west and `b` north to south (b is bent so that it goes into 1024 a whole number of times). -1..1
function wave(x, z, a, b, salt) {
  const per = Math.max(1, Math.round(SIZE / b)), u = x / a + 400, v = z / SIZE * per + per * 4, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, j0 = j % per, j1 = (j + 1) % per, s = f * f * f * (f * (f * 6 - 15) + 10), t = g * g * g * (g * (g * 6 - 15) + 10);
  const at = (p, q) => PERM[PERM[(p & 255) + salt & 1023] + (q & 255) + (q >> 8) * 7], A = at(i, j0), B = at(i + 1, j0), C = at(i, j1), D = at(i + 1, j1);
  const n0 = GX[A] * f + GZ[A] * g, n1 = GX[B] * (f - 1) + GZ[B] * g, n2 = GX[C] * f + GZ[C] * (g - 1), n3 = GX[D] * (f - 1) + GZ[D] * (g - 1), p = n0 + (n1 - n0) * s, q = n2 + (n3 - n2) * s; return p + (q - p) * t;
}
const fbm = (x, z, a, oct, salt, b = a, keep = .5) => { let s = 0, k = 1, m = 0; for (let o = 0; o < oct; o++) { s += wave(x, z, a, b, salt + o * 37) * k; m += k; k *= keep; a /= 2; b /= 2; } return s / m; };
// Cells `a` by `b` metres: how much farther the second middle is than the first (0 on the seams), the first, and a number of its own.
const cellOut = [0, 0, 0];
function cells(x, z, a, b, salt) {
  const per = Math.round(SIZE / b), u = x / a + 400, v = z / SIZE * per + per * 4, i = Math.floor(u), j = Math.floor(v); let f1 = 9, f2 = 9, id = 0;
  for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) { const h = PERM[PERM[(i + p & 255) + salt] + ((j + q) % per & 255)], dx = i + p + .5 + GX[h] * .27 - u, dz = j + q + .5 + GZ[h] * .27 - v, d = dx * dx + dz * dz; if (d < f1) { f2 = f1; f1 = d; id = h; } else if (d < f2) f2 = d; }
  cellOut[0] = Math.sqrt(f2) - Math.sqrt(f1); cellOut[1] = Math.sqrt(f1); cellOut[2] = PERM[id + 91] / 255; return cellOut;
}

/* ---------------------------------------------------------------- the bones */
// Rib k on one side: where its middle runs, s metres from the backbone. It leaves southward, then swings a little and
// always runs straight across the two seams, so that vault.js can turn round there unseen.
const SIDES = [0, 1].map(side => Array.from({ length: 8 }, (_, k) => ({ at: k * 128 + (rnd() - .5) * 26, sweep: 30 + rnd() * 16, a: (rnd() - .5) * 26, b: (rnd() - .5) * 15, c: (rnd() - .5) * 9, w: 11 + rnd() * 3.6, deep: 23 + rnd() * 8, turn: rnd() < .5 ? -1 : 1, salt: Math.floor(rnd() * 200) + side * 8 + k,
  gap: k === 2 && side === 0 ? [238, 292] : k === 5 && side === 1 ? [330, 372] : k === 7 && side === 1 ? [196, 214] : null })));      // three of them have been broken
// Vertebra k, from one gap to the next: which holes its vessels went in by, where its furrow runs, how waisted it is.
const SPINE = Array.from({ length: 8 }, () => ({ waist: 10 + rnd() * 6, furrow: (rnd() - .5) * 16, long: .16 + rnd() * .3, mid: (rnd() - .5) * .7, holes: Array.from({ length: 1 + Math.floor(rnd() * 3) }, () => [(rnd() - .5) * 44, (rnd() - .5) * 74, 1.8 + rnd() * 2.6]) }));
const ribZ = (r, s) => { const t = clamp((s - SEAMS[0]) / (SEAMS[1] - SEAMS[0])) * Math.PI; return r.at + r.sweep * (1 - Math.exp(-Math.min(s, SEAMS[0]) / 52)) * 1.05 + r.a * (1 - Math.cos(t)) * .5 + r.b * (1 - Math.cos(t * 2)) + r.c * (1 - Math.cos(t * 4)); };
const H = new Float32Array(N * N), BONE = new Float32Array(N * N), WORM = new Float32Array(N * N), PALE = new Float32Array(N * N);

for (let i = 0; i < N; i++) {
  const X = (i + .5) * CELL - SIZE / 2, s = Math.abs(X), set = SIDES[X < 0 ? 0 : 1];
  // this column's ribs, north to south, with the first and last once more on the other side of the repeat
  const ribs = set.map(r => ({ r, z: ((ribZ(r, s) % SIZE) + SIZE) % SIZE })).sort((a, b) => a.z - b.z), line = [{ ...ribs[7], z: ribs[7].z - SIZE }, ...ribs, { ...ribs[0], z: ribs[0].z + SIZE }];
  for (const q of line) {
    const e = wave(X, q.r.at, 60, 512, q.r.salt), head = bump((s - 40) / 20), broke = q.r.gap; q.w = q.r.w * (1 + .16 * e + .55 * head - .1 * bump((s - 88) / 26)); q.d = q.r.deep * (1 + .12 * e) + 5 * head;
    q.d -= 9 * ease(120, 20, s) * (1 - head);
    q.open = broke ? ease(broke[0] - 7, broke[0] + 3, s) * ease(broke[1] + 7, broke[1] - 3, s) : 0;
  }
  let k = 0;
  for (let j = 0; j < N; j++) {
    const Z = (j + .5) * CELL, o = j * N + i; while (k < line.length - 2 && line[k + 1].z <= Z) k++;
    const A = line[k], B = line[k + 1], span = B.z - A.z, q = (Z - A.z) / span, mid = 1 - (2 * q - 1) ** 2;
    const wx = X + fbm(X, Z, 150, 2, 11) * 22, wz = Z + fbm(X, Z, 150, 2, 53) * 22;
    let near = 9; for (const R of [A, B]) near = Math.min(near, Math.abs(Z - R.z) / R.w);
    /* what hangs between the ribs: arched up from one to the next, old muscle in slanting bundles */
    const big = fbm(wx, wz, 256, 3, 90), lean = wx * .42 + wz, cross = wx - wz * .42;
    let web = 4 - 19 * Math.pow(mid, .8) - 8 * big;
    const bundle = 1 - Math.abs(wave(wx, lean, 30, 128, 130)), strand = 1 - Math.abs(wave(wx, lean, 9.5, 73, 170)); web += (bundle * bundle * bundle * 6.5 + strand * strand * 1.5) * (.35 + .65 * mid);
    // sinews spun from bone to bone, and hollows the water has bored upward
    const net = cells(wx, wz, 74, 93, 200), sinew = bump(net[0] * 5.2), hollow = net[2] > .6 ? ease(.5, .08, net[1]) * ease(.02, .2, net[0]) * ease(1.25, 2.4, near) : 0; web += sinew * (9.5 + 6 * big) - hollow * 16;
    const mesh = cells(wx + 7, wz, 23, 34.1, 310), thread = bump(mesh[0] * 5.6); web += thread * 2.6 * (.35 + .5 * sinew + .5 * ease(-.1, .5, big));
    // water has run over it all
    const run = fbm(wx, wz, 14, 3, 410, 14, .42), fine = fbm(X, Z, 3.4, 2, 470); web += run * 1.8 + fine * .22;
    /* the ribs */
    let bone = -99;
    for (const R of [A, B]) {
      const w = R.w * (1 + .07 * wave(X, Z, 31, 34, R.r.salt + 300)), t = (Z - R.z) / w, a = Math.abs(t); if (a > 1.25) continue;
      // broad above, a keel below that wanders from side to side, a groove beside it where the vessels ran
      const keel = R.r.turn * (.16 + .2 * Math.sin(s / 64 + R.r.salt)); let d = (R.d - 3) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, a), 2.3)), .62) * (1 - .1 * t * R.r.turn);
      d += 4.4 * Math.exp(-Math.abs(t - keel) / .17) - 2.8 * bump((t - keel + R.r.turn * .47) / .12) - 1.1 * bump((t - keel - R.r.turn * .4) / .07);
      d += wave(X, Z - R.z, 38, 3.2, 520) * .5 + wave(X, Z - R.z, 15, 1.6, 560) * .22;                      // grain, along it
      if (R.open > 0) { const jag = wave(X, Z, 7, 5, 600) * .5 + wave(X, Z, 2.6, 2.4, 640) * .25; d -= 40 * ease(.3, .75, R.open + jag * R.open * (1 - R.open) * 4); }
      if (d > bone) bone = d;
    }
    /* the backbone */
    let spine = -99;
    if (s < 92) {
      const e = (Z - SIDES[0][0].at - 46) / 128 + 8, B = SPINE[Math.floor(e) % 8], v = 2 * (e % 1) - 1, wide = 45 - B.waist * (1 - Math.pow(Math.abs(v), 2.6)) + 1.6 * wave(X, Z, 26, 26, 700), t = s / wide, disc = bump(v < 0 ? (v + 1) / .055 : (v - 1) / .055);
      if (t < 1.2) {
        spine = (40 + 6 * Math.pow(Math.abs(v), 4)) * Math.pow(Math.max(0, 1 - Math.pow(Math.min(1, t), 2.4)), .52);
        spine -= 16 * disc * (1 - .3 * t) - 4.5 * bump((Math.abs(v) - .87) / .04) * (1 - t);                    // the gaps between, with a lip on each side
        spine -= 5 * bump((X - B.furrow - 4 * wave(X, Z, 64, 64, 720)) / 3.4) * bump((v - B.mid) / B.long);
        for (const [hx, hz, hr] of B.holes) spine -= hr * 2.4 * bump(Math.hypot(X - hx, v * 64 - hz) / hr);        // where vessels went in
        spine += wave(X, Z, 3.1, 34, 740) * .6 + wave(X, Z, 9, 9, 760) * .8 + wave(X, Z, 1.8, 14, 780) * .3 + 1.6 * wave(X, Z, 21, 37, 790);
      }
      // wings that reach out to the ribs' heads
      const reach = bump((Math.abs(v) - .74) / .16) * ease(88, 40, s); spine = smax(spine, 48 * reach - 34 + wave(X, Z, 8, 8, 800) * .8, 5);
    }
    const hard = smax(bone, spine, 6), h = smax(web, hard, 8), isBone = ease(-3, 4, hard - web);
    H[o] = h; BONE[o] = isBone;
    PALE[o] = clamp(.5 + .5 * wave(wx, wz, 27, 27, 830) + .35 * run + .4 * sinew);
    /* glow-worms: clouds, a river of them down the east side of the backbone, another far out in the west; they like
       hollows and the shelter beside a bone, and hardly sit on the bone itself */
    const cloud = ease(-.02, .5, fbm(wx + 90, wz, 205, 4, 870) + .1), lump = ease(-.28, .42, fbm(wx, wz, 36, 3, 930)), wisp = ease(-.1, .5, fbm(wx, wz, 12, 2, 970));
    const r1 = X - 112 - 46 * Math.sin(Z / SIZE * Math.PI * 2 + .6) - 17 * Math.sin(Z / SIZE * Math.PI * 6 + 2) + 20 * wave(X, Z, 90, 93, 990), r2 = X + 330 + 58 * Math.sin(Z / SIZE * Math.PI * 2 + 3.4) + 24 * Math.sin(Z / SIZE * Math.PI * 4) + 26 * wave(X, Z, 90, 93, 1010);
    const river = Math.max(bump(r1 / 34) + .5 * bump(r1 / 78), .8 * bump(r2 / 30) + .4 * bump(r2 / 72));
    let g = Math.max(cloud * .62, river) * (.14 + .86 * lump) * (.4 + .6 * wisp) * 1.4 + .045 + .085 * lump * lump;
    g *= lerp(1, .13, isBone); g += (.28 * bump((near - 1.22) / .2) * lump + hollow * .5 * (.4 + .6 * lump)) * (1 - isBone); g *= 1 - .5 * sinew;
    WORM[o] = clamp(g);
  }
}
say('bones, sinews, worms');

/* ---------------------------------------------------------------- what the water left hanging */
// A cone at (x, z), r metres wide at its root and l long, its sides fluted n times.
function drip(x, z, r, l, n, turn, pow) {
  for (let j = Math.floor((z - r) / CELL); j <= (z + r) / CELL; j++) for (let i = Math.max(0, Math.floor((x - r) / CELL)); i <= Math.min(N - 1, (x + r) / CELL); i++) {
    const dx = (i + .5) * CELL - x, dz = (j + .5) * CELL - z, a = Math.atan2(dz, dx), d = Math.hypot(dx, dz) / r / (1 + (n ? .07 * Math.cos(a * n + turn) + .05 * Math.cos(a * (n * 2 + 1)) : 0)); if (d >= 1) continue;
    const o = (j % N + N) % N * N + i; H[o] += l * Math.pow(1 - d, pow) * ease(1, .86, d); PALE[o] = clamp(PALE[o] + .3 * (1 - d)); WORM[o] *= .4 + .6 * d;
  }
}
const at = (x, z) => (Math.floor(z / CELL) % N + N) % N * N + clamp(Math.floor((x + SIZE / 2) / CELL), 0, N - 1);
{
  const small = [], step = 6.4, n = SIZE / step;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = (i + rnd()) * step - 512, z = (j + rnd()) * step, o = at(x, z), crest = H[o] - (H[at(x - 5, z)] + H[at(x + 5, z)] + H[at(x, z - 5)] + H[at(x, z + 5)]) / 4, a = rnd(), b = rnd(), herd = ease(-.05, .45, wave(x, z, 47, 51, 1050)); if (a < (.1 + .75 * herd) * ease(-1.2, 1.6, crest) * (BONE[o] > .5 ? .4 : 1)) small.push([x + 512, z, .8 + 1.9 * b * b, b]); }
  for (const [x, z, r, b] of small) drip(x, z, r, r * (2.2 + 2.6 * b), 0, 0, 1.35);
  // great ones, one or two to a bay, off the middle; each with its brood
  let great = 0;
  for (let k = 0; k < 150 && great < 42; k++) { const x = rnd() * 1000 - 500, z = rnd() * SIZE, o = at(x, z); if (Math.abs(x) < 76 || BONE[o] > .1 || H[o] < -9) continue; great++; const r = 5 + rnd() * 5.5; drip(x + 512, z, r, r * (1.9 + rnd() * 1.5), 5 + Math.floor(rnd() * 4), rnd() * 6, 1.5); for (let q = 0; q < 7; q++) { const a = rnd() * 6.28, d = r * (.7 + rnd() * .9), t = 1.4 + rnd() * 2.2; drip(x + 512 + Math.cos(a) * d, z + Math.sin(a) * d, t, t * (2 + rnd() * 3), 0, 0, 1.3); } }
  say(small.length + ' small stones hanging, ' + great + ' great ones');
}

/* ---------------------------------------------------------------- light */
const shrink = (src, n) => { const m = n / 2, out = new Float32Array(m * m); for (let y = 0; y < m; y++) for (let x = 0; x < m; x++) { const o = y * 2 * n + x * 2; out[y * m + x] = (src[o] + src[o + 1] + src[o + n] + src[o + n + 1]) / 4; } return out; };
// (the east and west rims are held, north and south run on)
function blur(src, n, r) { let a = Float32Array.from(src), b = new Float32Array(n * n); for (let pass = 0; pass < 2; pass++) { for (let y = 0; y < n; y++) { const o = y * n, v = x => a[o + clamp(x, 0, n - 1)]; let s = 0; for (let i = -r; i <= r; i++) s += v(i); for (let x = 0; x < n; x++) { b[o + x] = s / (2 * r + 1); s += v(x + r + 1) - v(x - r); } } for (let x = 0; x < n; x++) { const v = y => b[(y % n + n) % n * n + x]; let s = 0; for (let i = -r; i <= r; i++) s += v(i); for (let y = 0; y < n; y++) { a[y * n + x] = s / (2 * r + 1); s += v(y + r + 1) - v(y - r); } } } return a; }
const h1 = shrink(H, N), g1 = shrink(WORM, N), cell = SIZE / M, near = blur(g1, M, 3), wide = blur(g1, M, Math.round(12 / cell));
// Every point looks out in twelve directions, as far as 90 m: how much of the open below it sees past what hangs lower, and
// how much light comes to it from the worms on what it does see.
const open = new Float32Array(M * M), lit = new Float32Array(M * M), STEPS = [1, 2, 3.5, 6, 10, 16, 26, 42, 66, 90].map(v => v / cell), DIRS = 12;
for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
  const o = y * M + x, h0 = h1[o], sx = (h1[y * M + Math.min(M - 1, x + 1)] - h1[y * M + Math.max(0, x - 1)]) / (2 * cell), sz = (h1[(y + 1) % M * M + x] - h1[(y + M - 1) % M * M + x]) / (2 * cell), l = 1 / Math.sqrt(1 + sx * sx + sz * sz); let seen = 0, light = 0;
  for (let d = 0; d < DIRS; d++) {
    const a = (d + ((x * 7 + y * 3) % 5) / 5) / DIRS * 6.283185, ca = Math.cos(a), sa = Math.sin(a), tilt = -(sx * ca + sz * sa); let top = -tilt;      // (top: how steeply the rock stands in this direction)
    top = Math.max(-1.5, top);
    for (let k = 0; k < STEPS.length; k++) {
      const r = STEPS[k], X = Math.round(x + ca * r), Z = (Math.round(y + sa * r) % M + M) % M; if (X < 0 || X >= M) break;
      const q = Z * M + X, up = (h1[q] - h0) / (r * cell); if (up < top - .04) continue; if (up > top) top = up;
      const inv = 1 / Math.sqrt(1 + up * up), face = (tilt + up) * inv * l; if (face > 0) light += (k < 3 ? g1 : k < 6 ? near : wide)[q] * (face + .05); else light += wide[q] * .04;
    }
    const t = Math.max(0, top); seen += 1 / (1 + t * t);
  }
  open[o] = seen / DIRS; lit[o] = light / DIRS;
}
say('light');
const soft = blur(H, N, Math.round(1.5 / CELL)), softer = blur(H, N, Math.round(5 / CELL)), rock = Buffer.alloc(N * N); let sum = 0, over = 0;
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const o = y * N + x, u = clamp((x + .5) / 2 - .5, 0, M - 1.001), v = (y + .5) / 2 - .5, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, a = (j + M) % M * M + i, b = (j + 1) % M * M + i, two = f => (f[a] * (1 - fu) + f[a + 1] * fu) * (1 - fv) + (f[b] * (1 - fu) + f[b + 1] * fu) * fv;
  const sx = (H[y * N + Math.min(N - 1, x + 1)] - H[y * N + Math.max(0, x - 1)]) / (2 * CELL), sz = (H[(y + 1) % N * N + x] - H[(y + N - 1) % N * N + x]) / (2 * CELL), l = 1 / Math.sqrt(1 + sx * sx + sz * sz);
  const ao = two(open), light = two(lit), edge = clamp((H[o] - soft[o]) * .55 + (H[o] - softer[o]) * .10, -.75, .8), bone = BONE[o];
  // bone is pale, muscle dark, flowstone between the two in bands; damp stands in the cracks and shines on the lips
  const stone = lerp(.30 + .34 * ease(.35, .95, PALE[o]), .86, bone) * (1 + edge * (edge > 0 ? .75 : .95)), wet = Math.max(0, wave((x + .5) * CELL, (y + .5) * CELL, 2.1, 5, 1100) - .25) * .5 * (1 - bone);
  // (and what is only a hand deep: pits in the bone, crackle and ripples on the rock, wide enough apart to be seen from below)
  const px = (x + .5) * CELL, pz = (y + .5) * CELL, crust = cells(px, pz, 5.1, 5.12, 420), line = bump(crust[0] * 9), rough = fbm(px, pz, 4.6, 3, 1130, 4.6, .7), skin = bone > .5 ? 1 + .26 * wave(px, pz, 4.4, 2, 1160) + .22 * rough - .35 * ease(.42, .15, crust[1]) * (crust[2] > .72 ? 1 : 0) : 1 + .62 * rough - .30 * line * ease(-.1, .5, wave(px, pz, 60, 64, 1190));
  const c = stone * skin * (ao * ao * (.05 + .05 * l + .045 * bone) + light * 1.9 + WORM[o] * .2) + wet * light * 1.4; sum += c; if (c > 1) over++; rock[o] = Math.round(255 * Math.sqrt(clamp(c)));
}
say(`mean light ${(sum / N / N).toFixed(3)}, too bright ${(over / N / N * 100).toFixed(2)} %`);

/* ---------------------------------------------------------------- the files */
const form = Buffer.alloc(M * M * 4), h2 = blur(h1, M, 1); let lo = 99, hi = -99;
for (let y = 0; y < M; y++) for (let x = 0; x < M; x++) {
  const o = y * M + x, sx = (h2[y * M + Math.min(M - 1, x + 1)] - h2[y * M + Math.max(0, x - 1)]) / (2 * cell), sz = (h2[(y + 1) % M * M + x] - h2[(y + M - 1) % M * M + x]) / (2 * cell), l = 1 / Math.sqrt(1 + sx * sx + sz * sz); lo = Math.min(lo, h1[o]); hi = Math.max(hi, h1[o]);
  form[o] = Math.round(255 * clamp((h1[o] - LOW) / (HIGH - LOW))); form[M * M + o] = Math.round(255 * g1[o]); form[M * M * 2 + o] = Math.round(128 - 127 * sx * l); form[M * M * 3 + o] = Math.round(128 - 127 * sz * l);
}
say(`hangs from ${lo.toFixed(1)} to ${hi.toFixed(1)} m`);
fs.mkdirSync(OUT, { recursive: true });
const save = async (name, img, w, h, W2, H2, quality) => { const f = path.join(OUT, name); await sharp(img, { raw: { width: w, height: h, channels: 1 } }).resize(W2, H2, { kernel: 'mitchell' }).webp({ quality, effort: 5 }).toFile(f); say(f + ' ' + (fs.statSync(f).size / 1024 | 0) + ' KB'); };
if (!half) await save('rock-2048.webp', rock, N, N, 2048, 2048, 86);
await save('rock-1024.webp', rock, N, N, 1024, 1024, 80);
// (each of the four is made smaller by itself, or they would run into each other at their rims)
const quarter = async n => Buffer.concat(await Promise.all([0, 1, 2, 3].map(k => sharp(form.subarray(k * M * M, (k + 1) * M * M), { raw: { width: M, height: M, channels: 1 } }).resize(n, n, { kernel: 'mitchell' }).toColourspace('b-w').raw().toBuffer())));
if (!half) await save('form-1024.webp', await quarter(1024), 1024, 4096, 1024, 4096, 86);
await save('form-512.webp', await quarter(512), 512, 2048, 512, 2048, 84);
