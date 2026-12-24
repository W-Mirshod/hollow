// The Hollow: a quick look at the realm of The Hollow Heart without a browser. Draws parts and country on the processor in
// seconds (z-buffer, the real textures and normal maps, the realm's light, lamps, fog), so that many can look at once.
// It is a sketch of the game's picture, not the game's picture: no cast shadows, no wind. Last looks belong to view.mjs.
//
//   node scripts/abyss/peek.mjs <out.png> --parts skull_wall,skull_arch [--views 25:14,205:8] [--lod 1] [--clay] [--dark]
//   node scripts/abyss/peek.mjs <out.png> --land teeth [--seed 7] [--block 12,20] [--view x,z,yaw[,y,pitch]]... [--top]
//   node scripts/abyss/peek.mjs <out.png> --at x,z,yaw[,y,pitch]... [--top] [--span 256]
//
// --parts   a sheet, left to right, in the workshop's plain light (--dark: in the realm's), with a survivor (1.78 m) for scale.
//           --views yaw:pitch in degrees, one row each. --lod 0..2; --lod all: the three levels side by side. --zoom 1.5, --height 3
// --land    a block of that land (the best placed one, or --block), views in metres from its north-west corner, yaw in degrees
//           (0 north, 90 west, 180 south, 270 east), y the eye's height (1.68), pitch in degrees. Several --view: several rows.
//           Without --view: four views from its lanes. --alone: without the neighbours.
// --at      the same anywhere in the world, in world metres, with all that is fixed there.
// --top     from above, north up; lamps shown. --size 1280x640, --fov 72, --fine (twice as fine, four times as slow), --bright 1.5
// Parts not made yet stand in as grey boxes of their row's size.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { io, sharp, REPO } from '../plain/tools.mjs';
import { TILE, thin } from './kit.mjs';

const require = createRequire(import.meta.url), argv = process.argv.slice(2), out = argv[0];
const opt = {}, many = { view: [], at: [] };
for (let i = 1; i < argv.length; i++) { const k = argv[i].replace(/^--/, ''), v = argv[i + 1] !== undefined && !/^--/.test(argv[i + 1]) ? argv[++i] : true; if (many[k]) { many[k].push(v); while (argv[i + 1] && !/^--/.test(argv[i + 1])) many[k].push(argv[++i]); } else opt[k] = v; }
if (!out || !(opt.parts || opt.land || many.at.length)) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(0, 24).join('\n')); process.exit(1); }
const PARTS_DIR = process.env.PLAIN_PARTS, clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, lerp = (a, b, k) => a + (b - a) * k, DEG = Math.PI / 180;
let [W, H] = String(opt.size || (opt.parts ? '1280x620' : opt.top ? '900x900' : '1280x640')).split('x').map(Number); const SS = opt.fine ? 2 : 1; W *= SS; H *= SS;

/* ---------------------------------------------------------------- the realm's files */
const E = require(path.join(REPO, 'public/plain/world.js')), shim = '/home/user/abyss-tools/realm.cjs';
if (!E.realm && fs.existsSync(shim)) E.realm = d => require(shim)(d);
const P = require(path.join(REPO, 'public/abyss/map.js')), PAGES = path.join(REPO, 'public/abyss');
for (const f of ['skulls', 'wax', 'roots', 'churches', 'silk', 'chains', 'marsh', 'teeth', 'broods', 'organ', 'climb', 'core', 'belfries', 'narthex', 'places', 'vault', 'floor', 'air']) if (fs.existsSync(path.join(PAGES, f + '.js'))) try { require(path.join(PAGES, f + '.js')); } catch (e) { console.warn(`! ${f}.js does not run yet: ${e.message}`); }
// Parts nobody has written a row for yet get one here, so a land that uses them can still be looked at.
const SIZES = { skull: [.17, .2, .22], skull_heap: [1.6, .8, 1.5], skull_wall: [4, 2.6, .7], skull_wall_low: [4, 1.2, .7], skull_pillar: [1.1, 3.4, 1.1], skull_arch: [6.4, 6, 1.2], femur_stack: [3, 1.6, .9], bone_heap: [2.4, .8, 2.2], bones_loose: [1.6, .15, 1.4], rib_small: [2.6, 4.4, .8], rib_great: [12, 22, 3], vertebra: [2.8, 2.4, 2.9], niche_shrine: [1.6, 2.6, .9], bone_lamp: [.5, 2.4, .5], candle: [.12, .35, .12], candles_few: [.5, .4, .5], candles_many: [1.3, .6, 1.2], candle_bank: [3, 1.1, 1.4], candle_drift: [5, .5, 4], candle_tall: [.5, 1.9, .5], wax_mound_a: [6, 2.4, 5], wax_mound_b: [10, 4.6, 9], wax_pillar: [1.6, 5, 1.6], wax_hill: [24, 11, 22], wax_figure_a: [1, 1.9, 1], wax_figure_b: [1, 1.9, 1], wax_figure_c: [1, 1.9, 1], lantern: [.3, .5, .3], brazier: [.9, 1.1, .9], pew: [2.4, 1, .7], column_fallen: [6, 1, 1], column_stump: [1.2, 2, 1.2], church_rubble: [4, 1.4, 3.6], window_lit: [2.4, 5, .5], statue_hood_a: [1, 2.6, 1], statue_hood_b: [1, 2.6, 1], bell_fallen: [2.4, 2, 2.4], root_curtain: [6, 14, 2], root_great: [9, 60, 8], root_knee: [4, 2.2, 2], root_arch: [9, 6, 3], stalagmite_a: [1.6, 4, 1.6], stalagmite_b: [3, 9, 3], stalactite: [3, 12, 3], cocoon_hung: [.8, 3.4, .8], cocoon_stood: [.8, 2, .7], silk_sheet: [5, 6, .4], silk_floor: [4, .1, 4], chain_long: [.4, 40, .4], cage_hung: [1.4, 9, 1.4], cage_fallen: [1.5, 1.6, 2.4], iron_rail: [3, 1.1, .1], gibbet: [2.6, 6, .6], cilia: [1.2, 1.6, 1.2], clot: [2, .5, 1.8], bone_walk: [1.8, .35, 4], body_wrapped: [.5, .35, 1.9], tooth_small: [.7, .9, .6], molar_a: [3.2, 3.6, 3], fang_a: [1.6, 6, 1.6], egg: [.9, 1.3, .9], egg_cluster: [3, 1.7, 2.6], cord: [6, .5, 1], pipes_a: [5, 14, 2.4], pipes_b: [7, 22, 3], pipe_fallen: [.7, .7, 6] };
const HANGING = new Set(['root_curtain', 'cocoon_hung', 'cage_hung', 'stalactite']), found = P.PARTS.get.bind(P.PARTS), made = new Set();
P.PARTS.get = name => { let p = found(name); if (!p && typeof name === 'string') { if (!SIZES[name]) console.warn(`! no part named '${name}'`); p = P.part(name, { size: SIZES[name] || [1, 1, 1] }); made.add(name); } return p; };

