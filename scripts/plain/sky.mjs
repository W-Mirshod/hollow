// The plain's sky, baked from two photographed ones (Poly Haven, CC0): only the clouds' shapes are kept, never their
// light, because sky.js lights them itself at every hour of the eclipse.
//   public/textures/sky/plain-<width>.webp   u: azimuth (the clearing for the sun in the middle column), v: row 0 is
//       the zenith, the last one the horizon, by the rule under TALL. R: how much cloud covers the sky, G: how bright the cloud is against its surroundings.
//   public/textures/sky/plain-scud-4096.webp   the same brightness of a second, heavier sky, for the ragged layer that
//       drifts below the first (not on phones).
//   public/textures/sky/plain-corona.webp    the corona and its streamers round a black sun (made here from numbers),
//       +-5 suns wide, its fall-off taken out (sky.js puts it back) so that eight bits are enough.
//   public/textures/sky/plain-outlines.webp, .json   every tall part of the plain as a flat shape, seen from the front and
//       from its side, for the horizon beyond what is drawn. Made from the parts' own files: run it again when one changes.
// Sources: 'Citrus Orchard Road (Pure Sky)' by Dimitrios Savva and Jarod Guest, 'Overcast Soil (Pure Sky)' by Sergej
// Majboroda and Jarod Guest; polyhaven.com, CC0.
//
// usage: node scripts/plain/sky.mjs [clouds|corona|outlines]     (PLAIN_RAW: the downloads, PLAIN_PARTS: the parts, OUT: another place for the results)
import fs from 'node:fs'; import path from 'node:path';
import { createRequire } from 'node:module';
import { sharp, io, THREE, RAW_DIR, PARTS_DIR, REPO } from './tools.mjs';
const OUT = path.resolve(process.env.OUT || path.join(REPO, 'public/textures/sky')), RAW = path.join(RAW_DIR, 'polyhaven-skies'), what = process.argv[2] || 'all';
fs.mkdirSync(RAW, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };

