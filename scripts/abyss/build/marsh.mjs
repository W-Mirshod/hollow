// The Hollow: the Blood Marsh. Clots with rims like dried mud, villi that stand for reeds, walks of ribs, the wrapped dead,
// valves like doors, veins on stilts like mangroves, a vessel for a column, the ferryman's post and his boat, a chapel wall.
//   node scripts/abyss/build/marsh.mjs [name ...]
//
// How these are made: a colour is asked for as the eye should see it and divided by the mean colour of its surface. All that
// stands here stands in blood, so tide() stains every foot of it to the same height, with the dry line old floods leave.
// Thin things (stems, ribs, twigs) have their second and third level by hand: fewer and thicker, never thinned.
import fs from 'node:fs';
import path from 'node:path';
import { REPO, sharp } from '../../plain/tools.mjs';
import { Shape, box, lathe, tube, sheet, face, extrude, put, warp, normals, TILE, rng, noise, fbm, clamp, lerp, smooth, build } from '../kit.mjs';

const { PI, sin, cos, abs, hypot, max, min, sqrt, floor, atan2 } = Math, TAU = PI * 2;

/* ---------------------------------------------------------------- colour */
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, rgb = (r, g, b) => [lin(r / 255), lin(g / 255), lin(b / 255)];
const mix = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; }, mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const MEAN = {};
for (const name of ['bone', 'cloth', 'hide', 'iron', 'planks', 'stone']) for (const world of ['abyss', 'plain']) {
  const f = path.join(REPO, 'public/textures', world, name, 'c-512.webp'); if (!fs.existsSync(f)) continue;
  const d = await sharp(f).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer(), s = [0, 0, 0]; for (let k = 0; k < d.length; k++) s[k % 3] += lin(d[k] / 255) / (d.length / 3); MEAN[name] = s; break;
}
// A tint that makes `layer` look the colour fn gives; keep: how much of the surface's own hue stays.
const paint = (layer, fn, keep = .15) => { const m = MEAN[layer], g = (m[0] + m[1] + m[2]) / 3, d = m.map(v => lerp(v, g, keep)); return (...a) => { const c = typeof fn === 'function' ? fn(...a) : fn, k = max(1, c[0] / d[0] / 2, c[1] / d[1] / 2, c[2] / d[2] / 2); return [c[0] / d[0] / k, c[1] / d[1] / k, c[2] / d[2] / k]; }; };

const BLOOD = rgb(32, 18, 17), CLOT = rgb(54, 36, 33), CRUST = rgb(110, 86, 70), SERUM = rgb(152, 128, 98);
const BONE = rgb(198, 187, 160), BONE_OLD = rgb(140, 126, 100), LINEN = rgb(176, 167, 148), LINEN_OLD = rgb(126, 116, 98), SINEW = rgb(170, 148, 114);
const FLESH = rgb(80, 58, 53), FAT = rgb(170, 140, 112), HIDE = rgb(138, 104, 88), VEIN = rgb(68, 57, 60), STONE = rgb(150, 146, 134), STONE_OLD = rgb(98, 97, 90), WOOD = rgb(110, 97, 80), IRON = rgb(66, 60, 54), BRONZE = rgb(112, 98, 62);
// What the blood has done to a foot: dark to the height of the last flood, and a thin dry line where it stood longest.
const tide = (c, x, y, z, h = .34, seed = 1) => { const e = h * (1 + .45 * noise(x * 2.1, 0, z * 2.1, seed) + .3 * noise(x * 9, y * 3, z * 9, seed + 1)), k = smooth(e, e * .72, y); return mix(mix(c, SERUM, .5 * smooth(e * .8, e, y) * smooth(e * 1.25, e, y)), BLOOD, k * .92); };
const bone = ({ seed = 1, foot = 0, old = .5 } = {}) => paint('bone', (x, y, z, nx, ny) => { let c = mix(BONE, BONE_OLD, old + .8 * fbm(x * 2.3, y * 2.3, z * 2.3, seed)); c = mul(c, .82 + .2 * ny); return foot ? tide(c, x, y, z, foot, seed) : c; });
const sinew = (foot = 0) => paint('hide', (x, y, z) => { const c = mix(SINEW, HIDE, .3 + .6 * noise(x * 7, y * 7, z * 7, 4)); return foot ? tide(c, x, y, z, foot) : c; });

/* ---------------------------------------------------------------- tools */
const grid = (fn, nu, nv, o) => sheet(fn, nu, nv, { double: false, ...o });
// A smooth line through hand-set points [x, y, z, r], n pieces between two.
function line(P, n = 3) {
  const out = []; for (let k = 0; k < P.length - 1; k++) { const a = P[max(0, k - 1)], b = P[k], c = P[k + 1], d = P[min(P.length - 1, k + 2)]; for (let j = 0; j < n; j++) { const t = j / n; out.push(b.map((_, q) => { const v = .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t); return q === 3 ? max(.002, v) : v; })); } }
  out.push(P[P.length - 1].slice()); return out;
}
// Stretches three finished levels to the size their row in marsh.js promises (they are built close to it), all by the finest's
// measure, so that none of them jumps.
function fitAll(list, size) {
  const b = list[0].bounds, k = size.map((v, q) => v / b.size[q]), m = [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2];
  for (const s of list) for (const g of s.groups.values()) for (let v = 0; v < g.p.length; v += 3) for (let q = 0; q < 3; q++) g.p[v + q] = (g.p[v + q] - m[q]) * k[q];
  return list;
}
const levels = (size, make, o = {}) => fitAll([0, 1, 2].map(make), size).map(s => s.shade({ rays: 40, ...o }));

/* ---------------------------------------------------------------- villi */
// One stem: soft, thickest near its round tip, bent over by the stream it once stood in. flat > 1: a tongue rather than a finger.
function stem(s, l, x, z, h, { r = .022, yaw = 0, lean = .4, curl = .3, flat = 1, droop = 0, y = 0, foot = CLOT, tip = FAT, seed = 1 }) {
  const T = [[0, .4, .72, .92, 1], [0, .55, 1], [0, 1]][l], W = [[.8, .62, .85, 1.3, .06], [.9, .95, .5], [1.1, .9]][l], fat = r * [1, 1.35, 2.1][l];
  const m = tube(T.map((t, k) => [0, h * (t - curl * .34 * t ** 4 - droop * 1.35 * t * t), h * (lean * t ** 1.6 + curl * .5 * t ** 4 + droop * .3 * t), fat * W[k]]), 3, { cap: false, tile: TILE.hide / 4 }), tone = .75 + .5 * noise(x * 9, 2, z * 9, seed);
  s.add(m, 'hide', { at: [x, y, z], rot: [0, yaw, 0], scale: [flat, 1, 1], tint: paint('hide', (a, b, c) => { const k = clamp(droop ? hypot(a - x, c - z) / (h * .5) : (b - y) / (h * .8)); return mul(mix(mix(BLOOD, foot, k * 3), tip, smooth(.25, 1, k)), tone); }), sway: (a, b, c) => droop ? .2 * clamp(hypot(a - x, c - z) / h) : .55 * clamp((b - y) / h) ** 1.6 });
}