/* ---------------------------------------------------------------- shapes */
const shapes = new Map(), read = async (name, row) => {
  if (shapes.has(name)) return shapes.get(name);
  const file = path.join(PARTS_DIR, name + '.glb'), lods = [];
  if (fs.existsSync(file)) {
    const doc = await io().read(file);
    for (const n of doc.getRoot().listNodes()) { const m = /@(\d)$/.exec(n.getName()); if (m && n.getMesh()) lods[+m[1]] = n.getMesh().listPrimitives().map(q => { const A = k => q.getAttribute(k)?.getArray(); return { layer: q.getMaterial()?.getName() || 'stone', p: A('POSITION'), n: A('NORMAL'), uv: A('TEXCOORD_0'), c: A('COLOR_0'), i: q.getIndices().getArray() }; }); }
  }
  if (!lods[0]) {
    const [w, h, d] = row?.size || SIZES[name] || [1, 1, 1], y0 = HANGING.has(name) ? -h : 0, p = [], n = [], uv = [], c = [], i = [];
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) { const b = p.length / 3, u = (ax + 1) % 3, v = (ax + 2) % 3; for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const o = [0, 0, 0], q = [0, 0, 0]; o[ax] = s; o[u] = a; o[v] = e; q[ax] = s; p.push(o[0] * w / 2, y0 + h / 2 + o[1] * h / 2, o[2] * d / 2); n.push(...q); uv.push(a, e); c.push(.42, .4, .42, 0); } i.push(...(s > 0 ? [b, b + 1, b + 2, b, b + 2, b + 3] : [b, b + 2, b + 1, b, b + 3, b + 2])); }
    lods[0] = [{ layer: 'stone', p: Float32Array.from(p), n: Float32Array.from(n), uv: Float32Array.from(uv), c: Float32Array.from(c), i: Uint32Array.from(i) }]; lods[0].box = true;
  }
  const s = { name, lods, tri: l => (s.lod(l)).reduce((a, g) => a + g.i.length / 3, 0), lod: l => { for (let k = 1; k <= l; k++) if (!lods[k]) lods[k] = lods.box || lods[0].box ? lods[0] : lods[0].map(g => { const m = thin({ p: Array.from(g.p), n: Array.from(g.n), uv: Array.from(g.uv), c: Array.from(g.c), i: Array.from(g.i) }, Math.max(k === 1 ? 40 : 12, g.i.length / 3 * [.26, .06][k - 1]) | 0, [.03, .12][k - 1]); return { layer: g.layer, p: Float32Array.from(m.p), n: Float32Array.from(m.n), uv: Float32Array.from(m.uv), c: Float32Array.from(m.c), i: Uint32Array.from(m.i) }; }); return lods[l]; } };
  let r = 0, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const g of lods[0]) for (let k = 0; k < g.p.length; k += 3) { r = Math.max(r, Math.hypot(g.p[k], g.p[k + 1], g.p[k + 2])); for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], g.p[k + j]); hi[j] = Math.max(hi[j], g.p[k + j]); } }
  s.r = r; s.lo = lo; s.hi = hi; shapes.set(name, s); return s;
};

/* ---------------------------------------------------------------- surfaces: 512 maps with smaller copies, linear */
const STAND = { skulls: ['bone', [1, .96, .9]], femurs: ['bone', [.95, .9, .82]], dead: ['stone', [.62, .64, .66]], wax: ['bone', [1.5, 1.35, 1.05]], flesh: ['cloth', [.55, .16, .14]], hide: ['cloth', [.8, .5, .42]], silk: ['cloth', [1.3, 1.3, 1.25]], flow: ['rock', [1.5, 1.45, 1.35]] };
const lin = Float32Array.from({ length: 256 }, (_, k) => { const v = k / 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; }), skins = new Map();
async function skin(name) {
  if (skins.has(name)) return skins.get(name);
  let dir = path.join(REPO, 'public/textures/abyss', name), tint = [1, 1, 1]; if (!fs.existsSync(path.join(dir, 'c-512.webp'))) dir = path.join(REPO, 'public/textures/plain', name); if (!fs.existsSync(path.join(dir, 'c-512.webp'))) { const s = STAND[name] || ['stone', [1, 1, 1]]; dir = path.join(REPO, 'public/textures/plain', s[0]); tint = s[1]; if (!STAND[name]) console.warn(`! no surface '${name}'`); }
  const raw = async f => fs.existsSync(path.join(dir, f)) ? new Uint8Array(await sharp(path.join(dir, f)).resize(512, 512).removeAlpha().raw().toBuffer()) : null, C = await raw('c-512.webp'), N = await raw('n-512.webp') || new Uint8Array(512 * 512 * 3).map((_, k) => k % 3 === 2 ? 200 : 128);
  const level = (n, c, m) => ({ n, c, m }), a = new Float32Array(C.length), b = new Float32Array(N.length); for (let k = 0; k < C.length; k++) { a[k] = lin[C[k]] * tint[k % 3]; b[k] = k % 3 === 2 ? N[k] / 255 : N[k] / 127.5 - 1; }
  const l = [level(512, a, b)]; while (l[l.length - 1].n > 4) { const q = l[l.length - 1], n = q.n / 2, c = new Float32Array(n * n * 3), m = new Float32Array(n * n * 3); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let k = 0; k < 3; k++) { const o = (y * 2 * q.n + x * 2) * 3 + k, r = q.n * 3; c[(y * n + x) * 3 + k] = (q.c[o] + q.c[o + 3] + q.c[o + r] + q.c[o + r + 3]) / 4; m[(y * n + x) * 3 + k] = (q.m[o] + q.m[o + 3] + q.m[o + r] + q.m[o + r + 3]) / 4; } l.push(level(n, c, m)); }
  skins.set(name, l); return l;
}