async function photo(id) {
  const file = path.join(RAW, id + '_4k.hdr');
  if (!fs.existsSync(file)) {
    const r = await fetch(`https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/4k/${id}_puresky_4k.hdr`, { headers: { 'User-Agent': 'HollowAssets/1.0' } });
    if (!r.ok) throw new Error(id + ' ' + r.status); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer()));
  }
  // Radiance RGBE, run-length coded: log2 of the luminance and how blue it is, of the upper half.
  const buf = fs.readFileSync(file); let p = buf.indexOf('\n\n') + 2; const eol = buf.indexOf('\n', p);
  const [, H, , W] = buf.toString('latin1', p, eol).trim().split(/\s+/).map(Number); p = eol + 1;
  const rows = H / 2, lum = new Float32Array(W * rows), blue = new Float32Array(W * rows), line = new Uint8Array(W * 4);
  for (let y = 0; y < rows; y++) {
    if (buf[p] !== 2 || buf[p + 1] !== 2) throw new Error('a flat file');
    p += 4;
    for (let c = 0; c < 4; c++) for (let x = 0; x < W;) { let n = buf[p++]; if (n > 128) { n -= 128; const v = buf[p++]; while (n--) line[(x++) * 4 + c] = v; } else while (n--) line[(x++) * 4 + c] = buf[p++]; }
    for (let x = 0; x < W; x++) {
      const r = line[x * 4] + .5, g = line[x * 4 + 1] + .5, b = line[x * 4 + 2] + .5;
      lum[y * W + x] = Math.log2((r * .2126 + g * .7152 + b * .0722)) + line[x * 4 + 3] - 136; blue[y * W + x] = Math.log2(b / r);
    }
  }
  return { W, rows, lum, blue };
}
// A wide soft blur (three box passes), round in azimuth.
function blur(src, W, H, rx, ry) {
  let a = Float32Array.from(src), b = new Float32Array(W * H);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < H; y++) { let s = 0; const o = y * W; for (let i = -rx; i <= rx; i++) s += a[o + (i + W) % W]; for (let x = 0; x < W; x++) { b[o + x] = s / (2 * rx + 1); s += a[o + (x + rx + 1) % W] - a[o + (x - rx + W) % W]; } }
    for (let x = 0; x < W; x++) { let s = 0; const at = y => b[Math.min(H - 1, Math.max(0, y)) * W + x]; for (let i = -ry; i <= ry; i++) s += at(i); for (let y = 0; y < H; y++) { a[y * W + x] = s / (2 * ry + 1); s += at(y + ry + 1) - at(y - ry); } }
  }
  return a;
}
// Reads a field at an azimuth (turns) and an elevation (degrees).
const reader = ({ W, rows }, f) => (u, e) => {
  const x = (((u % 1) + 1) % 1) * W - .5, y = Math.min(rows - 1.001, Math.max(0, (90 - e) / 90 * rows - .5)), ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy, a = (ix + W) % W, b = (ix + 1) % W, o = iy * W, q = Math.min(rows - 1, iy + 1) * W;
  return (f[o + a] * (1 - fx) + f[o + b] * fx) * (1 - fy) + (f[q + a] * (1 - fx) + f[q + b] * fx) * fy;
};
async function clouds() {
  const A = await photo('citrus_orchard_road'), B = await photo('overcast_soil'), W = 4096, H = 1024, img = Buffer.alloc(W * H * 3);
  // each sky less its own wide light: what is left is the shape of the clouds
  const flat = (S, k) => { const low = blur(S.lum, S.W, S.rows, 260, 120), out = new Float32Array(S.lum.length); for (let i = 0; i < out.length; i++) out[i] = S.lum[i] - low[i] * k; let m = 0; for (const v of out) m += v; m /= out.length; for (let i = 0; i < out.length; i++) out[i] -= m; return out; };
  const la = flat(A, .85), lb = flat(B, .9), SUN_U = 2470 / 4096, SUN_E = 25;                    // (the middle of its clearing)
  // Where the blue shows through there is no cloud. Round the sun the clear sky is white: there the dark is what is cloud.
  const cover = new Float32Array(la.length);
  // (the edge of that clearing is torn at every size, or one sees that it was drawn: noise over azimuth and elevation, degrees)
  const lump = (x, y, k) => { const i = Math.floor(x), j = Math.floor(y), t = v => v * v * (3 - 2 * v), fx = t(x - i), fy = t(y - j), a = hash(i, j * 57 + k), b = hash(i + 1, j * 57 + k), c = hash(i, j * 57 + 57 + k), d = hash(i + 1, j * 57 + 57 + k); return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy - .5; };
  const torn = (a, e) => lump(a / 15, e / 9, 1) * .8 + lump(a / 6.5, e / 3.6, 2) * .5 + lump(a / 2.6, e / 1.5, 3) * .34 + lump(a / 1.1, e / .7, 4) * .2;
  for (let y = 0; y < A.rows; y++) for (let x = 0; x < A.W; x++) {
    const i = y * A.W + x, e = 90 - y / A.rows * 90, open = ease((A.blue[i] - .72) / .55) * ease((e - 13) / 12), du = ((x / A.W - SUN_U) * 360) / 34, de = (e - SUN_E - 3) / 17;
    cover[i] = clamp01(1 - Math.max(open, ease((la[i] + .15 + 1.1 * (1 - Math.hypot(du, de) + torn(du * 34, e))) / .8)));
  }
  const cov = blur(cover, A.W, A.rows, 3, 3);
  const rl = reader(A, la), rc = reader(A, cov), rb = reader(B, lb);
  const heavy = Buffer.alloc(W * H), TALL = .3;                                             // (rows: fine at the horizon, even over the zenith; sky.js reads them by the same rule)
  for (let y = 0; y < H; y++) {
    const s = (y + .5) / H, low = (Math.sqrt(TALL * TALL + 4 * (1 - TALL) * s * s) - TALL) / (2 * (1 - TALL)), e = Math.asin(1 - low) * 180 / Math.PI, ea = 5 + 85 * Math.pow(e / 90, .84), eb = 4 + 86 * Math.pow(e / 90, .8);
    for (let x = 0; x < W; x++) {
      const u = (x + .5) / W - .5, o = (y * W + x) * 3;
      img[o] = 255 * clamp01(rc(SUN_U + u, ea)); img[o + 1] = 255 * clamp01(.40 + rl(SUN_U + u, ea) * .5); heavy[y * W + x] = 255 * clamp01(.5 + rb(u + .47, eb) * .65);
    }
  }
  const say = f => console.log(f, (fs.statSync(f).size / 1024 | 0) + ' KB'), raw = (d, channels) => sharp(d, { raw: { width: W, height: H, channels } });
  // (blue repeats green: three unlike channels in one lossy picture bleed into each other)
  for (let i = 0; i < W * H; i++) img[i * 3 + 2] = img[i * 3 + 1];
  let f = path.join(OUT, 'plain-4096.webp'); await raw(img, 3).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(f); say(f);
  f = path.join(OUT, 'plain-2048.webp'); await raw(img, 3).resize(2048, 512).webp({ quality: 88, effort: 6, smartSubsample: true }).toFile(f); say(f);
  f = path.join(OUT, 'plain-scud-4096.webp'); await raw(heavy, 1).webp({ quality: 82, effort: 6 }).toFile(f); say(f);
}