/* ---------------------------------------------------------------- crusts of blood */
// A pool that dried: split into plates (cells round scattered points), each curling up at its edge, most of all at the shore.
function crust(l, { w, d, n, seed, rim, low = .05, dry = .5 }) {
  const R = rng(seed), s = new Shape(), P = [], out = a => 1 + .13 * sin(a * 2 + seed) + .1 * sin(a * 3 + seed * 2.7) + .05 * sin(a * 7 + seed), at = (a, r) => [sin(a) * r * out(a) * w / 2, cos(a) * r * out(a) * d / 2], cell = sqrt(w * d * .78 / n);
  for (let k = 0; k < n; k++) { const p = at(k * 2.39996 + seed, sqrt((k + .4) / n) * .93); P.push([p[0] + (R() - .5) * cell * .55, p[1] + (R() - .5) * cell * .55]); }
  const ghosts = floor(sqrt(n) * 4.4); for (let k = 0; k < ghosts; k++) P.push(at(k / ghosts * TAU + R() * .2, 1.1 + cell / min(w, d) + R() * .12));
  const far = p => { const a = atan2(p[0] / w, p[1] / d); return hypot(p[0] / w, p[1] / d) * 2 / out(a); };
  for (let k = 0; k < n; k++) {
    let Q = [[-99, -99], [-99, 99], [99, 99], [99, -99]]; const c0 = P[k];
    for (let j = 0; j < P.length; j++) { if (j === k) continue; const mx = (P[j][0] + c0[0]) / 2, mz = (P[j][1] + c0[1]) / 2, nx = P[j][0] - c0[0], nz = P[j][1] - c0[1], side = q => (q[0] - mx) * nx + (q[1] - mz) * nz, o = []; for (let i = 0; i < Q.length; i++) { const a = Q[i], b = Q[(i + 1) % Q.length], u = side(a), v = side(b); if (u <= 0) o.push(a); if (u < 0 !== v < 0) { const t = u / (u - v); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } Q = o; }
    Q = Q.filter((q, i) => hypot(q[0] - Q[(i + 1) % Q.length][0], q[1] - Q[(i + 1) % Q.length][1]) > cell * .12); if (Q.length < 3) continue;
    const shore = smooth(.62, 1, max(...Q.map(far))); if (l === 2 && !shore && k % 2) continue;
    if (l === 0) Q = Q.flatMap((q, i) => { const a = Q[(i + Q.length - 1) % Q.length], b = Q[(i + 1) % Q.length], f = .16 + R() * .14, g = .16 + R() * .14; return [[lerp(q[0], a[0], f), lerp(q[1], a[1], f)], [lerp(q[0], b[0], g), lerp(q[1], b[1], g)]]; });
    const c = Q.reduce((a, q) => [a[0] + q[0] / Q.length, a[1] + q[1] / Q.length], [0, 0]), tilt = (R() - .5) * .6, turn = R() * TAU, base = low * (.5 + R() * .9);
    // rings from the plate's middle out over its lip and back in under it
    const lift = Q.map(q => { const o = smooth(.6, 1.02, far(q)), a = atan2(q[0] - c[0], q[1] - c[1]); return base + low * .7 + (rim - low) * o * (.62 + .5 * noise(q[0] * 1.7, 3, q[1] * 1.7, seed)) + low * tilt * cos(a - turn); });
    const ring = (f, y) => Q.map((q, i) => { const e = hypot(q[0] - c[0], q[1] - c[1]), k2 = max(.2, (1 - .06 * cell / e)) * f(i, e); return [c[0] + (q[0] - c[0]) * k2, y(i), c[1] + (q[1] - c[1]) * k2]; });
    const curl = (i, e) => 1 - .16 * min(1, (lift[i] - base) / e), rings = [ring(() => .6, i => base + (lift[i] - base) * .13), ...(l || !shore ? [] : [ring((i, e) => .9, i => base + (lift[i] - base) * .56)]), ring(curl, i => lift[i])]; if (l === 0 && shore > .2) rings.push(ring((i, e) => curl(i, e) + .015, i => lift[i] - .02 - rim * .03)); rings.push(ring(() => shore > .2 ? .62 : .84, () => -.02));
    const m = { p: [], n: [], uv: [], i: [] }, V = p => { m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(p[0], p[2]); return m.p.length / 3 - 1; }, mid = V([c[0], base, c[1]]), id = rings.map(r => r.map(V)), N = Q.length;
    for (let i = 0; i < N; i++) { const j = (i + 1) % N; m.i.push(mid, id[0][i], id[0][j]); for (let r = 1; r < id.length; r++) m.i.push(id[r - 1][i], id[r][i], id[r][j], id[r - 1][i], id[r][j], id[r - 1][j]); }
    if ((Q[0][0] - c[0]) * (Q[1][1] - c[1]) - (Q[0][1] - c[1]) * (Q[1][0] - c[0]) > 0) for (let t = 0; t < m.i.length; t += 3) [m.i[t + 1], m.i[t + 2]] = [m.i[t + 2], m.i[t + 1]];
    const tone = .8 + R() * .45;
    s.add(normals(m, 62), 'hide', { tint: paint('hide', (x, y, z, nx, ny) => { const e = smooth(.4, 1, hypot(x - c[0], z - c[1]) / cell * 1.6), up = .42 + .58 * smooth(-.2, .5, ny); let q = mix(CLOT, CRUST, dry * e * 1.1 + shore * .5 * smooth(low, rim * .7, y) + .5 * fbm(x * 1.6, 1, z * 1.6, seed)); q = mix(q, SERUM, .85 * shore * smooth(rim * .35, rim * .85, y)); return mul(mix(BLOOD, q, up * smooth(-.02, low * .9, y)), tone); }) });
  }
  return s;
}

/* ---------------------------------------------------------------- the walks */
// A long bone along z, knuckled at both ends.
const long = (l, len, r) => { const K = l ? [[0, 1.5], [.14, 1.1], [.86, 1.1], [1, 1.5]] : [[0, .7], [.04, 1.75], [.11, 1.45], [.24, .92], [.78, .96], [.9, 1.5], [.97, 1.8], [1, .6]]; return tube(K.map(([t, k]) => [sin(t * PI) * .03, 0, (t - .5) * len, r * k]), l ? 4 : 6); };
// A rib lying across: from -w to w, bowed up by `bow` and forward by `sweep`.
const cross = (l, w, r, bow, sweep, knob) => { const n = [5, 2, 1][l], P = []; for (let k = 0; k <= n; k++) { const u = k / n * 2 - 1; P.push([u * w, bow * (1 - u * u) / .5, sweep * (1 - u * u), r * (l ? 1.1 : k === 0 ? .5 : k === 1 ? 1.25 * knob : k === n ? .45 : 1 - .16 * u)]); } return put(tube(P, l ? 3 : 4, { cap: false }), { scale: [1, .5, 1] }); };
function walk(l) {
  const s = new Shape(), R = rng(31), n = 15, step = 3.94 / n;
  if (l < 2) for (const x of [-1, 1]) for (const e of [-1, 1]) s.add(long(l, 2.12, .055), 'bone', { at: [x * (.56 + e * .035), .068, e * .98], rot: [0, x * e * .02 + (e > 0 ? PI : 0), 0], tint: bone({ seed: 5 + x + e, foot: .1, old: .75 }) });
  for (let k = 0; k < n; k++) {
    const z = -1.97 + (k + .5) * step + (R() - .5) * .06, gone = k === 4 || k === 11, w = gone ? .34 : .84 - R() * .13, x = gone ? .5 : (R() - .5) * .07, yaw = (R() - .5) * .13, r = .062 + R() * .022, sweep = (k % 2 ? 1 : -1) * (.03 + R() * .05), y = .15 + R() * .012, t = bone({ seed: 40 + k, old: .15 + R() * .75, foot: R() < .3 ? .15 : 0 }), wear = (a, b, c, ...q) => mul(t(a, b, c, ...q), 1 - .22 * smooth(.45, 0, abs(a)) * smooth(0, .5, noise(a * 5, 0, c * 5, 9) + .3));
    if (l === 2) { if (k % 2) continue; s.add(put(box(1.62, .05, step * 1.35), { at: [0, .14, z + step / 2] }), 'bone', { tint: wear }); continue; }
    s.add(cross(l, w, r, .015 + R() * .02, sweep, gone ? .6 : 1), 'bone', { at: [x, y, z], rot: [0, yaw + (k % 2 ? PI : 0), (R() - .5) * .04], tint: wear });
    // sinew over the rib and down on either side of it to the rail, twice wound
    if (l === 0) for (const q of [-1, 1]) if (!(gone && q < 0) && R() < .86) for (const o of [-.03, .028]) s.add(grid((u, v) => { const a = (v - .5) * 2; return [q * .56 + o + (u - .5) * -.03 + a * .02, y + .036 - .085 * a * a, z + sweep * .7 + a * -.105]; }, 1, 2, { width: .03, height: .2 }), 'hide', { tint: sinew() });
  }
  for (const [x, z, a] of [[-1, -1.7, .2], [1, -1.62, -.22], [-1, .15, .14], [1, .02, -.3], [-1, 1.66, .26], [1, 1.74, -.12]]) if (l < 2 || abs(z) > 1) s.add(tube(l ? [[0, -.02, 0, .04], [0, .33, 0, .03]] : [[0, -.02, 0, .036], [.008, .2, 0, .04], [0, .31, 0, .034], [0, .345, 0, .012]], l ? 3 : 5), 'bone', { at: [x * .74, 0, z], rot: [0, 0, a], tint: bone({ seed: 9 + z, foot: .17, old: .9 }) });
  return s;
}

/* ---------------------------------------------------------------- the wrapped dead */
// Along z, head at -z: [z, half width, height of the back above the ground, height of the front], and where it is tied.
const FORM = [[-.93, .05, .06, .11], [-.86, .032, .07, .115], [-.8, .075, .045, .19], [-.7, .098, .035, .25], [-.62, .08, .04, .225], [-.55, .13, .025, .21], [-.44, .222, .01, .262], [-.33, .232, .01, .292], [-.22, .222, .015, .318], [-.1, .2, .02, .3], [.04, .182, .02, .245], [.16, .186, .02, .235], [.3, .168, .02, .222], [.44, .136, .02, .214], [.52, .122, .025, .2], [.64, .112, .025, .184], [.74, .088, .03, .165], [.82, .078, .03, .222], [.87, .04, .06, .16], [.95, .058, .05, .13]], TIED = [-.61, -.27, .08, .48, .74];
const tied = z => { let d = 9; for (const q of TIED) d = min(d, abs(z - q)); return d; };
const linen = (seed, y0 = 0) => paint('cloth', (x, y, z) => { let c = mix(LINEN, LINEN_OLD, .4 + .9 * fbm(x * 4, y * 4, z * 4, seed)); c = mul(c, 1 - .35 * smooth(.05, .01, tied(z + x * .2))); c = mix(c, CRUST, .75 * smooth(.12, .4, fbm(x * 3 + 5, y * 3, z * 3, seed + 3))); return tide(c, x, y - y0, z, .1, seed); });
function wrapped(s, l, seed, { sink = 0 } = {}) {
  const R = rng(seed), F = [FORM, FORM.filter((_, k) => [0, 2, 4, 6, 8, 11, 14, 17, 19].includes(k)), FORM.filter((_, k) => [0, 7, 13, 17, 19].includes(k))][l], seg = [10, 6, 4][l], twist = (R() - .5) * .1, knee = R() * .05, tint = linen(seed, -sink);
  const at = (z, a) => { const k = clamp((z + .93) / 1.88) * (F.length - 1); let i = 0; while (i < F.length - 2 && F[i + 1][0] < z) i++; const A = F[i], B = F[i + 1], t = clamp((z - A[0]) / (B[0] - A[0])), w = lerp(A[1], B[1], t), lo = lerp(A[2], B[2], t), hi = lerp(A[3], B[3], t) + knee * smooth(.4, 0, abs(z - .4)), c = cos(a), n = sin(a), m = lo + (hi - lo) * .42, loose = smooth(0, .09, tied(z)), fold = l ? 0 : .009 * loose * sin(a * 3 + z * 17 + seed); return [n * (w + fold) * (1 - .12 * max(0, c)) + twist * z * z, (c > 0 ? m + (hi - m) * c ** .85 : m + (m - lo) * -((-c) ** .5)) + fold * c - sink, z + n * .03]; };
  s.add(grid((u, v) => { const q = F[floor(v * (F.length - 1) + .5)][0]; return at(q, -u * TAU); }, seg, F.length - 1, { width: 1, height: 1.9 }), 'cloth', { tint });
  if (l === 0) for (const z of TIED) for (const o of [-.014, .016]) s.add(tube(Array.from({ length: 9 }, (_, k) => { const p = at(z + o, k / 8 * TAU), c = at(z + o, 0), b = at(z + o, PI), my = (c[1] + b[1]) / 2; return [p[0] * 1.03, my + (p[1] - my) * 1.05, p[2], .0105]; }), 3, { cap: false }), 'cloth', { tint: paint('cloth', rgb(104, 88, 68)) });
  return s;
}

/* ---------------------------------------------------------------- valves */
// A great vein cut across where its valve sits: a thick ring that swells behind the leaves, and two leaves that meet in it
// like doors. ajar: metres between them at the hip (0: shut).
const CY = .7, LA = 1.22, LB = 2.62;
function valve(l, ajar, seed) {
  const s = new Shape(), nv = [26, 11, 6][l], R = rng(seed), a0 = Math.acos(clamp((CY + .05) / LB));      // the arch runs from the ground on one side over to the other
  const SECT = [[[.0, .34], [.05, .5], [.19, .57], [.34, .46], [.43, .2], [.47, -.08], [.4, -.36], [.24, -.52], [.08, -.46], [.0, -.2]], [[0, .4], [.2, .56], [.45, .05], [.24, -.52], [0, -.3]], [[0, .45], [.42, .1], [.1, -.5]]][l], ns = SECT.length;
  const mid = v => { const a = PI + a0 * .98 + (TAU - a0 * 1.96) * v; return [sin(a), cos(a)]; };
  const ring = (u, v) => { const [sx, cy] = mid(v), [r0, z0] = SECT[floor(u * ns + .5) % ns], foot = smooth(.9, 0, CY + cy * LB), n1 = fbm(sx * 2.2 + 7, cy * 2.2, z0 * 2, seed), fat = (1 + .75 * foot) * (1 + .28 * n1 + (l ? 0 : .07 * sin(v * 61 + z0 * 5))), r = r0 * fat; return [sx * (LA + r) + .05 * n1, max(-.04, CY + cy * (LB + r * .85)), z0 * (1 + .35 * foot + .2 * n1) + .06 * sin(v * 9 + seed)]; };
  const wall = paint('hide', (x, y, z, nx, ny, nz) => { const lip = smooth(.3, .52, abs(z)) * smooth(.62, .2, hypot(x / LA, (y - CY) / LB) - .98); let c = mix(FLESH, VEIN, .5 + .9 * fbm(x * 1.4, y * 1.4, z * 1.4, seed)); c = mix(c, FAT, .95 * lip * smooth(-.5, .1, noise(x * 3, y * 3, z * 3, seed + 2)) + .3 * smooth(.35, .6, fbm(x * 3, y * 3, z * 3, seed + 6))); return tide(c, x, y, z, .5, seed); });
  s.add(grid(ring, ns, nv, { width: 1.6, height: 7 }), 'hide', { tint: wall });
  const leaf = side => (u, v) => {
    const y = lerp(-.04, CY + LB * .985, v), q = clamp((y - CY) / LB, -1, 1), wallX = LA * 1.03 * sqrt(max(0, 1 - q * q)), open = ajar / 2 * cos(PI / 2 * q) ** .7 * (1 + .1 * sin(v * 5 + side)), edge = min(wallX, open - (ajar < .2 ? side * .05 * sin(v * 7) : 0)), belly = sin(u * PI * .85), top = 1 - abs(q) ** 3;
    return [side * (lerp(wallX, edge, u ** .85) - .1 * belly * top * (ajar > .2 ? -1 : 0)), y, -.28 * top * (1 - u) + .3 * top * u + .3 * belly * top + (l ? 0 : .035 * u * sin(v * 23 + u * 4 + side)) + (side > 0 ? .05 : 0) * u];
  };
  for (const side of [-1, 1]) {
    const m = sheet(leaf(side), [7, 3, 2][l], [10, 5, 3][l], { width: 1.4, height: 2.8 }), t = paint('hide', (x, y, z) => { const u = smooth(LA, ajar / 2, abs(x)); let c = mix(mix(HIDE, FAT, .55), FLESH, .5 - .55 * u + .5 * fbm(x * 2, y * 1.1, z * 2, seed + side)); c = mul(mix(c, SINEW, .8 * smooth(.55, 1, u)), 1.45); return tide(c, x, y, z, .55, seed + side); });
    s.add(m, 'hide', { tint: t, sway: (x, y) => .05 * smooth(LA, ajar / 2, abs(x)) * smooth(0, 1, y) });
    if (l) continue;
    s.add(tube(Array.from({ length: 12 }, (_, k) => [...leaf(side)(1, k / 11), .026 + .012 * sin(k * 2.2)]), 4, { cap: false }), 'hide', { tint: paint('hide', (x, y, z) => tide(mix(FAT, SINEW, .4), x, y, z, .55, seed)) });
    // the vessels that feed a leaf, and the cords that hold it back
    for (let k = 0; k < 4; k++) { const v0 = .2 + k * .16, P = []; for (let j = 0; j <= 6; j++) { const u = j / 6 * (.7 + .2 * sin(k * 4)), p = leaf(side)(u, v0 + .13 * u ** 1.6 + .02 * sin(j * 1.1 + k * 2)); P.push([p[0], p[1], p[2] + .008, .024 * (1 - u * .85)]); } s.add(tube(P, 3, { cap: false }), 'hide', { tint: paint('hide', VEIN) }); }
  }
  // sinews from the ring to the ground, like the guys of a tent
  if (l < 2) for (const [side, z, y, r] of [[-1, .9, 1.9, .06], [-1, -1, 1.5, .075], [1, .95, 1.45, .07], [1, -.9, 2.05, .055], [-1, .2, 1, .09], [1, -.15, 1.1, .085]]) { if (l && r < .07) continue; const q = (y - CY) / LB, x = side * (LA * sqrt(1 - q * q) + .3), P = line([[x - side * .12, y + .25, z * .3, r * .5], [x + side * .1, y, z * .46, r * 1.9], [x + side * .17, y * .5, z * .66, r], [x + side * .33, .1, z * .9, r * 1.2], [x + side * .55, -.04, z * 1.05, r * 2]], l ? 1 : 3); s.add(tube(P, l ? 3 : 5, { cap: false }), 'hide', { tint: sinew(.4) }); }
  return s;
}

/* ---------------------------------------------------------------- vessels that grow */
// A vein on stilts: roots arch out of it on all sides, and above it opens into twigs like the cast of a lung.
function mangrove(l) {
  const s = new Shape(), R = rng(12), dark = paint('hide', (x, y, z, nx, ny) => { let c = mix(VEIN, FLESH, .4 + .9 * fbm(x, y, z, 3)); c = mix(c, FAT, .55 * smooth(4.2, 8, y) + .4 * smooth(.25, .55, fbm(x * 2.4, y * .9, z * 2.4, 8))); return tide(mul(c, .9 + .25 * ny), x, y, z, .55, 3); });
  const add = (P, seg) => s.add(tube(P, seg, { cap: false }), 'hide', { tint: dark, sway: (x, y) => .12 * smooth(5, 8.6, y) }), tk = [1, 1.12, 1.5][l];
  const T = line([[.1, 1.7, 0, .36], [-.12, 2.7, .1, .4], [.06, 3.7, -.05, .33], [-.1, 4.6, .12, .3]], l ? 1 : 3); add(T, [8, 6, 4][l]); if (!l) add(line([[-.3, 1.5, .25, .16], [.36, 2.5, .3, .17], [.2, 3.6, -.32, .14], [-.3, 4.5, -.1, .12]], 2), 5);
  for (let k = 0; k < 11; k++) {
    if (l === 2 && k % 2) continue; const a = k * 2.39996, r = 1.15 + (k * .37 % 1) * 1.75, y = 1.55 + (k * .61 % 1) * 1.6, b = a + (R() - .5) * .5, w = (.12 + R() * .09) * tk, hi = y + .1 + R() * .35, P = [[sin(a) * .16, y + .1, cos(a) * .16, w * 1.6], [sin(a) * r * .42, hi, cos(a) * r * .42, w * 1.15], [sin(b) * r * .86, y * .56, cos(b) * r * .86, w], [sin(b) * r, -.05, cos(b) * r, w * 1.35]]; add(line(P, [3, 2, 1][l]), [5, 4, 3][l]);
    if (l === 0 && k % 2 === 0) { const c = b + (R() < .5 ? .5 : -.5); add(line([P[2].map((v, q) => q === 3 ? w * .7 : v), [sin(c) * r * 1.02, y * .34, cos(c) * r * 1.02, w * .6], [sin(c) * r * 1.13, -.05, cos(c) * r * 1.13, w * .8]], 2), 3); }
  }
  const grow = (p, a, up, len, r, depth) => {
    if (l === 2 && depth) len *= 1.6;
    const P = [p.concat(r)]; let q = p, b = a, u = up; for (let j = 0; j < 3; j++) { b += (R() - .5) * .7; u += (R() - .42) * .3; q = [q[0] + sin(b) * cos(u) * len / 3, q[1] + sin(u) * len / 3, q[2] + cos(b) * cos(u) * len / 3]; P.push(q.concat(r * (1 - .13 * (j + 1)))); }
    const more = depth < [3, 2, 1][l]; if (!more) P[3][3] = r * .25; add(l === 2 ? [P[0], P[3]].map((v, k) => [...v.slice(0, 3), v[3] * (k ? 1 : 1.2)]) : l ? [P[0], P[2], P[3]] : depth > 2 ? [P[0], P[2], P[3]] : depth ? P : line(P, 2), [[6, 4, 3, 3][depth], depth ? 3 : 4, 3][l]);
    if (more) { const kids = depth === 0 ? 3 : 2 + (R() < .45); for (let k = 0; k < kids; k++) grow(k === 0 ? P[3].slice(0, 3) : P[2].slice(0, 3), b + (k - (kids - 1) / 2) * (1.25 + R() * .4) + (R() - .5) * .3, u * .72 + .16 + (R() - .5) * .5 - depth * .1, len * (.66 + R() * .16), r * (k ? .6 : .72), depth + 1); }
  };
  for (let k = 0; k < 6; k++) { if (l === 2 && k === 5) continue; const a = k * 1.047 + .3, t = k % 3; grow([[-.1, 4.5, .1], [0, 4.1, 0], [0, 3.6, 0]][t], a + (R() - .5) * .4, [1.05, .62, .3][t] + R() * .15, 2.1 + R() * .5 - t * .15, (.17 - t * .02) * tk, 0); }
  return s;
}
// Rings of gristle with dark skin between them, along a line [x, y, z, r]: how a windpipe is made. Its end is cut and open.
function gristle(s, l, P, { seg, seed, step = .3, foot = 0 }) {
  const L = line(P, 6), at = [0]; for (let k = 1; k < L.length; k++) at.push(at[k - 1] + hypot(L[k][0] - L[k - 1][0], L[k][1] - L[k - 1][1], L[k][2] - L[k - 1][2]));
  const total = at[at.length - 1], on = d => { let k = 0; while (k < at.length - 2 && at[k + 1] < d) k++; const t = clamp((d - at[k]) / (at[k + 1] - at[k])); return L[k].map((v, q) => lerp(v, L[k + 1][q], t)); };
  const Q = [], C = [], put1 = (d, k, c) => { const p = on(min(d, total)); p[3] *= k; Q.push(p); C.push(c); };
  if (l === 2) for (let k = 0, n = max(1, Math.round(total / 1.9)); k <= n; k++) put1(k / n * total, 1.04, .74);
  else for (let d = 0, k = 0; d < total - .05; k++) { const h = step * (1 + .28 * sin(k * 2.3 + seed) + .2 * sin(k * 5.1)); if (l) { put1(d, .92, .4); put1(d + h, 1.1, 1); d += h * 2.1; } else { put1(d, .87, .16); put1(d + h * .26, 1.06, 1); put1(d + h * .8, 1.07, .95); d += h; } }
  put1(total, 1, .9); if (l === 0) { put1(total + .001, .74, .6); Q[Q.length - 1] = [...on(total - .02).slice(0, 3), on(total)[3] * .74]; Q.push([...on(total - .3).slice(0, 3), on(total)[3] * .6]); C.push(.05); }
  const m = tube(Q, seg, { tile: TILE.bone }); m.c = []; for (let v = 0; v < m.p.length / 3; v++) { const c = v < C.length * (seg + 1) ? C[floor(v / (seg + 1))] : l ? .3 : .05; m.c.push(lerp(.62, 1, c) * c, lerp(.45, 1, c) * c, lerp(.45, 1, c) * c, 0); }
  // (a little out of the round, no ring quite level)
  const w = warp(m, (x, y, z) => [x + .05 * noise(x * 1.5, y * 1.9, z * 1.5, seed), y + (l === 2 ? 0 : .07 * noise(x * 1.3, y * 1.9, z * 1.3, seed + 1)), z + .05 * noise(x * 1.5, y * 1.9, z * 1.5, seed + 2)], 62), old = bone({ seed, foot, old: .55 });
  s.add(w, 'bone', { tint: (x, y, z, ...n) => mul(old(x, y, z, ...n), 1 - .45 * smooth(-.05, .4, noise(x * 5, y * .45, z * 5, seed + 9))) });
}
// A windpipe for a column. It forks at its head: one arm leans out over the way (+x) as half an arch, the other is cut short.
function column(l) {
  const s = new Shape(), seg = [11, 7, 5][l];
  gristle(s, l, [[0, -.05, 0, .98], [.02, .5, 0, .72], [-.1, 1.7, .05, .55], [.05, 3.3, -.05, .5], [-.03, 4.9, .04, .62], [.05, 5.5, .04, .7]], { seg, seed: 5, foot: .8 });
  gristle(s, l, [[.05, 5.1, .03, .5], [.42, 6.2, 0, .46], [1.15, 7.3, -.05, .41], [2.3, 8.1, .02, .36], [3.6, 8.45, .1, .31], [4.5, 8.4, .12, .28]], { seg: max(4, seg - 3), seed: 8, step: .25 });
  gristle(s, l, [[-.05, 5.2, .05, .48], [-.55, 6.1, .18, .42], [-1.1, 6.9, .42, .39]], { seg: max(4, seg - 3), seed: 11, step: .25 });
  if (l < 2) for (let k = 0; k < 7; k++) { if (l && k % 2) continue; const a = k * .9 + .2, w = .1 + (k * .37 % 1) * .07, r = 1.02 + (k * .61 % 1) * .3; s.add(tube(line([[sin(a) * .42, 1.2 + (k * .47 % 1) * .8, cos(a) * .42, w * .5], [sin(a) * .7, .5, cos(a) * .7, w], [sin(a + .15) * r, -.04, cos(a + .15) * r, w * .9]], l ? 1 : 3), l ? 3 : 5, { cap: false }), 'hide', { tint: sinew(.6) }); }
  // what it held still hangs from the arm
  if (l < 2) for (const [x, y, len] of [[1.7, 7.45, 1.5], [2.6, 7.95, 2.6], [3.3, 8.15, 1.1], [4.1, 8.2, 1.9]]) s.add(tube(line([[x, y, .05, .045], [x + .06, y - len * .5, .1, .022], [x - .04, y - len, .06, .012]], l ? 1 : 2), 3, { cap: false }), 'hide', { tint: sinew(), sway: (a, b) => .3 * clamp((y - b) / len) });
  return s;
}

/* ---------------------------------------------------------------- what people made of it */
const timber = (seed, foot = .5) => paint('planks', (x, y, z, nx, ny) => tide(mix(WOOD, mul(WOOD, .5), .4 + .8 * noise(x * 8, y * 1.2, z * 8, seed)), x, y, z, foot, seed));
const metal = c => paint('iron', (x, y, z) => mix(c, rgb(84, 58, 42), .35 + .8 * fbm(x * 4, y * 4, z * 4, 5)));
// The ferryman's post: it leans, a bell hangs from its one arm, and whoever wants to cross pulls the cord with the knuckle on it.
function post(l) {
  const s = new Shape(), L = .13, at = y => [-.45 + y * L + .05 * sin(y * 1.3), y, .04 * sin(y * 1.7)], seg = [8, 5, 4][l], wood = timber(3, .7);
  s.add(tube((l === 2 ? [0, 3.9] : l ? [0, 1.5, 3, 3.9] : [-.03, .4, 1.1, 1.9, 2.8, 3.5, 3.9]).map((y, k) => [...at(y), (.155 - y * .014) * (1 + (l ? 0 : .08 * sin(k * 2.4)))]), seg), 'planks', { tint: wood });
  const [tx, , tz] = at(3.9), arm = line([[tx - .05, 3.42, tz, .055], [tx + .32, 3.86, tz + .02, .06], [tx + .78, 3.95, tz, .048], [tx + 1.02, 3.76, tz - .02, .028]], [3, 2, 1][l]); s.add(tube(arm, l ? 3 : 5), 'bone', { tint: bone({ seed: 3, old: .3 }) });
  if (l < 2) s.add(tube(Array.from({ length: l ? 7 : 11 }, (_, k) => { const a = k / (l ? 6 : 10) * TAU; return [tx + sin(a) * .19, 4.1 + cos(a) * .19, tz, .032]; }), l ? 3 : 4, { cap: false }), 'iron', { tint: metal(IRON) });
  const bx = tx + .88, by = 3.1, bell = l ? [[.04, .5], [.15, .42], [.19, .14], [.27, 0]] : [[0, .54], [.05, .52], [.13, .47], [.165, .36], [.18, .16], [.225, .05], [.265, 0], [.235, -.005], [.16, .14], [.13, .34], [0, .4]];
  s.add(lathe(bell.slice().reverse(), [10, 6, 4][l], { hard: 40 }), 'iron', { at: [bx, by, tz], rot: [.08, 0, .1], tint: metal(BRONZE) });
  if (l < 2) { s.add(tube([[bx, by + .5, tz, .014], [bx + .02, 3.8, tz, .014]], 3), 'hide', { tint: sinew() }); s.add(tube(line([[bx, by + .32, tz, .012], [bx + .02, by - .1, tz + .02, .016], [bx - .03, 2.3, tz + .03, .011], [bx, 1.72, tz, .011]], l ? 1 : 2), 3), 'hide', { tint: sinew() }); s.add(put(long(l, .2, .02), { rot: [PI / 2, 0, 0], at: [bx, 1.64, tz] }), 'bone', { tint: bone({ old: .2 }) }); }
  if (l === 0) {
    // rope wound where the boats were tied, and the notches somebody cut, one for each he took over
    s.add(tube(Array.from({ length: 31 }, (_, k) => { const a = k / 30 * TAU * 3, y = .98 + k * .006, p = at(y); return [p[0] + sin(a) * .185, y, p[2] + cos(a) * .185, .025]; }), 4), 'cloth', { tint: paint('cloth', rgb(112, 98, 76)) });
    s.add(tube(line([[at(1)[0] + .1, 1, .2, .024], [.05, .55, .42, .022], [.32, .06, .5, .022], [.62, .025, .38, .024]], 3), 4), 'cloth', { tint: paint('cloth', rgb(84, 68, 54)) });
    for (let k = 0; k < 9; k++) { const y = 1.5 + k * .075, p = at(y); s.add(box(.12, .016, .02), 'planks', { at: [p[0], y, p[2] + .125 - y * .006], rot: [0, 0, .1 * sin(k * 5)], tint: paint('planks', mul(WOOD, .12)) }); }
  }
  // clot has gathered round its foot
  s.add(warp(lathe([[.42, -.02], [.33, .1], [.2, .2], [.1, .24]], l ? 5 : 8, { hard: 80 }), (x, y, z) => [x * (1 + .3 * noise(x * 4, 1, z * 4, 2)) - .43, y, z * (1.1 + .3 * noise(x * 5, 4, z * 5, 3))], 70), 'hide', { tint: paint('hide', (x, y, z) => mix(CLOT, CRUST, .4 + noise(x * 6, y * 6, z * 6, 1))) });
  return s;
}
// Hide sewn over ribs, a spine for a keel, long bones along its edge; a shoulder blade on a shaft is its oar.
function boat(l) {
  const s = new Shape(), Lh = 2.3, wide = t => .72 * (1 - abs(t) ** 2.7) ** .75 + .012, keel = t => .02 + .5 * abs(t) ** 3.6 + (t > 0 ? .1 * t ** 6 : 0), edge = t => .56 + .34 * abs(t) ** 2.6 + (t > 0 ? .12 * t ** 4 : 0), nz = [16, 9, 5][l], nu = [10, 6, 4][l], RIBS = 9;
  const hull = off => (u, v) => { const t = v * 2 - 1, a = (u * 2 - 1) * PI / 2, w = wide(t) - off, k = keel(t) + off * .8, g = edge(t) - .02 * sin(t * 5) ** 2, sag = l || off ? 0 : .022 * (1 - cos(t * RIBS / 2 * TAU)) * sqrt(max(0, cos(a))); return [sin(a) * max(.008, w) * (1 - .06 * cos(a)), k + (g - k) * (1 - max(0, cos(a)) ** 1.25) + sag, t * Lh]; };
  const hide = inside => paint('hide', (x, y, z, nx, ny) => { let c = mix(HIDE, FLESH, .35 + .9 * fbm(x * 1.7, y * 1.7, z * 1.1, 6)); c = mul(c, inside ? .62 : .95); c = mix(c, mul(HIDE, .3), .8 * smooth(.03, .008, abs(((z / Lh * RIBS / 2 + 40) % 1) - .5) / 4) * (inside ? 0 : 1)); return inside ? mix(c, BLOOD, .85 * smooth(.2, .08, y)) : tide(c, x, y, z, .3, 2); });
  const flip = m => { for (let t = 0; t < m.i.length; t += 3) [m.i[t + 1], m.i[t + 2]] = [m.i[t + 2], m.i[t + 1]]; for (let k = 0; k < m.n.length; k++) m.n[k] = -m.n[k]; return m; };
  s.add(flip(grid(hull(0), nu, nz, { width: 2, height: 4.6 })), 'hide', { tint: hide(false) }); s.add(grid(hull(.035), nu, nz, { width: 2, height: 4.6 }), 'hide', { tint: hide(true) });
  for (const q of [0, 1]) s.add(tube(Array.from({ length: [15, 6, 4][l] }, (_, k, n = [14, 5, 3][l]) => { const p = hull(.01)(q, k / n); return [p[0], p[1] + .012, p[2], .036 * (1 + (l ? .1 : .3 * abs(sin(k * PI / 3.5)) ** 8))]; }), l ? 3 : 5), 'bone', { tint: bone({ seed: q + 2, old: .55 }) });
  if (l < 2) for (let k = 0; k < RIBS; k++) { if (l && k % 2) continue; const v = (k + .5) / RIBS, P = []; for (let j = 0; j <= (l ? 4 : 8); j++) { const p = hull(.06)(j / (l ? 4 : 8), v); P.push([p[0], p[1], p[2], .026]); } for (const e of [0, P.length - 1]) P[e] = [P[e][0] * 1.02, P[e][1] + .07 + .03 * sin(k * 3 + e), P[e][2], .034]; s.add(tube(P, l ? 3 : 4), 'bone', { tint: bone({ seed: k, old: .35 }) }); }
  if (l === 0) for (let k = 0; k < 15; k++) { const t = -.8 + k * .114, y = keel(t) + .075; s.add(lathe([[.045, 0], [.058, .03], [.03, .07], [.05, .11], [0, .13]], 5, { hard: 60 }), 'bone', { at: [0, y - .02, t * Lh], rot: [0, k * 1.1, 0], tint: bone({ seed: k + 20, old: .6 }) }); }
  // stem and stern: two great ribs that come up out of the keel and turn over
  for (const [t, up, back] of [[1, 1.08, .24], [-1, .96, .12]]) s.add(tube(line([[0, keel(t * .8), t * Lh * .84, .05], [0, keel(t) + .1, t * Lh * .99, .055], [0, up - .16, t * (Lh + .05), .05], [0, up, t * (Lh - back), .026]], l ? 1 : 3), l ? 3 : 5), 'bone', { tint: bone({ seed: 7, old: .3, foot: .25 }) });
  if (l < 2) { for (const [t, w] of [[-.38, .26], [.42, .22]]) s.add(box(wide(t) * 1.9, .035, w, .008), 'planks', { at: [0, .4, t * Lh], rot: [0, .03, .02], tint: timber(6, 0) });
    s.add(tube([[-.34, .52, -1.5, .024], [.1, .56, .2, .026], [.36, .62, 1.3, .022]], l ? 3 : 5), 'planks', { tint: timber(4, 0) }); s.add(put(extrude([[-.05, 0], [.05, 0], [.17, .42], [.11, .56], [-.02, .5], [-.15, .58], [-.19, .44]], .022, { bevel: l ? 0 : .006 }), { rot: [PI / 2 + .04, .22, 0], at: [-.34, .52, -1.5], scale: [1, 1, 1] }), 'bone', { tint: bone({ seed: 2, old: .2 }) }); }
  return s;
}
// A rib set in the ground and bent over, a cord at its tip: here hangs a lantern, at (.42, 1.52, 0). Without one it marks the ford.
function crook(l) {
  const s = new Shape(), P = line([[-.36, -.03, 0, .085], [-.44, .8, .03, .078], [-.36, 1.7, .02, .068], [-.02, 2.45, 0, .058], [.3, 2.62, 0, .04], [.46, 2.46, 0, .02]], [3, 2, 1][l]);
  s.add(put(tube(l === 2 ? P.filter((_, k) => k !== 1) : P, [6, 4, 3][l]), { scale: [1, 1, 1.35] }), 'bone', { tint: bone({ seed: 14, foot: .5, old: .35 }) });
  if (l < 2) s.add(tube([[.44, 2.48, 0, .011], [.42, 2.03, 0, .011]], 3), 'hide', { tint: sinew() });
  if (l === 0) { for (const [y, n] of [[1.06, 4], [2.2, 3]]) for (let k = 0; k < n; k++) { const q = P.reduce((a, p) => abs(p[1] - y - k * .035) < abs(a[1] - y - k * .035) ? p : a), yy = y + k * .035, x = y < 2 ? -.43 : lerp(-.16, -.08, k / 3); s.add(put(lathe([[q[3] + .004, -.016], [q[3] + .016, 0], [q[3] + .004, .016]], 6, { hard: 180 }), { at: [x, yy, .02], rot: [0, 0, y < 2 ? 0 : -.42 * 1.6], scale: [1, 1, 1.35] }), 'hide', { tint: sinew() }); } for (let k = 0; k < 7; k++) { const a = k * .9; s.add(lathe([[0, -.02], [.1, .02], [.07, .1], [0, .13]], 5, { hard: 30 }), 'stone', { at: [-.36 + sin(a) * .17, 0, cos(a) * .17], rot: [0, k, .2 * sin(k * 3)], scale: .8 + .5 * abs(sin(k * 7)), tint: paint('stone', (x, y, z) => tide(STONE_OLD, x, y, z, .08, k)) }); } }
  return s;
}

/* ---------------------------------------------------------------- the drowned chapel */
// One bay of its wall, laid stone by stone round a tall window; the top went first, then the glass, then the ground.
function chapel(l) {
  const s = new Shape(), R = rng(77), W = 9, H = 7.5, rows = [18, 9, 5][l], ch = H / rows, WX = -.55, hw = 1.35, sill = 1.35, spring = 3.7, apex = 5.9;
  const inWindow = (x, y) => { if (y < sill) return false; if (y < spring) return abs(x - WX) < hw; const r = ((apex - spring) ** 2 + hw * hw) / (2 * hw); return y < apex && hypot(abs(x - WX) + r - hw, y - spring) < r; };
  const brow = x => { const t = (x + W / 2) / W; return 7.6 - 4.2 * smooth(.6, .93, t) + .7 * noise(x * 1.1, 2, 0, 5) + .35 * noise(x * 3.1, 5, 0, 7); };
  const tint = paint('stone', (x, y, z, nx, ny, nz) => { let c = mix(STONE, STONE_OLD, .45 + .9 * fbm(x * .7, y * .7, z * .7, 4)); c = mix(c, mul(STONE_OLD, .45), .7 * smooth(0, .5, noise(x * 3.3, y * .35, z * 3, 8)) * (1 - abs(ny))); c = mix(c, mul(CRUST, .8), .5 * smooth(1.5, .6, y + .4 * noise(x, 0, z, 3))); return tide(c, x, y, z, .95, 2); });
  for (let j = 0; j < rows; j++) {
    const y = j * ch; let x = -W / 2 + (l ? 0 : (j % 2) * -.35); const runs = [];
    while (x < W / 2 - .05) { const w = l ? W / [0, 14, 9][l] : .62 + R() * .5, a = max(-W / 2, x), b = min(W / 2, x + w), m = (a + b) / 2; x += w; if (b - a < .12) continue; if (y + ch * .5 > brow(m) || [a + .05, m, b - .05].some(q => inWindow(q, y + ch * .5)) && inWindow(m, y + ch * .5)) continue; let A = a, B = b; if (inWindow(a + .02, y + ch * .5)) A = WX + hw * .98; if (inWindow(b - .02, y + ch * .5)) B = WX - hw * .98; if (l && runs.length && abs(runs[runs.length - 1][1] - A) < .01) runs[runs.length - 1][1] = B; else runs.push([A, B]); }
    for (const [a, b] of runs) { const out = l ? 0 : (R() - .5) * .07, loose = l ? 0 : smooth(1, 0, brow((a + b) / 2) - y - ch) * .1 * (R() - .5), v = .86 + R() * .26, m = box(b - a - (l ? 0 : .022), ch - (l ? 0 : .02), .86 + out - y * .012); s.add(m, 'stone', { at: [(a + b) / 2 + loose, y, 0], rot: [0, loose, loose * .5], tint: (...q) => mul(tint(...q), v) }); }
  }
  // the window's frame, both sides of the wall, and what is left of its tracery
  const r = ((apex - spring) ** 2 + hw * hw) / (2 * hw), arc = (side, t) => { const y = lerp(sill, apex, t); return [WX + side * (y < spring ? hw : sqrt(max(0, r * r - (y - spring) ** 2)) - r + hw), y]; }, n = [12, 6, 3][l];
  for (const side of [-1, 1]) s.add(tube(Array.from({ length: n + 1 }, (_, k) => [...arc(side, k / n), 0, .17]), 4, { cap: false, twist: 0 }), 'stone', { scale: [1, 1, 2.9], tint });
  const bar = (P, r) => s.add(tube(P, l ? 3 : 4), 'stone', { scale: [1, 1, 1.7], tint }); if (l < 2) { bar([[WX - .45, sill, 0, .075], [WX - .45, 3.35, 0, .07], [WX - .2, 4.05, 0, .06], [WX + .1, 4.4, 0, .05]]); bar([[WX - .45, 3.3, 0, .06], [WX - .75, 4.0, 0, .06], [WX - 1.1, 4.35, 0, .06]]); bar([[WX + .45, sill, 0, .075], [WX + .44, 2.3, 0, .06]]); bar([[WX + .1, 5.72, 0, .06], [WX + .32, 5.1, 0, .05], [WX + .2, 4.72, 0, .035]]); }
  s.add(box(hw * 2 + .5, .22, 1.24, l ? 0 : .04), 'stone', { at: [WX, sill - .2, 0], tint });
  for (const [y, h, d] of [[0, 2.3, .95], [2.3, 2, .7], [4.3, 1.5, .42]].slice(0, l === 2 ? 2 : 3)) s.add(warp(box(1, h, d, l ? 0 : .04), (x, q, z) => [x, q - (q > h * .5 && z > 0 ? .34 : 0), z], 30), 'stone', { at: [-3.95, y, .4 + d / 2], tint });
  // veins have found the stone and gone up it
  if (l < 2) for (const V of [[[3.7, 0, .52, .1], [3.2, 1.1, .5, .085], [2.4, 1.9, .49, .07], [2.1, 3, .48, .05], [1.35, 3.9, .47, .035], [1.2, 4.9, .47, .015]], [[2.75, 1.5, .5, .06], [3.4, 2.5, .48, .045], [3.2, 3.4, .46, .02]], [[2.2, 2.5, .49, .05], [1.2, 2.7, .48, .035], [.95, 2.1, .5, .015]], [[-2.4, 0, .5, .08], [-2.7, 1.2, .5, .06], [-2.3, 2.4, .48, .045], [-2.7, 3.8, .47, .03], [-2.5, 4.8, .46, .012]]]) s.add(tube(line(V, l ? 1 : 3), l ? 3 : 5, { cap: false }), 'hide', { tint: paint('hide', (x, y, z) => tide(mix(VEIN, FLESH, .5 + noise(x * 3, y * 3, 0, 2)), x, y, z, .8, 4)) });
  if (l < 2) for (const [x, z, y, a, w] of [[3.1, .85, .0, .5, .8], [1.9, .95, -.08, 1.2, .62], [3.9, -.8, 0, 2, .7]]) s.add(box(w, .4, .5, l ? 0 : .03), 'stone', { at: [x, y, z * .7], rot: [.12, a, .1], tint });
  return s;
}

/* ---------------------------------------------------------------- the parts */
const parts = {
  cilia() { return levels([1.2, 1.6, 1.2], l => { const s = new Shape(), R = rng(3), n = [17, 11, 6][l]; for (let k = 0; k < n; k++) { const a = k * 2.39996, r = .3 * sqrt((k + .3) / n); stem(s, l, sin(a) * r, cos(a) * r - .2, (1.62 - r * 1.5) * (.72 + R() * .34), { r: .02 + R() * .012, yaw: (R() - .5) * 1.1 + a * .12, lean: .1 + r * .7 + R() * .15, curl: .15 + R() * .5, flat: 1 + R() * .3, seed: 5 }); } return s; }, { reach: .8 }); },
  // (a bed bends in waves, as cilia beat: a row a little later than the row before it)
  cilia_bed() { return levels([4, 1.7, 3.4], l => { const s = new Shape(), R = rng(9), n = [50, 30, 15][l]; for (let k = 0; k < n; k++) { const a = k * 2.39996, r = sqrt((k + .5) / n), x = sin(a) * r * 1.8, z = cos(a) * r * 1.45, w = .5 + .5 * sin(z * 2.6 + x * .7); stem(s, l, x + (R() - .5) * .2, z + (R() - .5) * .2, (1.75 - .75 * r ** 3) * (.66 + R() * .42), { r: .017 + R() * .012, yaw: (R() - .5) * .8 + .25, lean: .08 + w * .42, curl: .1 + w * .6, flat: 1 + R() ** 3, seed: 7 }); } return s; }, { reach: .9, rays: 28 }); },
  clot() { return levels([2, .5, 1.8], l => crust(l, { w: 2, d: 1.8, n: [12, 12, 6][l], seed: 4, rim: .46, low: .07 })); },
  clot_isle() { return levels([9, .75, 7.5], l => crust(l, { w: 9, d: 7.5, n: [44, 44, 18][l], seed: 11, rim: .68, low: .09, dry: .6 })); },
  // A tussock: a hard black hump, and the villi that made it hanging over its brow all round.
  hummock() { return levels([2.6, 1, 2.4], l => { const s = new Shape(), R = rng(21), n = [54, 28, 12][l], top = (a, r) => .62 * (1 - r ** 2.6) * (1 + .16 * sin(a * 2 + 1)); s.add(warp(lathe(l === 2 ? [[1, -.03], [.72, .4], [0, .6]] : l ? [[1, -.03], [.86, .3], [.45, .56], [0, .62]] : [[.9, -.03], [.92, .16], [.82, .36], [.62, .5], [.3, .59], [0, .62]], [14, 8, 5][l], { hard: 80 }), (x, y, z) => { const a = atan2(x, z), k = 1 + .14 * sin(a * 2 + 1) + .09 * sin(a * 5) + .1 * noise(x * 4, y * 4, z * 4, 6); return [x * k, y * (1 + .16 * sin(a * 2 + 1)) + (y > 0 ? .05 * noise(x * 5, 1, z * 5, 3) : 0), z * k * .94]; }, 70), 'hide', { tint: paint('hide', (x, y, z, nx, ny) => tide(mix(CLOT, CRUST, .35 + .9 * fbm(x * 2.4, y * 2.4, z * 2.4, 2)), x, y, z, .12, 1)) }); for (let k = 0; k < n; k++) { const a = k * 2.39996, r = .82 * sqrt((k + .4) / n); stem(s, l, sin(a) * r, cos(a) * r * .94, (.42 + r * .22 + R() * .14) * (l === 2 ? 1.15 : 1), { r: .02 + R() * .01, y: top(a, r) - .03, yaw: a + (R() - .5) * .7, lean: .2 + r * .35, curl: .25, droop: .25 + r * .95, flat: 1.9 + R() * 1.5, seed: 3 }); } return s; }, { reach: .7 }); },
  bone_walk() { return levels([1.8, .35, 4], walk, { reach: .5 }); },
  body_wrapped() { return levels([.5, .35, 1.9], l => wrapped(new Shape(), l, 6), { reach: .6 }); },
  // Afloat: half of it under, the cloth come loose and lying on the blood round it.
  body_float() { return levels([1.7, .26, 2.4], l => { const s = new Shape(), R = rng(5); wrapped(s, l, 9, { sink: .09 }); for (const g of s.groups.values()) for (let v = 1; v < g.p.length; v += 3) g.p[v] = max(-.02, g.p[v]); const edge = a => 1 + .22 * sin(a * 2 + .6) + .12 * sin(a * 5 + 1) + .08 * sin(a * 11); s.add(grid((u, v) => { const a = u * TAU, r = lerp(.33, edge(a), v), w = v * (1 - v) * 4; return [-sin(a) * r * .74, .012 + .035 * w * (1 + sin(a * 9 + v * 4)) * .5 + .06 * (1 - v) + (v > .95 ? -.02 : 0), cos(a) * r * 1.04]; }, [30, 14, 8][l], [4, 2, 1][l], { width: 4, height: .7 }), 'cloth', { tint: paint('cloth', (x, y, z) => { const r = hypot(x / .74, z / 1.04), c = mix(LINEN, LINEN_OLD, .5 + fbm(x * 3, 0, z * 3, 2)); return mix(mix(c, CRUST, .4), BLOOD, .35 * smooth(.75, 1.15, r) + .55 * smooth(-.1, .5, fbm(x * 2.2, 3, z * 2.2, 8))); }) }); if (!l) for (let k = 0; k < 3; k++) { const a = [1.1, 3.9, 5.4][k], P = []; for (let j = 0; j < 6; j++) P.push([sin(a + j * .13 * (k % 2 ? 1 : -1)) * (.6 + j * .075), .016, cos(a + j * .13) * (.85 + j * .06), .02]); s.add(tube(P, 3), 'cloth', { scale: [1, .5, 1], tint: paint('cloth', LINEN_OLD) }); } return s; }, { reach: .4 }); },
  valve_ajar() { return levels([4, 3.95, 2.1], l => valve(l, 1.42, 4)); },
  valve_shut() { return levels([4, 3.95, 2.1], l => valve(l, .06, 13)); },
  vein_mangrove() { return levels([7, 8.6, 6.6], mangrove, { reach: 1.4, rays: 28 }); },
  vessel_column() { return [0, 1, 2].map(l => column(l).shade({ rays: 36, reach: 1.2 })); },
  ferry_post() { return levels([1.9, 4.35, 1], post); },
  bone_boat() { return levels([1.55, 1.15, 4.75], boat, { reach: .8 }); },
  // A line of froth where the blood laps: bubbles of every size, a few burst, on a thin dry skin.
  foam_rim() { return levels([3.2, .08, 1.2], l => { const s = new Shape(), R = rng(17), n = [40, 18, 0][l], mid = x => .3 * cos(x * 1.1) - .2, pale = paint('bone', (x, y, z) => mix(mix(rgb(74, 56, 52), rgb(140, 122, 112), .5 + noise(x * 7, 0, z * 7, 3)), rgb(196, 184, 172), smooth(0, .035, y))); for (let k = 0; k < [22, 9, 5][l]; k++) { const x = (k / ([21, 8, 4][l]) - .5) * 2.8 + (R() - .5) * .2, w = (.05 + R() * .09) * [1, 1.8, 2.8][l], m = [6, 5, 4][l], P = Array.from({ length: m }, (_, i) => { const a = i / m * TAU + k; return [sin(a) * w * (1.2 + .4 * sin(k + i * 2)), 0, cos(a) * w * .62 * (1 + .3 * sin(k * 3 + i))]; }); s.add(face({ p: [], n: [], uv: [], i: [] }, P), 'bone', { at: [x, .008 + (k % 3) * .003, mid(x) + (R() - .5) * .3 * sqrt(1 - (x / 1.6) ** 2)], tint: pale }); } for (let k = 0; k < n; k++) { const x = (R() - .5) * 2.9, r = (.016 + R() ** 4 * .062) * (l ? 1.7 : 1), z = mid(x) + (R() - .5) * .62 * sqrt(1 - (x / 1.6) ** 2), seg = l ? 4 : r > .045 ? 6 : 5; s.add(lathe(l ? [[r, 0], [0, r]] : k % 9 === 4 ? [[r, 0], [r * .93, r * .45], [r * .78, r * .5], [r * .5, .01]] : r > .045 ? [[r, 0], [r * .86, r * .55], [r * .45, r * .9], [0, r]] : [[r, 0], [r * .72, r * .7], [0, r]], seg, { hard: 180 }), 'bone', { at: [x, 0, z], tint: pale }); } return s; }, { reach: .2 }); },
  drowned_wall() { return levels([9, 7.5, 2.2], chapel, { reach: 1.6 }); },
  lantern_rib() { return levels([1.1, 2.65, .5], crook); }
};
await build(parts);