/* ---------------------------------------------------------------- drawing: a z-buffer with what the light needs */
const N = W * H, Z = new Float32Array(N), ALB = new Float32Array(N * 3), NOR = new Float32Array(N * 3), GLOW = new Float32Array(N), ROUGH = new Float32Array(N), AO = new Float32Array(N);
let cam, drawn = 0; const T = new Float32Array(3 * 65536 * 4);
function look(x, y, z, yaw, pitch, fov = +(opt.fov || 72)) {     // yaw 0 looks north (-z), like the game
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), f = H / 2 / Math.tan(fov * DEG / 2);
  cam = { x, y, z, f, R: [cy, 0, -sy], U: [sy * sp, cp, cy * sp], F: [-sy * cp, sp, -cy * cp] }; Z.fill(0); GLOW.fill(0); drawn = 0;
}
let buf = new Float32Array(1 << 16);
// Draws one level of one shape: at (x, y, z), scale s, turned yaw / tx / tz as stream.js does.
function draw(groups, x, y, z, s = 1, yaw = 0, tx = 0, tz = 0) {
  const c = Math.cos(yaw), n = Math.sin(yaw), cx = Math.cos(tx), sx = Math.sin(tx), cz = Math.cos(tz), sz = Math.sin(tz), { R, U, F, f } = cam, near = .08;
  // rows of the turn: v -> roll, pitch, yaw
  const m = [c * cz + n * sx * sz, -c * sz + n * sx * cz, n * cx, cx * sz, cx * cz, -sx, -n * cz + c * sx * sz, n * sz + c * sx * cz, c * cx];
  const ox = x - cam.x, oy = y - cam.y, oz = z - cam.z;
  for (const g of groups) {
    const tex = opt.clay ? null : skins.get(g.layer), V = g.p.length / 3; if (buf.length < V * 9) buf = new Float32Array(V * 12); const B = buf;
    for (let v = 0; v < V; v++) {
      const a = g.p[v * 3] * s, b = g.p[v * 3 + 1] * s, d = g.p[v * 3 + 2] * s, wx = m[0] * a + m[1] * b + m[2] * d + ox, wy = m[3] * a + m[4] * b + m[5] * d + oy, wz = m[6] * a + m[7] * b + m[8] * d + oz;
      const p = g.n[v * 3], q = g.n[v * 3 + 1], r = g.n[v * 3 + 2], o = v * 9;
      B[o] = wx * R[0] + wz * R[2]; B[o + 1] = wx * U[0] + wy * U[1] + wz * U[2]; B[o + 2] = wx * F[0] + wy * F[1] + wz * F[2]; B[o + 3] = m[0] * p + m[1] * q + m[2] * r; B[o + 4] = m[3] * p + m[4] * q + m[5] * r; B[o + 5] = m[6] * p + m[7] * q + m[8] * r; B[o + 6] = wx; B[o + 7] = wy; B[o + 8] = wz;
    }
    drawn += g.i.length / 3;
    for (let t = 0; t < g.i.length; t += 3) {
      const ia = g.i[t], ib = g.i[t + 1], ic = g.i[t + 2], za = B[ia * 9 + 2], zb = B[ib * 9 + 2], zc = B[ic * 9 + 2];
      if (za < near && zb < near && zc < near) continue;
      if (za >= near && zb >= near && zc >= near) { tri(g, tex, B, [ia, ib, ic], [1, 0, 0, 0, 1, 0, 0, 0, 1]); continue; }
      // cut at the near plane: corners as shares of the three
      const id = [ia, ib, ic], zz = [za, zb, zc], poly = []; for (let k = 0; k < 3; k++) { const e = (k + 1) % 3, i0 = zz[k] >= near, i1 = zz[e] >= near, w = [0, 0, 0]; if (i0) { w[k] = 1; poly.push(w.slice()); w[k] = 0; } if (i0 !== i1) { const u = (near - zz[k]) / (zz[e] - zz[k]); w[k] = 1 - u; w[e] = u; poly.push(w); } }
      for (let k = 2; k < poly.length; k++) tri(g, tex, B, id, [...poly[0], ...poly[k - 1], ...poly[k]]);
    }
  }
}
function tri(g, tex, B, id, w) {
  const f = cam.f, X = [], Y = [], I = []; const a = id[0] * 9, b = id[1] * 9, c = id[2] * 9;
  for (let k = 0; k < 3; k++) { const p = w[k * 3], q = w[k * 3 + 1], r = w[k * 3 + 2], x = B[a] * p + B[b] * q + B[c] * r, y = B[a + 1] * p + B[b + 1] * q + B[c + 1] * r, z = B[a + 2] * p + B[b + 2] * q + B[c + 2] * r; I.push(1 / z); X.push(W / 2 + x / z * f); Y.push(H / 2 - y / z * f); }
  const area = (X[1] - X[0]) * (Y[2] - Y[0]) - (X[2] - X[0]) * (Y[1] - Y[0]); if (area >= -1e-9) return;   // (screen y runs down: a front face turns the other way)
  const x0 = Math.max(0, Math.ceil(Math.min(X[0], X[1], X[2]) - .5)), x1 = Math.min(W - 1, Math.floor(Math.max(X[0], X[1], X[2]) - .5)), y0 = Math.max(0, Math.ceil(Math.min(Y[0], Y[1], Y[2]) - .5)), y1 = Math.min(H - 1, Math.floor(Math.max(Y[0], Y[1], Y[2]) - .5)); if (x0 > x1 || y0 > y1) return;
  const ia = id[0], ib = id[1], ic = id[2], uv = g.uv, C = g.c, inv = 1 / area;
  // the texture's own directions on this face, and which of its smaller copies fits
  let L = null, Tx = 0, Ty = 0, Tz = 0, Bx = 0, By = 0, Bz = 0;
  if (tex) {
    const e1 = [B[b + 6] - B[a + 6], B[b + 7] - B[a + 7], B[b + 8] - B[a + 8]], e2 = [B[c + 6] - B[a + 6], B[c + 7] - B[a + 7], B[c + 8] - B[a + 8]], du1 = uv[ib * 2] - uv[ia * 2], dv1 = uv[ib * 2 + 1] - uv[ia * 2 + 1], du2 = uv[ic * 2] - uv[ia * 2], dv2 = uv[ic * 2 + 1] - uv[ia * 2 + 1], det = du1 * dv2 - du2 * dv1, k = det ? 1 / det : 0;
    Tx = (e1[0] * dv2 - e2[0] * dv1) * k; Ty = (e1[1] * dv2 - e2[1] * dv1) * k; Tz = (e1[2] * dv2 - e2[2] * dv1) * k; Bx = (e2[0] * du1 - e1[0] * du2) * k; By = (e2[1] * du1 - e1[1] * du2) * k; Bz = (e2[2] * du1 - e1[2] * du2) * k;
    let l = Math.hypot(Tx, Ty, Tz) || 1; Tx /= l; Ty /= l; Tz /= l; l = Math.hypot(Bx, By, Bz) || 1; Bx /= l; By /= l; Bz /= l;
    const full = (w[0] === 1 && w[4] === 1 && w[8] === 1), lvl = clamp(Math.round(.5 * Math.log2(Math.max(1, Math.abs(det) * 512 * 512 / Math.max(.25, full ? -area : -area * 4))) - .35), 0, tex.length - 1); L = tex[lvl];
  }
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const px = x + .5, py = y + .5, l0 = ((X[1] - px) * (Y[2] - py) - (X[2] - px) * (Y[1] - py)) * inv, l1 = ((X[2] - px) * (Y[0] - py) - (X[0] - px) * (Y[2] - py)) * inv, l2 = 1 - l0 - l1; if (l0 < 0 || l1 < 0 || l2 < 0) continue;
    const iz = l0 * I[0] + l1 * I[1] + l2 * I[2], o = y * W + x; if (iz <= Z[o]) continue; Z[o] = iz;
    const q0 = l0 * I[0] / iz, q1 = l1 * I[1] / iz, q2 = l2 * I[2] / iz, wa = q0 * w[0] + q1 * w[3] + q2 * w[6], wb = q0 * w[1] + q1 * w[4] + q2 * w[7], wc = 1 - wa - wb, o3 = o * 3;
    let nx = B[a + 3] * wa + B[b + 3] * wb + B[c + 3] * wc, ny = B[a + 4] * wa + B[b + 4] * wb + B[c + 4] * wc, nz = B[a + 5] * wa + B[b + 5] * wb + B[c + 5] * wc;
    const r = (C[ia * 4] * wa + C[ib * 4] * wb + C[ic * 4] * wc) * 2, gg = (C[ia * 4 + 1] * wa + C[ib * 4 + 1] * wb + C[ic * 4 + 1] * wc) * 2, bl = (C[ia * 4 + 2] * wa + C[ib * 4 + 2] * wb + C[ic * 4 + 2] * wc) * 2, gl = C[ia * 4 + 3] * wa + C[ib * 4 + 3] * wb + C[ic * 4 + 3] * wc;
    if (L) {
      const u = uv[ia * 2] * wa + uv[ib * 2] * wb + uv[ic * 2] * wc, v = uv[ia * 2 + 1] * wa + uv[ib * 2 + 1] * wb + uv[ic * 2 + 1] * wc, n = L.n, tx = Math.floor((u - Math.floor(u)) * n) % n, ty = n - 1 - Math.floor((v - Math.floor(v)) * n) % n, k = (ty * n + tx) * 3;
      ALB[o3] = L.c[k] * r; ALB[o3 + 1] = L.c[k + 1] * gg; ALB[o3 + 2] = L.c[k + 2] * bl; ROUGH[o] = L.m[k + 2];
      const mx = L.m[k], my = L.m[k + 1], mz = Math.sqrt(Math.max(.05, 1 - mx * mx - my * my)), l = 1 / (Math.hypot(nx, ny, nz) || 1); nx = nx * l * mz + Tx * mx + Bx * my; ny = ny * l * mz + Ty * mx + By * my; nz = nz * l * mz + Tz * mx + Bz * my;
    } else { ALB[o3] = .42 * r; ALB[o3 + 1] = .4 * gg; ALB[o3 + 2] = .38 * bl; ROUGH[o] = .8; }
    const l = 1 / (Math.hypot(nx, ny, nz) || 1); NOR[o3] = nx * l; NOR[o3 + 1] = ny * l; NOR[o3 + 2] = nz * l; GLOW[o] = gl; AO[o] = 1;
  }
}