/* ---------- the corona ---------- */
// Drawn as a photographer stacks it from many exposures: bright loops at the limb, wide helmets that close to a cusp and
// run out as long thin streamers, fine hairs over the poles. Kept as the cube root of the light.
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const wave = (x, period, salt) => { const i = Math.floor(x), f = x - i, t = f * f * (3 - 2 * f), m = v => ((v % period) + period) % period, a = hash(m(i), salt), b = hash(m(i + 1), salt); return a + (b - a) * t; };
async function corona() {
  const N = 512, SS = 2, SPAN = 5, img = Buffer.alloc(N * N), TAU = Math.PI * 2, tilt = .38;
  // angle from the equator (radians), half width at the foot (radians), how fast it closes, strength, bend
  const HELMETS = [[.16, .52, .95, 1, .14], [-.62, .34, 1.15, .62, -.18], [.98, .26, 1.3, .42, .2], [2.92, .55, .9, .92, -.10], [3.72, .36, 1.1, .72, .16], [2.22, .24, 1.35, .40, -.2], [4.42, .15, 1.5, .26, .12], [5.16, .2, 1.4, .30, -.1], [1.52, .12, 1.6, .20, .04]];
  const near = (a, b) => ((a - b + Math.PI) % TAU + TAU) % TAU - Math.PI;
  const light = (x, y) => {
    const r = Math.hypot(x, y); if (r < .93) return 0;
    const h = Math.max(0, r - 1), rise = 1 - 1 / (1 + h * .8), th = Math.atan2(y, x) - tilt;
    // the field: lines crowd toward the helmets' axes as they rise, and lean away from the poles
    let foot = th - .20 * Math.sin(2 * th) * rise, bodies = 0;
    for (const [a, w, close, s, bend] of HELMETS) {
      const d = near(th, a + bend * rise), wide = w * Math.exp(-h * close) + .028 + .012 * h, off = r * Math.sin(Math.max(-1.5, Math.min(1.5, d)));
      if (Math.abs(d) < 1.5) {
        const q = Math.abs(off) / wide, body = Math.exp(-Math.pow(q, 1.7)), edge = Math.exp(-(((q - .82) / .3) ** 2)) * Math.exp(-h * 1.6);
        bodies += s * (body * .30 + edge * .12 - .10 * Math.exp(-q * q * 9) * Math.exp(-h * 5)) * Math.pow(r, -1.9);
      }
      foot += d * Math.exp(-((d / (w * 1.5)) ** 2)) * rise * .9 * s;
    }
    const hair = (k, salt) => wave(((foot / TAU) % 1 + 1) % 1 * k, k, salt), fine = .5 * hair(110, 3) + .3 * hair(260, 1) + .2 * hair(620, 2);
    const pole = Math.pow(Math.abs(Math.sin(th)), 5), plumes = pole * .20 * Math.pow(r, -3.4) * Math.pow(hair(130, 6), 1.6) * 1.7;
    let v = .70 * Math.exp(-h * 8) * (.8 + .4 * hair(48, 4)) + .085 * Math.pow(r, -2.8) * (.6 + .8 * fine) + bodies * (.52 + .96 * fine) + plumes;
    // small fires at the limb
    return v * (1 - ease((r - 3.1) / 1.9));
  };
  let top = 0; const f = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let s = 0; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) s += light(((x + (i + .5) / SS) / N * 2 - 1) * SPAN, (1 - (y + (j + .5) / SS) / N * 2) * SPAN); f[y * N + x] = s / SS / SS; top = Math.max(top, f[y * N + x]); }
  for (let i = 0; i < f.length; i++) img[i] = 255 * Math.cbrt(clamp01(f[i] / 1.2));
  const file = path.join(OUT, 'plain-corona.webp');
  await sharp(img, { raw: { width: N, height: N, channels: 1 } }).webp({ quality: 94, effort: 6 }).toFile(file); console.log(file, (fs.statSync(file).size / 1024 | 0) + ' KB', 'peak', top.toFixed(2));
}
if (what === 'all' || what === 'clouds') await clouds();
if (what === 'all' || what === 'corona') await corona();

