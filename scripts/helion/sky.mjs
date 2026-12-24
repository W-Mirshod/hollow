// Helion's sky. Everything in it is drawn toward the stopped sun as if that were a drain, so its pictures are laid out round
// the sun, not round the zenith.
//
// The clouds are torn out of photographs of real skies (Poly Haven, CC0; their tone-mapped pictures are kept
// in RAW_DIR/polyhaven-skies and fetched when they are missing): Furry Clouds, Rocky Ridge and Scythian Tombs for the ice, Overcast Soil and Mud Road for the
// banks. Each is laid flat on the cloud's own plane, cut into rags and smeared along the wind. The corona and its flames are
// drawn from numbers alone.
//
//   public/textures/helion/sky_drain/veil-<width>.webp     the high ice: hairs and hooked tails of cirrus
//   public/textures/helion/sky_drain/bank-<width>.webp     the torn banks under it: red how thick, green how much of the sun's
//                                                          light comes through to there (blue repeats green)
//       across: the angle round the sun, once round. Down: the logarithm of the distance from it (of the tangent of half the
//       angle), pi of it, then it begins again. Laid out so, one texel is as wide as it is high everywhere, a shift down is a
//       flow into the sun, a shear is a whirl round it, and neither ever shows a seam. The one point where such a picture
//       tears, opposite the sun, lies under the southern horizon.
//   public/textures/helion/sky_corona/corona-2048.webp     round a black sun. Across: the angle; down: the first ROWS_IN rows the
//       corona's light from the limb out to REACH suns (cube root of it, over the rule in at()), the last ones the flames
//       that stand on the limb (0 to FLAME suns high).
//
// usage: node scripts/helion/sky.mjs [veil|bank|corona]      (OUT: another place for the results)
import fs from 'node:fs'; import path from 'node:path';
import { sharp, REPO, RAW_DIR } from '../plain/tools.mjs';
const OUT = path.resolve(process.env.OUT || path.join(REPO, 'public/textures/helion')), what = process.argv[2] || 'all', TAU = Math.PI * 2;
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); }, step = (a, b, v) => ease((v - a) / (b - a)), mod = (a, n) => ((a % n) + n) % n;
const say = f => console.log(f, (fs.statSync(f).size / 1024 | 0) + ' KB');
const at = (...p) => { const f = path.join(OUT, ...p); fs.mkdirSync(path.dirname(f), { recursive: true }); return f; };

/* ---------- noise that closes on itself both ways ---------- */
const hash = (a, b, s) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(s | 0, 1274126177); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// A field of w x h numbers -1..1 with nx by ny swells in it (gradient noise).
function swell(w, h, nx, ny, salt, out = new Float32Array(w * h), gain = 1) {
  const gx = new Float32Array(nx * ny), gy = new Float32Array(nx * ny); for (let i = 0; i < nx * ny; i++) { const a = hash(i % nx, i / nx | 0, salt) * TAU; gx[i] = Math.cos(a); gy[i] = Math.sin(a); }
  const X = Array.from({ length: w }, (_, x) => { const u = (x + .5) / w * nx, i = Math.floor(u), f = u - i; return [i % nx, (i + 1) % nx, f, f * f * f * (f * (f * 6 - 15) + 10)]; });
  for (let y = 0; y < h; y++) {
    const v = (y + .5) / h * ny, j = Math.floor(v), g = v - j, t = g * g * g * (g * (g * 6 - 15) + 10), a = (j % ny) * nx, b = ((j + 1) % ny) * nx;
    for (let x = 0; x < w; x++) {
      const [i, k, f, s] = X[x], p = gx[a + i] * f + gy[a + i] * g, q = gx[a + k] * (f - 1) + gy[a + k] * g, r = gx[b + i] * f + gy[b + i] * (g - 1), c = gx[b + k] * (f - 1) + gy[b + k] * (g - 1);
      const m = p + (q - p) * s, n = r + (c - r) * s; out[y * w + x] += (m + (n - m) * t) * 1.5 * gain;
    }
  }
  return out;
}
// Several of them, each half as strong and twice as fine.
function swells(w, h, nx, ny, salt, n, fall = .5) { const out = new Float32Array(w * h); let g = 1; for (let i = 0; i < n; i++, g *= fall, nx *= 2, ny *= 2) swell(w, h, nx, ny, salt + i * 17, out, g); return out; }
// Reads a field at texel coordinates, wrapped.
function read(f, w, h, x, y) { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = mod(i, w), b = mod(i + 1, w), c = mod(j, h) * w, d = mod(j + 1, h) * w; return (f[c + a] * (1 - u) + f[c + b] * u) * (1 - v) + (f[d + a] * (1 - u) + f[d + b] * u) * v; }
function resize(f, w, h, W, H) { const o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) o[y * W + x] = read(f, w, h, (x + .5) / W * w - .5, (y + .5) / H * h - .5); return o; }
function spread(f) { const s = Float32Array.from(f).sort(), q = k => s[Math.floor(k * (s.length - 1))]; return q; }