/* ---------------------------------------------------------------- light */
// The realm's light as vault.js gives it (P.LIGHT), or this first guess at it. Linear colours.
const LIGHT = { sky: [.11, .27, .31], ground: [.035, .06, .075], key: [.10, .24, .27], dir: [.35, .85, .4], fog: [.018, .052, .064], density: .0062, exposure: 1.35, lamp: [3.4, 1.62, .55], corpse: [.5, 1.35, 1.25], heart: [5.5, .42, .3], ...(P.LIGHT || {}) };
const WARM = 0, tone = v => { v *= .6; return clamp((v * (2.51 * v + .03)) / (v * (2.43 * v + .59) + .14)); }, gam = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
const h2 = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); };
// What each ground channel looks like, roughly (floor.js draws the real one).
const FLOOR = { flags: [.115, .11, .10], ash: [.018, .018, .019], bone: [.30, .27, .21], skin: [.085, .034, .032], silt: [.20, .185, .155], wet: [.02, .018, .018], wax: [.42, .35, .22], loam: [.028, .022, .017] }, ROCK = [.045, .05, .052], CH = P.CHANNELS ? Object.keys(P.CHANNELS) : Object.keys(FLOOR);
let world = null, _b = null, _bx = 1e9, _bz = 1e9, alone = null;
function ground(x, z, o3, o) {                                    // the floor's colour at a point
  const bx = Math.floor(x / 128), bz = Math.floor(z / 128); if (bx !== _bx || bz !== _bz) { _bx = bx; _bz = bz; _b = world.block(bx, bz); if (!_b.masks) world.masks(_b); }
  const m = _b.masks, u = Math.min(127, x - bx * 128 | 0), v = Math.min(127, z - bz * 128 | 0), k = (v * 128 + u) * 4, n = vn(x * 1.7, z * 1.7) * .5 + vn(x * 6.1, z * 6.1) * .3 + vn(x * 23, z * 23) * .2, c = [ROCK[0], ROCK[1], ROCK[2]]; let rough = .85;
  const order = [4, 7, 1, 2, 3, 6, 0, 5]; for (const i of order) { const w0 = (i < 4 ? m.a : m.b)[k + (i & 3)] / 255; if (w0 < .02) continue; const w = clamp((w0 * 1.7 - 1 + n) * 2.2 + .25 * w0), t = FLOOR[CH[i]] || ROCK; if (i === 5) { const wet = clamp((w0 * 1.5 - .5 + n * .4) * 2); for (let j = 0; j < 3; j++) c[j] = lerp(c[j] * (1 - w0 * .5), t[j], wet); rough = lerp(rough, .12, wet); } else for (let j = 0; j < 3; j++) c[j] = lerp(c[j], t[j], w); }
  const flag = m.a[k] > 120 ? ((Math.floor(z / .8) & 1 ? x + .5 : x) % 1 + 1) % 1 < .05 || ((z / .8) % 1 + 1) % 1 < .06 ? .55 : .85 + h2(Math.floor((Math.floor(z / .8) & 1 ? x + .5 : x)), Math.floor(z / .8)) * .3 : 1;
  for (let j = 0; j < 3; j++) ALB[o3 + j] = c[j] * (.7 + n * .6) * flag; const e = .35 * (1 - (rough < .3)), nx = (vn(x * 5 + 9, z * 5) - .5) * e, nz = (vn(x * 5, z * 5 + 9) - .5) * e; NOR[o3] = nx; NOR[o3 + 1] = 1; NOR[o3 + 2] = nz; ROUGH[o] = rough; GLOW[o] = 0;
}
function shade(rgb, { lamps = [], studio = false, top = false, sky = true } = {}) {
  const { R, U, F, f } = cam, cell = 16, near = new Map(), D = studio ? [Math.sin(cam.yaw0 - 1) * .72, .62, Math.cos(cam.yaw0 - 1) * .72] : LIGHT.dir, dl = Math.hypot(...D), kx = D[0] / dl, ky = D[1] / dl, kz = D[2] / dl, sun = studio ? [2.6, 2.3, 1.85] : LIGHT.key.map(v => v * (top ? 5 : 1)), hs = studio ? [.62, .68, .76] : LIGHT.sky.map(v => v * (top ? 4 : 1)), hg = studio ? [.26, .23, .2] : LIGHT.ground.map(v => v * (top ? 4 : 1)), bright = +(opt.bright || 1);
  if (lamps.length < 4000) for (const l of lamps) { const r = l.reach; for (let i = Math.floor((l.x - r) / cell); i <= Math.floor((l.x + r) / cell); i++) for (let j = Math.floor((l.z - r) / cell); j <= Math.floor((l.z + r) / cell); j++) { const k = i * 65536 + j; let a = near.get(k); if (!a) near.set(k, a = []); a.push(l); } }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const o = y * W + x, o3 = o * 3, vx = (x + .5 - W / 2) / f, vy = -(y + .5 - H / 2) / f, dx = R[0] * vx + U[0] * vy + F[0], dy = U[1] * vy + F[1], dz = R[2] * vx + U[2] * vy + F[2]; let iz = Z[o], hit = iz > 0;
    if (dy < -1e-5) { const t = cam.y / -dy; if (t < 3000 && (!hit || t < 1 / iz)) { iz = 1 / t; hit = true; if (studio) { ALB[o3] = ALB[o3 + 1] = ALB[o3 + 2] = .1; NOR[o3] = NOR[o3 + 2] = 0; NOR[o3 + 1] = 1; ROUGH[o] = 1; GLOW[o] = 0; } else ground(cam.x + dx * t, cam.z + dz * t, o3, o); } }
    let r, g, b; const len = Math.hypot(vx, vy, 1);
    if (!hit) { if (studio) { r = g = b = .2; } else { const e = dy / Math.hypot(dx, dy, dz), k = clamp(e * 1.6), a = Math.atan2(dx, dz); r = LIGHT.fog[0] * (1 - k * .55); g = LIGHT.fog[1] * (1 - k * .5); b = LIGHT.fog[2] * (1 - k * .45); const s = 210, su = Math.floor(a * s), sv = Math.floor(e * s), q = h2(su, sv); if (q > .985 - k * .02) { const w = (q - .965) * 14 * clamp(e * 3); r += .12 * w; g += .55 * w; b += .5 * w; } } }
    else {
      const t = 1 / iz, px = cam.x + dx * t, py = cam.y + dy * t, pz = cam.z + dz * t, nx = NOR[o3], ny = NOR[o3 + 1], nz = NOR[o3 + 2], h = ny * .5 + .5, k = clamp(nx * kx + ny * ky + nz * kz); let lr = lerp(hg[0], hs[0], h) + sun[0] * k, lg = lerp(hg[1], hs[1], h) + sun[1] * k, lb = lerp(hg[2], hs[2], h) + sun[2] * k;
      const shine = (1 - ROUGH[o]) ** 2 * .9; let sr = 0, sg = 0, sb = 0; const el = 1 / Math.hypot(dx, dy, dz), ex = -dx * el, ey = -dy * el, ez = -dz * el, dot = nx * ex + ny * ey + nz * ez, rx = 2 * dot * nx - ex, ry = 2 * dot * ny - ey, rz = 2 * dot * nz - ez;
      if (shine > .02 && !studio) { const fr = shine * (.12 + .88 * (1 - clamp(dot)) ** 4); sr += LIGHT.sky[0] * fr * 1.5 * clamp(ry + .3); sg += LIGHT.sky[1] * fr * 1.5 * clamp(ry + .3); sb += LIGHT.sky[2] * fr * 1.5 * clamp(ry + .3); }
      const list = near.get(Math.floor(px / cell) * 65536 + Math.floor(pz / cell)); if (list) for (const l of list) { const ax = l.x - px, ay = l.y - py, az = l.z - pz, d2 = ax * ax + ay * ay + az * az; if (d2 > l.reach * l.reach) continue; const d = Math.sqrt(d2) || .01, fall = (1 - d / l.reach) ** 2, c = clamp((nx * ax + ny * ay + nz * az) / d * .8 + .2) * fall * l.power; lr += l.c[0] * c; lg += l.c[1] * c; lb += l.c[2] * c; if (shine > .05) { const s = Math.max(0, (rx * ax + ry * ay + rz * az) / d) ** 40 * shine * fall * 3; sr += l.c[0] * s; sg += l.c[1] * s; sb += l.c[2] * s; } }
      const e = GLOW[o] * (studio ? 3 : 5.8); r = ALB[o3] * lr + sr + ALB[o3] * e; g = ALB[o3 + 1] * lg + sg + ALB[o3 + 1] * e; b = ALB[o3 + 2] * lb + sb + ALB[o3 + 2] * e;
      if (!studio && !top) { const w = 1 - Math.exp(-((t * len * LIGHT.density) ** 2) - t * len * .0011); r = lerp(r, LIGHT.fog[0], w); g = lerp(g, LIGHT.fog[1], w); b = lerp(b, LIGHT.fog[2], w); }
    }
    rgb[o3] = r * bright; rgb[o3 + 1] = g * bright; rgb[o3 + 2] = b * bright;
  }
  // a little bloom round what glows, at an eighth of the size
  if (!studio && !top) { const w = W >> 3, hh = H >> 3; let a = new Float32Array(w * hh * 3), b = new Float32Array(w * hh * 3); for (let y = 0; y < hh * 8; y++) for (let x = 0; x < w * 8; x++) { const o = (y * W + x) * 3, q = ((y >> 3) * w + (x >> 3)) * 3; for (let k = 0; k < 3; k++) a[q + k] += Math.min(6, Math.max(0, rgb[o + k] - .9)) / 64; } for (let pass = 0; pass < 2; pass++) for (const [sx, sy] of [[1, 0], [0, 1]]) { b.fill(0); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) for (let j = -4; j <= 4; j++) { const X = x + j * sx, Y = y + j * sy; if (X < 0 || Y < 0 || X >= w || Y >= hh) continue; const g = [.2, .16, .12, .07, .05][Math.abs(j)] ; for (let k = 0; k < 3; k++) b[(y * w + x) * 3 + k] += a[(Y * w + X) * 3 + k] * g; } [a, b] = [b, a]; }
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const u = clamp(x / 8 - .5, 0, w - 1.001), v = clamp(y / 8 - .5, 0, hh - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j; for (let k = 0; k < 3; k++) { const q = (j * w + i) * 3 + k; rgb[(y * W + x) * 3 + k] += (lerp(lerp(a[q], a[q + 3], fu), lerp(a[q + w * 3], a[q + w * 3 + 3], fu), fv)) * .8; } } }
  const px = Buffer.alloc(N * 3), ex = studio ? 1 : LIGHT.exposure; for (let k = 0; k < N * 3; k++) px[k] = gam(tone(rgb[k] * ex)) * 255; return px;
}
const rows = [], keep = async (px, label) => { let s = sharp(px, { raw: { width: W, height: H, channels: 3 } }); if (SS > 1) s = s.resize(W / SS, H / SS); const w = W / SS, h = H / SS; rows.push(await s.composite([{ input: Buffer.from(`<svg width="${w}" height="22"><rect width="${Math.min(w, label.length * 7.4 + 12)}" height="20" fill="#0009"/><text x="6" y="14" font-family="monospace" font-size="12" fill="#fff">${label.replace(/[<&]/g, ' ')}</text></svg>`), left: 0, top: 0 }]).png({ compressionLevel: 3 }).toBuffer()); };

