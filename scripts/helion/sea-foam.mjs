// The skin of the Standing Sea (public/helion/sea.js), made from numbers: seamless, one tile 111 m wide on the wave and,
// a second time, 14 m wide for what is near.
//   public/textures/helion/sea_foam/f-<size>.webp   R: the lace of foam, G: long marble streaks, B: fine froth and bubbles
//   public/textures/helion/sea_foam/n-<size>.webp   R, G: the normal's x (along the wave) and y (up the face), B: how thick
//       the water is there (clouds in the glass), for the light that comes through it
//
//   node scripts/helion/sea-foam.mjs        (OUT=<dir> writes elsewhere)
import fs from 'node:fs'; import path from 'node:path';
import { sharp, REPO } from '../plain/tools.mjs';
const OUT = process.env.OUT || path.join(REPO, 'public/textures/helion/sea_foam'), W = 1024, N = W * W;
fs.mkdirSync(OUT, { recursive: true });
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177); h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const mod = (a, n) => ((a % n) + n) % n;
// Gradient noise that repeats after px, py cells; about -1..1.
function perlin(u, v, px, py, s) {
  const x = u * px, y = v * py, ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const g = (i, j) => { const a = hash(mod(ix + i, px), mod(iy + j, py), s) * Math.PI * 2; return Math.cos(a) * (fx - i) + Math.sin(a) * (fy - j); };
  const q = t => t * t * t * (t * (t * 6 - 15) + 10), sx = q(fx), sy = q(fy), a = g(0, 0), b = g(1, 0), c = g(0, 1), d = g(1, 1);
  return (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy) * 1.5;
}
const fbm = (u, v, px, py, s, n = 4) => { let a = 0, k = 1, t = 0; for (let i = 0; i < n; i++) { a += perlin(u, v, px << i, py << i, s + i * 17) * k; t += k; k *= .5; } return a / t; };
// Cells: the distance to the border between the two nearest, in cells.
function border(u, v, px, py, s) {
  const x = u * px, y = v * py, ix = Math.floor(x), iy = Math.floor(y); let bx = 0, by = 0, best = 9;
  const at = (i, j) => { const cx = mod(ix + i, px), cy = mod(iy + j, py); return [ix + i + .1 + .8 * hash(cx, cy, s) - x, iy + j + .1 + .8 * hash(cx, cy, s + 5) - y]; };
  for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const [dx, dy] = at(i, j), d = dx * dx + dy * dy; if (d < best) { best = d; bx = dx; by = dy; } }
  let e = 9; for (let j = -2; j < 3; j++) for (let i = -2; i < 3; i++) { const [dx, dy] = at(i, j), wx = dx - bx, wy = dy - by, l = Math.hypot(wx, wy); if (l < 1e-6) continue; e = Math.min(e, ((bx + dx) * wx + (by + dy) * wy) / 2 / l); }
  return e;
}
const lace = new Float32Array(N), streak = new Float32Array(N), froth = new Float32Array(N), high = new Float32Array(N), thick = new Float32Array(N);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
  const u = x / W, v = 1 - y / W, i = y * W + x;                                    // (v up the face)
  // the water was drawn upward as it stood up: everything is pulled long, and wanders
  const wx = fbm(u, v, 5, 3, 11) * .075 + fbm(u, v, 19, 9, 12, 3) * .016, wy = fbm(u, v, 4, 3, 13) * .09, U = u + wx, V = v + wy;
  const open = smooth(-.34, .30, fbm(u, v, 4, 2, 21, 4)), some = fbm(u, v, 14, 6, 22, 3);
  // three nets of foam, one in the meshes of the other; torn where the water is open
  const e1 = border(U, V, 13, 5, 31), e2 = border(U + wx * .6, V, 31, 13, 32), e3 = border(U, V, 71, 34, 33);
  const w1 = .035 + .10 * smooth(-.2, .5, some), w2 = .05 + .13 * open;
  const l1 = 1 - smooth(w1 * .35, w1 * 1.7, e1), l2 = 1 - smooth(w2 * .25, w2 * 1.5, e2), l3 = 1 - smooth(.05, .28, e3);
  lace[i] = clamp(Math.max(l1 * (.45 + .55 * open), l2 * (.12 + .75 * open) * (.65 + .35 * l3)) + l3 * .20 * open * open);
  // streaks: threads that run up the face, bundled
  const S = fbm(U + wx, V * 1, 26, 2, 41, 4), T = fbm(U + wx, V, 60, 4, 42, 3), bundle = smooth(-.25, .35, fbm(U, V, 7, 2, 43, 3));
  streak[i] = clamp(Math.pow(clamp(1 - Math.abs(S) * 3.1), 2.2) * (.35 + .65 * bundle) + Math.pow(clamp(1 - Math.abs(T) * 3.4), 3) * .5 * bundle);
  // froth: bubbles of many sizes, more of them on the lace
  const b1 = 1 - smooth(.0, .32, border(u, v, 120, 120, 51)), b2 = hash(x >> 1, y >> 1, 52);
  froth[i] = clamp(.42 * b1 + .30 * b2 + .5 * smooth(-.4, .6, fbm(u, v, 32, 32, 53, 4)) - .1);
  // the glass itself: long facets where it froze, like the inside of a shell
  const f1 = fbm(U, V, 9, 3, 61, 3), f2 = 1 - Math.abs(fbm(U + wx, V, 17, 4, 62, 3)) * 2;
  high[i] = f1 * 1.3 + f2 * .55 + lace[i] * .26 + streak[i] * .06 + fbm(u, v, 48, 40, 63, 3) * .07;
  thick[i] = clamp(.5 + .75 * fbm(U, V, 6, 2, 71, 5) + .18 * S);
}
const spread = f => { let a = 1e9, b = -1e9; for (const v of f) { if (v < a) a = v; if (v > b) b = v; } for (let i = 0; i < N; i++) f[i] = (f[i] - a) / (b - a); };
spread(thick);
const F = Buffer.alloc(N * 3), M = Buffer.alloc(N * 3);
for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
  const i = y * W + x, gx = (high[y * W + (x + 1) % W] - high[y * W + (x + W - 1) % W]) * 26, gy = (high[((y + W - 1) % W) * W + x] - high[((y + 1) % W) * W + x]) * 26, l = Math.hypot(gx, gy, 1);
  F[i * 3] = lace[i] * 255; F[i * 3 + 1] = streak[i] * 255; F[i * 3 + 2] = froth[i] * 255;
  M[i * 3] = 127.5 - gx / l * 127; M[i * 3 + 1] = 127.5 - gy / l * 127; M[i * 3 + 2] = thick[i] * 255;
}
for (const s of [1024, 512]) for (const [n, b] of [['f', F], ['n', M]]) {
  let img = sharp(b, { raw: { width: W, height: W, channels: 3 } }); if (s < W) img = img.resize(s, s, { kernel: 'lanczos3' });
  const file = path.join(OUT, `${n}-${s}.webp`); await img.webp({ quality: n === 'n' ? 88 : 82, effort: 5, smartSubsample: true }).toFile(file); console.log(file, fs.statSync(file).size / 1024 | 0, 'KB');
}
if (process.env.SHEET) for (const [k, f] of [['lace', lace], ['streak', streak], ['froth', froth], ['thick', thick], ['high', high]]) { const g = Buffer.alloc(N); let a = 1e9, b = -1e9; for (const v of f) { a = Math.min(a, v); b = Math.max(b, v); } for (let i = 0; i < N; i++) g[i] = (f[i] - a) / (b - a) * 255; await sharp(g, { raw: { width: W, height: W, channels: 1 } }).resize(640).png().toFile(path.join(process.env.SHEET, k + '.png')); }