// The wind: how far aside (texels a texel) one is carried on the way out from the sun. Long bends, small ones in them.
function wind(w, h, bend, salt) { const f = new Float32Array(w * h); swell(w, h, 5, 2, salt, f, bend); swell(w, h, 11, 5, salt + 1, f, bend * .55); swell(w, h, 26, 13, salt + 2, f, bend * .26); return f; }
// Smears `src` along the wind: a texel gathers what lies outward of it (dir 1) or inward (-1), thinning by e in `len` texels.
// (every pass doubles the way: row n of the way is row n / 2 of the way from where row n / 2 of it ended)
function smear(src, w, h, blow, len, dir) {
  let a = Float32Array.from(src), o = new Float32Array(w * h), way = Float32Array.from(blow, v => v * dir), next = new Float32Array(w * h);
  for (let n = 1; n < len * 3; n *= 2) {
    const k = Math.exp(-n / len), s = 1 / (1 + k);
    for (let y = 0; y < h; y++) {
      const r = mod(y + n * dir, h) * w, q = y * w;
      for (let x = 0; x < w; x++) {
        const m = way[q + x], px = x + m, i = Math.floor(px), t = px - i, i1 = mod(i, w), i0 = i1 ? i1 - 1 : w - 1, i2 = i1 + 1 === w ? 0 : i1 + 1, i3 = i2 + 1 === w ? 0 : i2 + 1;
        const A = a[r + i0], B = a[r + i1], C = a[r + i2], D = a[r + i3];
        o[q + x] = (a[q + x] + k * (B + .5 * t * (C - A + t * (2 * A - 5 * B + 4 * C - D + t * (3 * (B - C) + D - A))))) * s;
        next[q + x] = m + way[r + i1] * (1 - t) + way[r + i2] * t;
      }
    }
    [a, o] = [o, a]; [way, next] = [next, way];
  }
  return a;
}