/* ---------- the outlines on the horizon ---------- */
const CELL_W = 64, CELL_H = 128, FINE = 8;
async function outlines() {
  const P = createRequire(import.meta.url)(path.join(REPO, 'public/plain/parts.js')), I = io(), names = [], box = [], eyes = {}, cells = [];
  for (const p of P.PARTS.values()) {
    const file = path.join(PARTS_DIR, p.name + '.glb'); if (!p.macro || p.size[1] < 9 || p.name === 'wire' || p.name === 'crown_foot' || p.name.startsWith('crown_carving') || !fs.existsSync(file)) continue;
    const tris = [], e = [], v = new THREE.Vector3(), eye = [0, 0, 0]; let x0 = 1e9, x1 = -1e9, h = 0, d = 0;
    for (const node of (await I.read(file)).getRoot().listNodes().filter(n => n.getName() === p.name + '@0')) {
      const m = new THREE.Matrix4().fromArray(node.getWorldMatrix());
      for (const pr of node.getMesh().listPrimitives()) {
        const pos = pr.getAttribute('POSITION'), col = pr.getAttribute('COLOR_0'), pts = [];
        for (let i = 0; i < pos.getCount(); i++) { v.fromArray(pos.getElement(i, e)).applyMatrix4(m); pts.push([v.x, v.y, v.z]); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); h = Math.max(h, v.y); d = Math.max(d, Math.abs(v.z)); if (p.name.startsWith('colossus') && col && col.getElement(i, e)[3] > .3 && v.z > 0 && v.y > p.size[1] * .6) { eye[0] += Math.abs(v.x); eye[1] += v.y; eye[2]++; } }
        for (const i of pr.getIndices().getArray()) tris.push(pts[i]);
      }
    }
    if (!tris.length) continue;
    x0 -= (x1 - x0) * .03; x1 += (x1 - x0) * .03; h *= 1.02; d *= 1.04;
    names.push(p.name); box.push([x0, x1, h, d].map(q => +q.toFixed(2))); if (eye[2]) eyes[p.name] = [eye[0] / eye[2], eye[1] / eye[2]].map(q => +q.toFixed(2));
    for (const [k, a, b] of [[0, x0, x1], [2, -d, d]]) {
      const W = CELL_W * FINE, H = CELL_H * FINE, grid = new Uint8Array(W * H), X = [0, 0, 0], Y = [0, 0, 0], cell = Buffer.alloc(CELL_W * CELL_H);
      for (let i = 0; i < tris.length; i += 3) {
        for (let j = 0; j < 3; j++) { X[j] = (tris[i + j][k] - a) / (b - a) * W; Y[j] = (1 - tris[i + j][1] / h) * H; }
        for (let y = Math.max(0, Math.floor(Math.min(...Y))); y <= Math.min(H - 1, Math.ceil(Math.max(...Y))); y++) {
          let l = 1e9, r = -1e9; const c = y + .5;
          for (let j = 0; j < 3; j++) { const n = (j + 1) % 3; if ((Y[j] <= c) === (Y[n] <= c)) continue; const x = X[j] + (c - Y[j]) / (Y[n] - Y[j]) * (X[n] - X[j]); l = Math.min(l, x); r = Math.max(r, x); }
          if (r >= l) grid.fill(1, y * W + Math.max(0, Math.floor(l)), y * W + Math.min(W, Math.ceil(r)));
        }
      }
      for (let y = 0; y < CELL_H; y++) for (let x = 0; x < CELL_W; x++) { let s = 0; for (let j = 0; j < FINE; j++) for (let i = 0; i < FINE; i++) s += grid[(y * FINE + j) * W + x * FINE + i]; cell[y * CELL_W + x] = x === 0 || x === CELL_W - 1 || y === 0 ? 0 : Math.round(s / FINE / FINE * 255); }
      cells.push(cell);
    }
  }
  const f = path.join(OUT, 'plain-outlines.webp');
  await sharp(Buffer.concat(cells), { raw: { width: CELL_W, height: CELL_H * cells.length, channels: 1 } }).webp({ quality: 80, effort: 6 }).toFile(f);
  fs.writeFileSync(f.replace('.webp', '.json'), JSON.stringify({ w: CELL_W, h: CELL_H, names, box, eyes }) + '\n');
  console.log(f, (fs.statSync(f).size / 1024 | 0) + ' KB,', names.length, 'shapes', JSON.stringify(eyes));
}
if (what === 'all' || what === 'outlines') await outlines();