const rgb = new Float32Array(N * 3), man = { layer: 'cloth', p: [], n: [], uv: [], c: [], i: [] };
{ const prof = [[0, 0], [.2, .02], [.23, .8], [.27, 1.35], [.12, 1.48], [.12, 1.6], [.13, 1.72], [0, 1.78]], seg = 10; prof.forEach(([r, y], k) => { for (let s = 0; s <= seg; s++) { const a = s / seg * 6.2832; man.p.push(Math.sin(a) * r, y, Math.cos(a) * r); man.n.push(Math.sin(a), k ? 0 : -1, Math.cos(a)); man.uv.push(s / seg, y); man.c.push(1, .1, .06, 0); if (k && s < seg) { const o = k * (seg + 1) + s, q = o - seg - 1; man.i.push(q, q + 1, o, q + 1, o + 1, o); } } }); for (const k of ['p', 'n', 'uv', 'c']) man[k] = Float32Array.from(man[k]); }

if (opt.parts) {
  /* ---------------------------------------------------------------- a sheet of parts */
  const names = String(opt.parts).split(',').flatMap(n => n.endsWith('*') ? fs.readdirSync(PARTS_DIR).filter(f => f.startsWith(n.slice(0, -1)) && f.endsWith('.glb')).map(f => f.slice(0, -4)).sort() : [n]), all = opt.lod === 'all', row = []; let x = 0, tall = .5, deep = .5;
  for (const n of names) { const s = await read(n, found(n)); for (const l of all ? [0, 1, 2] : [+(opt.lod || 0)]) { const g = s.lod(l); for (const q of g) await skin(q.layer); row.push({ s, g, x: x - s.lo[0], z: -(s.lo[2] + s.hi[2]) / 2, y: s.lo[1] < -.5 ? -s.lo[1] : 0 }); const w = s.hi[0] - s.lo[0]; x += w + Math.max(.15, w * .1); tall = Math.max(tall, s.hi[1] - Math.min(0, s.lo[1])); deep = Math.max(deep, s.hi[2] - s.lo[2]); if (l === (all ? 0 : +(opt.lod || 0))) console.log(n.padEnd(20), [0, 1, 2].map(k => s.tri(k)).join(' / ').padEnd(22), `${(s.hi[0] - s.lo[0]).toFixed(2)} x ${(s.hi[1] - s.lo[1]).toFixed(2)} x ${(s.hi[2] - s.lo[2]).toFixed(2)} m, foot ${s.lo[1].toFixed(2)}`, [...new Set(g.map(q => q.layer))].join(' '), s.lods[0].box ? '(not made: a box)' : ''); } }
  await skin('cloth'); const views = String(opt.views || '25:14').split(',').map(v => v.split(':').map(Number)), wide = x + (x < 40 ? .9 : 0);
  for (const [yaw, pitch] of views) {
    const fov = 40, a = yaw * DEG, p = (pitch ?? 12) * DEG, d = (Math.max(wide * (Math.abs(Math.cos(a)) + .02) / (W / H), tall * 1.08) / 2 / Math.tan(fov * DEG / 2) + deep / 2 * Math.abs(Math.cos(a)) + wide / 2 * Math.abs(Math.sin(a)) * .7) * 1.06 / +(opt.zoom || 1), cx = x / 2 - (x < 40 ? .4 : 0), cy = +(opt.height || tall * .48);
    look(cx + Math.sin(a) * Math.cos(p) * d, cy + Math.sin(p) * d, Math.cos(a) * Math.cos(p) * d, a, -p, fov); cam.yaw0 = a;
    for (const q of row) draw(q.g, q.x, q.y, q.z); if (x < 40) draw([man], -.55, 0, 0);
    const lamps = opt.dark ? [{ x: cx + Math.sin(a - .9) * wide * .5, y: tall * .5 + 1, z: Math.cos(a - .9) * wide * .4 + deep, c: LIGHT.lamp, reach: Math.max(7, wide), power: 1 }] : []; if (opt.dark) world = world || P.world(7);
    await keep(shade(rgb, { studio: !opt.dark, lamps }), `yaw ${yaw} pitch ${pitch ?? 12}  ${names.length < 9 ? names.join('  ') : names.length + ' parts'}${opt.lod ? '  lod ' + opt.lod : ''}`);
  }
} else {
  /* ---------------------------------------------------------------- the country */
  world = P.world(+(opt.seed || 7)); let ox = 0, oz = 0, views;
  const parse = (v, wx, wz) => { const [x, z, yaw = 0, y = 1.68, pitch = 0] = String(v).split(',').map(Number); return { x: x + wx, z: z + wz, yaw, y, pitch }; };
  if (opt.land) {
    let at = opt.block && String(opt.block).split(',').map(Number);
    if (!at) { let best = -1e9; for (let bz = -5; bz < 68; bz++) for (let bx = -36; bx < 36; bx++) { if (P.landAt(bx * 128 + 64, bz * 128 + 64) !== opt.land || P.edge(bx * 128 + 64, bz * 128 + 64) < 200) continue; let s = -Math.hypot(bx * 128 - 0, bz * 128) / 4000; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (P.landAt((bx + i) * 128 + 64, (bz + j) * 128 + 64) === opt.land) s++; for (const l of P.LANDMARKS) if (Math.hypot(l.x - bx * 128 - 64, l.z - bz * 128 - 64) < l.r + 150) s -= 4; for (const r of P.ROADS) if (Math.abs(P.toRoad(r, bx * 128 + 64, bz * 128 + 64)) < 60) s -= .5; if (s > best) { best = s; at = [bx, bz]; } } }
    if (!at) { console.error('no land named', opt.land, [...P.LANDS.keys()].join(' ')); process.exit(1); }
    ox = at[0] * 128; oz = at[1] * 128; if (opt.alone) alone = at; const b = world.block(...at), t0 = performance.now(); for (let k = 1; k < 9; k++) P.world(k).block(...at); const ms = (performance.now() - t0) / 8;
    let tris = 0; for (const it of b.items) tris += (await read(it.part.name, it.part)).tri(0) * it.n; console.log(`${opt.land} block ${at} (world ${ox}, ${oz}) seed ${opt.seed || 7}: ${b.count} things of ${b.items.length} kinds, ${b.lamps.length} lamps, ${b.graves.length / 2} graves, ${(tris / 1000).toFixed(0)}k triangles at full detail, ${ms.toFixed(2)} ms to make`);
    console.log('  ' + b.items.map(i => i.part.name + ' ' + i.n).join(', '));
    if (many.view.length) views = many.view.map(v => parse(v, ox, oz)); else if (!opt.top) { views = []; for (const [x, z, yaw] of [[64, 120, 0], [8, 40, 270], [100, 10, 160], [40, 70, 30]]) { const p = { x: ox + x, z: oz + z }; world.resolve(p, .6); views.push({ ...p, yaw, y: 1.68, pitch: 0 }); } }
  } else views = many.at.map(v => parse(v, 0, 0));
  if (made.size) console.log('boxes stand in for:', [...made].join(' '));
  const lampOf = l => { const c = Array.isArray(l.color) ? l.color.map(v => v * 3) : l.color === 2 ? LIGHT.corpse : LIGHT.lamp; return { x: l.x, y: l.y, z: l.z, c, reach: l.reach || 7 * (l.size || 1), power: l.power || 1 }; };
  const scene = async (vx, vz, range, eye, top) => {
    const lamps = [], b0 = Math.floor((vx - range) / 128), b1 = Math.floor((vx + range) / 128), c0 = Math.floor((vz - range) / 128), c1 = Math.floor((vz + range) / 128);
    const thing = async (part, x, y, z, s, yaw, tx, tz) => {
      const S = await read(part.name, part), d = Math.hypot(x - cam.x, z - cam.z), r = S.r * s; if (!top) { const cx = x - cam.x, cz = z - cam.z, cyy = y - cam.y, q = cx * cam.F[0] + cyy * cam.F[1] + cz * cam.F[2]; if (q < -r || d - r > (part.far || 200)) return; const side = Math.abs(cx * cam.R[0] + cz * cam.R[2]); if (side * cam.f > (Math.max(0, q) + r) * W / 2 + r * cam.f * 1.5) return; }
      const near = Math.max(0, d - r), size = Math.max(.6, Math.min(6, r)), l = top ? 1 : near < 26 * size ? 0 : near < 75 * size ? 1 : 2, g = S.lod(l); for (const q of g) await skin(q.layer); draw(g, x, y, z, s, yaw, tx, tz);
    };
    for (let bz = c0; bz <= c1; bz++) for (let bx = b0; bx <= b1; bx++) { if (alone && (bx !== alone[0] || bz !== alone[1])) continue; const b = world.block(bx, bz); if (!b.inside) continue; for (const it of b.items) for (let k = 0; k < it.n; k++) { const o = k * 8, D = it.data; await thing(it.part, b.x0 + D[o], D[o + 1], b.z0 + D[o + 2], D[o + 3], D[o + 4], D[o + 5], D[o + 6]); } for (const l of b.lamps) lamps.push(lampOf(l)); }
    for (const f of world.fixed) if (f.part.macro && Math.hypot(f.x - vx, f.z - vz) < (top ? range : f.part.far || 2600)) await thing(f.part, f.x, f.y, f.z, f.s, f.yaw, f.tx, f.tz);
    if (Math.hypot(vx, vz) < 400) lamps.push({ x: 0, y: 30, z: 0, c: LIGHT.heart, reach: 130, power: 1 });
    return lamps;
  };
  if (opt.top) {
    const span = +(opt.span || 144), c = opt.land ? { x: ox + 64, z: oz + 64 } : views[0], h = 420, fov = 2 * Math.atan(span / 2 / h) / DEG; look(c.x, h, c.z, 0, -Math.PI / 2, fov); const lamps = await scene(c.x, c.z, span * .8, 0, true); await keep(shade(rgb, { lamps, top: true }), `${opt.land || 'world'} from above, ${span} m, middle ${c.x.toFixed(0)}, ${c.z.toFixed(0)}; ${lamps.length} lamps`);
  } else for (const v of views) {
    const t0 = performance.now(); look(v.x, v.y, v.z, v.yaw * DEG, v.pitch * DEG); const lamps = await scene(v.x, v.z, +(opt.range || 230), v.y), px = shade(rgb, { lamps }); await keep(px, `${opt.land || 'world'} ${(v.x - ox).toFixed(0)},${(v.z - oz).toFixed(0)},${v.yaw}  (world ${v.x.toFixed(0)}, ${v.z.toFixed(0)})  ${(drawn / 1000).toFixed(0)}k triangles`); console.log(`view ${v.x.toFixed(0)}, ${v.z.toFixed(0)}, ${v.yaw}: ${(drawn / 1000).toFixed(0)}k triangles, ${(performance.now() - t0).toFixed(0)} ms`);
  }
}
const hh = H / SS, ww = W / SS; fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
await sharp({ create: { width: ww, height: hh * rows.length + 4 * (rows.length - 1), channels: 3, background: '#000' } }).composite(rows.map((input, k) => ({ input, left: 0, top: k * (hh + 4) }))).png({ compressionLevel: 3 }).toFile(out);
console.log('wrote', out, `${ww}x${hh * rows.length}`);