/* ---------- the photographs ---------- */
// Skies of polyhaven.com (CC0). Only the clouds' shapes are kept, never their light: sky.js lights them itself.
const RAW = path.join(RAW_DIR, 'polyhaven-skies'), rnd = (() => { let a = 77; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; })();
// A sky's upper half as one number a pixel: `ice`: how white it is where the sky behind is blue; `dark`: how thick a grey cloud is.
async function sky(id, take, w = 4096) {
  const file = path.join(RAW, id + '.jpg'), h = w / 4;
  if (!fs.existsSync(file)) {
    fs.mkdirSync(RAW, { recursive: true }); const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/HDRIs/extra/Tonemapped%20JPG/${id}.jpg`, { headers: { 'User-Agent': 'HollowAssets/1.0' } });
    if (!r.ok) throw new Error(id + ' ' + r.status); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  const half = await sharp(file, { limitInputPixels: false }).extract({ left: 0, top: 0, width: 8192, height: 2048 }).toBuffer(), px = await sharp(half).resize(w, h).removeAlpha().raw().toBuffer(), v = new Float32Array(w * h);
  for (let i = 0; i < v.length; i++) { const r = Math.pow((px[i * 3] + 1) / 256, 2.2), g = Math.pow((px[i * 3 + 1] + 1) / 256, 2.2), b = Math.pow((px[i * 3 + 2] + 1) / 256, 2.2), l = Math.log2(r * .21 + g * .72 + b * .07); v[i] = take === 'ice' ? Math.log2(r / b) + l * .35 : -l; }
  return { v, w, h };
}
const fromSky = ({ v, w, h }, x, y, z) => { const e = Math.asin(Math.min(1, y / Math.hypot(x, y, z))), j = Math.max(0, Math.min(h - 1.001, (1 - e / (Math.PI / 2)) * h - .5)); return read(v, w, h, (Math.atan2(z, x) / TAU + 1) % 1 * w - .5, j); };
// A soft blur, wrapped both ways.
function blur(src, w, h, r) {
  let a = Float32Array.from(src), b = new Float32Array(w * h); const n = 2 * r + 1;
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) { const o = y * w; let s = 0; for (let i = -r; i <= r; i++) s += a[o + mod(i, w)]; for (let x = 0; x < w; x++) { b[o + x] = s / n; s += a[o + (x + r + 1) % w] - a[o + mod(x - r, w)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[mod(i, h) * w + x]; for (let y = 0; y < h; y++) { a[y * w + x] = s / n; s += b[(y + r + 1) % h * w + x] - b[mod(y - r, h) * w + x]; } }
  }
  return a;
}
// Between its own darkest and brightest (all but the outermost hundredths): 0..1.
function level(f, lo = .02, hi = .985) { const q = spread(f), a = q(lo), b = q(hi); return f.map(v => clamp01((v - a) / (b - a))); }

/* ---------- the high ice ---------- */
// The photographed skies are laid flat, as one would see them from above, turned until their streaks point at the sun, drawn
// out, and quilted: [sky, turned by (degrees), mirrored, the middle of the piece in it (heights of the cloud over the ground)].
const ICE = [['furry_clouds', 24, 1, .1, .5], ['furry_clouds', 22, -1, -.75, -.5], ['scythian_tombs_puresky', 96, 1, -.7, -.4], ['rocky_ridge_puresky', 31, 1, .3, -.2], ['rocky_ridge_puresky', 31, -1, -.4, .6], ['furry_clouds', 20, 1, .9, -.7], ['furry_clouds', 26, 1, -.9, .9], ['scythian_tombs_puresky', 10, -1, .5, .9], ['rocky_ridge_puresky', 35, 1, -.9, -.6]];
async function veil() {
  const w = 4096, h = 2048, R = w / TAU, skies = new Map(), blow = wind(w, h, .20, 3), aside = swells(w, h, 7, 4, 80, 4, .55), N = ICE.length;
  for (const [id] of ICE) if (!skies.has(id)) skies.set(id, await sky(id, 'ice'));
  const piece = ICE.map(([id, turn, flip, cx, cz], k) => {                       // three across, two down, the columns a little out of step
    const s = skies.get(id), a = turn * Math.PI / 180, c = Math.cos(a), q = Math.sin(a), mx = (k % 3 + .5 + (k / 3 | 0) * .37) / 3 * w, my = ((k / 3 | 0) / 3 + .2 + (k % 3) * .13) * h, X = Math.ceil(1.7 * R), Y = Math.ceil(1.3 * R), W = X * 2, H = Y * 2, v = new Float32Array(W * H);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const px = (x - X) / R * flip * .92 + cx, pz = (y - Y) / R * .62 + cz; v[y * W + x] = fromSky(s, px * c - pz * q, 1, px * q + pz * c); }
    const low = blur(v, W, H, 300), out = level(v.map((t, i) => t - low[i] * .8), .06, .985); return { v: out, X, Y, W, H, mx, my };
  });
  // Each piece thins away toward its torn edge; where two lie over each other both are seen.
  const ice = new Float32Array(w * h).fill(1);
  for (const { v, X, Y, W, H, mx, my } of piece) for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = mod(Math.round(my) + y - Y, h) * w + mod(Math.round(mx) + x - X, w), e = 1 - Math.hypot((x - X) / X, (y - Y) / Y), k = step(.02, .62, e + aside[i] * .5 * step(0, .25, e)), t = v[y * W + x];
    ice[i] *= 1 - t * t * k * .92;
  }
  for (let i = 0; i < ice.length; i++) ice[i] = 1 - ice[i];
  // drawn out by the wind that goes into the sun: the shape stays, its ends run into threads
  const long = smear(ice, w, h, blow, 130, -1), near = smear(ice, w, h, blow, 26, -1), wide = blur(ice, w, h, 220), img = Buffer.alloc(w * h), all = new Float32Array(w * h);
  for (let i = 0; i < ice.length; i++) all[i] = ice[i] * .45 + near[i] * .30 + long[i] * .60 - wide[i] * .55;
  const v = level(all, .03, .992); for (let i = 0; i < v.length; i++) img[i] = 255 * Math.pow(v[i], 1.12) + .5;
  for (const n of [4096, 2048]) { const f = at('sky_drain', `veil-${n}.webp`); await sharp(img, { raw: { width: w, height: h, channels: 1 } }).resize(n, n / 2).webp({ quality: 80, effort: 6 }).toFile(f); say(f); }
}

/* ---------- the banks under it ---------- */
// A storm sky as it hangs over one's head, its zenith put where the sun is: what one saw of its clouds' sides now points there.
async function bank() {
  const w = 2048, h = 1024, blow = wind(w, h, .26, 21), S = await sky('overcast_soil_puresky', 'dark'), M = await sky('mud_road_puresky', 'dark'), one = ({ v0, v1, s, turn }) => {
    const H = Math.round(h * 1.3), f = new Float32Array(w * H), out = new Float32Array(w * h);
    for (let y = 0; y < H; y++) for (let x = 0; x < w; x++) { const th = 2 * Math.atan(Math.exp(v0 + (v1 - v0) * y / H)), a = (x + .5) / w * TAU + turn; f[y * w + x] = fromSky(s, Math.sin(th) * Math.cos(a), Math.cos(th), Math.sin(th) * Math.sin(a)); }
    const low = blur(f, w, H, 150), g = level(f.map((t, i) => t - low[i] * .85), .02, .98);
    for (let y = 0; y < H; y++) { const k = step(0, H - h, y) * (1 - step(h, H, y)); for (let x = 0; x < w; x++) out[(y % h) * w + x] += g[y * w + x] * k; }   // (its end runs over into its beginning)
    return out;
  };
  const a = one({ s: S, v0: -2.3, v1: -.12, turn: .4 }), b = one({ s: M, v0: -2.2, v1: -.15, turn: 2 }), big = swells(w, h, 5, 3, 120, 3, .6), other = swells(w, h, 5, 3, 170, 3, .5), own = new Float32Array(w * h);
  for (let i = 0; i < own.length; i++) own[i] = a[i] + (b[i] - a[i]) * step(-.15, .15, other[i]) * .85;
  const long = smear(own, w, h, blow, 60, -1), near = smear(own, w, h, blow, 14, -1), raw = own.map((v, i) => v * .45 + near[i] * .45 + long[i] * .8 + big[i] * .42), q = spread(raw), lo = q(.40), hi = q(.99), thick = raw.map(v => Math.max(0, (v - lo) / (hi - lo)));
  // The sun's light comes from above in this picture (from inward): what is left of it here, and what the cloud itself lets
  // through: thin rims glow, the thick is dark, its own folds show in between.
  const light = new Float32Array(w * h), N = 44, fold = level(own.map((v, i) => v * .6 + near[i] * .4 - long[i] * .55));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w + x; let s = 0; for (let i = 1; i < N; i += 1 + (i >> 3)) s += thick[mod(y - i, h) * w + x] * (1 + (i >> 3)) * Math.exp(-i / 16); light[o] = Math.exp(-s * .10 - thick[o] * .9) * (1.35 - fold[o] * .95); }
  const L = blur(light, w, h, 1), img = Buffer.alloc(w * h * 3);
  for (let i = 0; i < raw.length; i++) { img[i * 3] = 255 * clamp01(1 - Math.exp(-thick[i] * 3.6)) + .5; img[i * 3 + 1] = img[i * 3 + 2] = 255 * clamp01(L[i]) + .5; }
  for (const n of [2048, 1024]) { const f = at('sky_drain', `bank-${n}.webp`); await sharp(img, { raw: { width: w, height: h, channels: 3 } }).resize(n, n / 2).webp({ quality: 84, effort: 6, smartSubsample: true }).toFile(f); say(f); }
}

/* ---------- the corona ---------- */
// As the eye gathers it from many exposures (the composites of 2017, 2019 and 2024): bright loops at the limb, helmets that
// close to a cusp and run out in long bent stalks, fine rays over the poles, dark holes between. The sun is between its two
// moods here: streamers on every side as at its maximum, three of them far longer than the rest as at its minimum.
const REACH = 6.5, FLAME = .30, ROWS = 512, ROWS_IN = 440;
async function corona() {
  const W = 2048, H = ROWS, SS = 2, img = Buffer.alloc(W * H), near = (a, b) => mod(a - b + Math.PI, TAU) - Math.PI;
  // axis (radians from the right, anticlockwise), half width at the limb, the height over which it narrows, how far it is seen, strength, bend
  const HELMETS = [[.40, .60, .95, 6.5, 1, .22], [2.40, .66, 1.15, 7, 1.05, -.20], [1.32, .34, .60, 3.6, .50, .22], [1.80, .22, .45, 2.6, .34, -.20], [3.40, .46, .85, 5.4, .85, .22], [-.42, .44, .80, 4.2, .70, -.24], [-1.08, .30, .60, 3.2, .45, .20], [-1.74, .36, .75, 4.6, .60, -.16], [4.16, .30, .65, 3.3, .48, .16], [.90, .18, .4, 2.4, .26, -.12], [2.94, .16, .4, 2.2, .26, .1]];
  const wave = (x, n, salt) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f), a = hash(mod(i, n), 0, salt), b = hash(mod(i + 1, n), 0, salt); return a + (b - a) * t; };
  const light = (th, r) => {
    const h = Math.max(0, r - 1); let body = 0, arches = 0, pull = 0, to = 0;
    for (const [axis, w, tall, far, s, bend] of HELMETS) {
      const d = near(th, axis + bend * (1 - 1 / (1 + h * .5))), a = Math.abs(d); if (a > 1.5) continue;
      // wide at the foot, drawn in like a flame, then a stalk; no corner anywhere
      const wide = w * Math.exp(-Math.pow(h / tall, 1.25)) + (.075 + .018 * h) / r, q = a / wide, end = 1 - step(far * .3, far, h), g = Math.exp(-q * q * .55) * Math.min(1, s * 1.4);
      body += s * end * (Math.exp(-Math.pow(q, 1.7)) * .62 + Math.exp(-q * 1.05) * .30) * Math.pow(r, -2.35);
      const hoop = Math.hypot(d / (w * .62), h / (tall * .52)); arches += s * (Math.exp(-(((hoop - 1) / .10) ** 2)) + .7 * Math.exp(-(((hoop - .62) / .07) ** 2))) * Math.exp(-h * 3.2) * .20;
      pull += g; to += g * d / wide * w - g * d;        // (a line of the field keeps its place across the streamer all the way up)
    }
    const u = mod((th + to / Math.max(1, pull)) / TAU, 1), ray = (n, salt) => wave(u * n, n, salt), fine = ray(120, 3) * .46 + ray(290, 1) * .33 + ray(700, 2) * .21, broad = ray(26, 4), rays = .52 + .98 * fine * (.72 + .56 * broad), soft = 1 - Math.exp(-h * 5);
    const limb = 1.15 * Math.exp(-h * 7.5) * (.82 + .36 * ray(60, 8)) + .34 * Math.pow(r, -5.5) + .050 * Math.pow(r, -2.2), poles = .13 * Math.pow(r, -3.4) * Math.pow(ray(190, 6), 1.8) * 2;
    return limb * (1 + (rays - 1) * .5 * soft) + body * (1 + (rays - 1) * soft) + arches + poles;
  };
  const f = new Float32Array(W * ROWS_IN); let top = 0;
  for (let y = 0; y < ROWS_IN; y++) { const t = (y + .5) / ROWS_IN, r = 1 + REACH * t * t, end = 1 - step(.80, 1, t); for (let x = 0; x < W; x++) { let s = 0; for (let k = 0; k < SS; k++) s += light((x + (k + .5) / SS) / W * TAU, r); f[y * W + x] = s / SS * end; top = Math.max(top, f[y * W + x]); } }
  for (let i = 0; i < f.length; i++) img[i] = 255 * Math.cbrt(clamp01(f[i] / 1.6)) + .5;
  // Flames on the limb: tongues, arches, one torn off and floating. [where, how wide, how high, which]
  const FLAMES = [[.20, .055, .17, 0], [.31, .03, .08, 0], [1.02, .07, .13, 1], [1.62, .02, .07, 0], [2.08, .085, .21, 1], [2.27, .03, .11, 0], [2.70, .05, .22, 2], [3.60, .06, .12, 0], [4.35, .05, .15, 1], [5.05, .035, .1, 0], [5.72, .07, .16, 0], [5.95, .02, .06, 0]];
  const torn = swells(W, 64, 180, 8, 300, 3, .6), lick = swells(W, 64, 60, 4, 310, 2, .5);
  for (let y = 0; y < ROWS - ROWS_IN; y++) for (let x = 0; x < W; x++) {
    const n = ROWS - ROWS_IN, h = (y - 2.5) / (n - 6) * FLAME, th = (x + .5) / W * TAU, o = (y % 64) * W + x; let v = Math.exp(-Math.max(0, h) / .010) * (.55 + .5 * torn[x]);
    for (const [a, w, t, kind] of FLAMES) {
      const d = near(th, a) + lick[o] * .035 * (h / t), q = Math.abs(d) / w, z = h / t; if (q > 2.5 || z > 1.5) continue;
      if (kind === 0) v += Math.exp(-((q / Math.max(.12, 1 - z)) ** 2) * 2.2) * (1 - step(.5, 1, z)) * 1.1;
      else if (kind === 1) { const e = Math.hypot(d / w, z); v += Math.exp(-(((e - .82) / .13) ** 2)) * 1.05 + Math.exp(-(((e - .5) / .07) ** 2)) * .35; }
      else { const e = Math.hypot(d / w, (z - .72) / .2); v += Math.exp(-e * e * 1.5) * 1.1 + Math.exp(-((q - .5) ** 2) * 22) * Math.exp(-z * 1.5) * .35; }
    }
    img[(ROWS_IN + y) * W + x] = y < 2 || y > n - 3 ? (y < 2 ? 0 : 0) : 255 * clamp01(v * (.62 + .75 * torn[o])) + .5;
  }
  const file = at('sky_corona', 'corona-2048.webp'); await sharp(img, { raw: { width: W, height: H, channels: 1 } }).webp({ quality: 90, effort: 6 }).toFile(file); say(file); console.log('brightest', top.toFixed(2));
  if (process.env.SEE) {                             // the ring as it looks, for the maker's own eyes
    const N = 1000, out = Buffer.alloc(N * N * 3), F = Float32Array.from(img, v => v / 255);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = (x / N * 2 - 1) * 5, Y = (1 - y / N * 2) * 5, r = Math.hypot(X, Y), th = mod(Math.atan2(Y, X), TAU), o = (y * N + x) * 3; if (r < 1.045) continue;
      const g = (u, v) => { const i = Math.min(H - 1, Math.max(0, v)); const y0 = Math.floor(i), k = i - y0, a = Math.floor(u) % W; return F[y0 * W + a] * (1 - k) + F[Math.min(H - 1, y0 + 1) * W + a] * k; };
      const t = Math.sqrt((r - 1) / REACH), c = t < 1 ? g(th / TAU * W, Math.min(ROWS_IN - 1, t * ROWS_IN - .5)) ** 3 * 3.2 : 0, hf = (r - 1.04) / FLAME, fl = hf > 0 && hf < 1 ? g(th / TAU * W, ROWS_IN + 2.5 + hf * (ROWS - ROWS_IN - 6)) : 0;
      const rgb = [c * .93 + fl * 1.9, c * .98 + fl * .22, c + fl * .42]; for (let k = 0; k < 3; k++) out[o + k] = 255 * Math.pow(clamp01(1 - Math.exp(-rgb[k] * 1.5)), 1 / 2.2);
    }
    await sharp(out, { raw: { width: N, height: N, channels: 3 } }).png().toFile(process.env.SEE);
  }
}

if (what === 'all' || what === 'veil') await veil();
if (what === 'all' || what === 'bank') await bank();
if (what === 'all' || what === 'corona') await corona();
