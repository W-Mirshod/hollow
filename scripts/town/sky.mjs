// The pictures of the Folded Town's sky: the far side of the town as it hangs over one's head, painted from nothing (its
// streets, houses, sheds, gasholders, trees and lamps are laid out here, and every lamp's light is really cast among them),
// and the cloud that slides below it. sky.js puts them together.
//
//   node scripts/town/sky.mjs [town|cloud|outlines]        (OUT=<dir>: another place for the results; LOOK=<dir>: pictures to judge by)
//
//   textures/sky/town-roofs-<size>.webp   what the night itself shows of it: roofs, yards, roads, trees. Square root of light.
//   textures/sky/town-glow-<size>.webp    what its street lamps light, the houses standing in the way. Square root of light.
//       both 2,048 m square and endless either way, north up, the world's (0, 0) in the corner: a street line every 128 m,
//       as below, and the main roads (x = 0, z = 0, every 1,024 m) and the railway (z = -256) come over from the town below.
//   textures/sky/town-lamps.webp          128 x 128, one texel each 16 m: the one light in that square, if any. R: where in it (x in
//       the high four bits, z in the low), G: how bright, B: bit 7 a window, not a street lamp; bit 6 it is in the next
//       picture too; the rest its own number. Below it the same for squares of 32, 64 and 128 m.
//   textures/sky/town-cloud-<size>.webp   torn low cloud, endless either way.
// No street crosses another up there: side streets meet the long ones one at a time, as Ts, and corners are dark. Nothing
// overhead may read as a glowing cross.
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { sharp, REPO } from '../plain/tools.mjs';
const OUT = path.resolve(process.env.OUT || path.join(REPO, 'public/textures/sky')), LOOK = process.env.LOOK, what = process.argv[2] || 'all'; fs.mkdirSync(OUT, { recursive: true });
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v, ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); }, lerp = (a, b, k) => a + (b - a) * k, TAU = Math.PI * 2;
const hash = (a, b = 0, c = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b | 0, 668265263) ^ Math.imul(c | 0, 2147483629); h = Math.imul(h ^ (h >>> 15), 2246822519); h = Math.imul(h ^ (h >>> 13), 3266489917); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
let seed = 20; const rnd = () => hash(seed++, 77, 5), rand = (a, b) => a + (b - a) * rnd(), pick = l => l[Math.floor(rnd() * l.length)], chance = p => rnd() < p;
const mod = (v, n) => ((v % n) + n) % n;
// Smooth noise that repeats after `per` cells either way, -1..1.
function noise(x, y, per, salt) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * f * (f * (f * 6 - 15) + 10), v = g * g * g * (g * (g * 6 - 15) + 10);
  const at = (a, b) => { const t = hash(mod(a, per), mod(b, per), salt) * TAU; return Math.cos(t) * (x - a) + Math.sin(t) * (y - b); };
  return ((at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v) * 1.5;
}
const fbm = (x, y, per, oct, salt, gain = .5) => { let s = 0, a = 1, n = 0; for (let o = 0; o < oct; o++) { s += a * noise(x, y, per, salt + o * 13); n += a; a *= gain; x *= 2; y *= 2; per *= 2; } return s / n; };
const say = f => console.log(path.relative(REPO, f), (fs.statSync(f).size / 1024 | 0) + ' KB');

/* ================================================================ the town */
const T = 2048, S = 2, N = T * S, B = 128, GRID = 16;           // metres round, texels a metre while painting
async function town() {
  const H = new Float32Array(N * N), A = new Float32Array(N * N).fill(.09), G = new Float32Array(N * N), lights = [];
  // one letter a block, west to east, north to south; the last rows and columns hang north and west of the market
  const MAP = [
    'HTTTCCCCTTOOTTHH',
    'TTTTCCCCTTOOTTTT',
    'TTSTCCATTTTOTWWT',
    'EETTTAATTPPTTWWT',
    'EETTTAAWWPPTCCTT',
    'TTTOOTTWWPCTCCTT',
    'TCCOOTTTWTTTTTSE',
    'TCCTTTCCTTEETTEE',
    'HTTTTTCCTTEETOOH',
    'TTPPTTCATTTTTOOT',
    'TTPPCCAATWWTTTTT',
    'STPPCCTTTWWTECCT',
    'TTTCCTTOOTTTECCT',
    'WWTTTSTOOTTWWTTT',
    'HOTTEETTTCCWWTTO',
    'HHTTEETTTCCTTTOH'];
  const land = (bx, bz) => MAP[mod(bz, GRID)][mod(bx, GRID)], isMain = k => mod(k, 8) === 0, RAIL = 14;

  /* ---------- streets ---------- */
  // Long streets run north and south, a slow wave in each; side streets hang between two of them, each at its own height.
  const phase = Array.from({ length: GRID }, (_, k) => [rand(0, TAU), rand(0, TAU), rand(0, TAU)]);
  const nsx = (k, z) => { const p = phase[mod(k, GRID)], t = z / T * TAU; return k * B + (mod(k, GRID) === 0 ? 0 : Math.sin(t * 2 + p[0]) * 5 + Math.sin(t * 5 + p[1]) * 3.2 + Math.sin(t * 11 + p[2]) * 1.2); };
  const shift = Array.from({ length: GRID }, (_, k) => { const l = []; for (let m = 0; m < GRID; m++) { let v; do v = k === RAIL ? 0 : (chance(.5) ? 1 : -1) * rand(12, 30); while (m && k !== RAIL && Math.abs(v - l[m - 1]) < 20); l.push(v); } return l; });
  const ewz = (k, m, x) => { const a = mod(k, GRID), b = mod(m, GRID); return k * B + shift[a][b] + (a === RAIL ? 0 : Math.sin((x - m * B) / B * Math.PI) * (hash(a, b, 9) - .5) * 16); };
  const open = l => l === 'P' || l === 'A';
  const nsAt = (k, m) => { const a = land(k - 1, m), b = land(k, m); return isMain(k) ? 2 : open(a) && a === b ? 0 : a === 'W' && b === 'W' && hash(k, m, 3) < .7 ? 0 : hash(mod(k, GRID), mod(m, GRID), 4) < .05 ? 0 : 1; };
  const ewAt = (k, m) => { const a = land(m, k - 1), b = land(m, k); return mod(k, GRID) === RAIL ? 3 : isMain(k) ? 2 : open(a) && a === b ? 0 : a === 'W' && b === 'W' ? 0 : hash(mod(k, GRID), mod(m, GRID), 6) < .2 ? 0 : 1; };
  const HALF = [0, 3.6, 5.6, 4.6], PAVE = [0, 2, 3, 0];

  /* ---------- drawing, in metres; everything runs on over the picture's edge ---------- */
  const put = (i, j, h, a) => { const o = mod(j, N) * N + mod(i, N); if (h >= H[o]) { H[o] = h; A[o] = a; } }, lay = (i, j, a) => { const o = mod(j, N) * N + mod(i, N); if (H[o] < .3) A[o] = a; };
  const box = (x, z, w, d, yaw, f) => { const c = Math.cos(yaw), s = Math.sin(yaw), r = Math.hypot(w, d) / 2 + .5; for (let j = Math.floor((z - r) * S); j <= (z + r) * S; j++) for (let i = Math.floor((x - r) * S); i <= (x + r) * S; i++) { const px = (i + .5) / S - x, pz = (j + .5) / S - z, u = px * c - pz * s, v = px * s + pz * c; if (Math.abs(u) <= w / 2 && Math.abs(v) <= d / 2) f(i, j, u, v); } };
  const round = (x, z, r, f) => { for (let j = Math.floor((z - r) * S); j <= (z + r) * S; j++) for (let i = Math.floor((x - r) * S); i <= (x + r) * S; i++) { const px = (i + .5) / S - x, pz = (j + .5) / S - z, d = Math.hypot(px, pz); if (d <= r) f(i, j, d / r, px, pz); } };
  const slate = () => rand(.075, .15);
  // roofs: a ridge along u; hipped when `hip`; flat with a parapet; saw teeth of a weaving shed
  const gable = (x, z, w, d, yaw, eave, a = slate(), hip = 0) => box(x, z, w, d, yaw, (i, j, u, v) => { const e = Math.max(Math.abs(v), hip ? Math.abs(u) - w / 2 + d / 2 : 0); put(i, j, eave + (d / 2 - e) * .72, a * (.88 + .24 * hash(i >> 1, j >> 1, 1)) * (d / 2 - Math.abs(v) < .4 ? .7 : 1)); });
  const flat = (x, z, w, d, yaw, h, a = rand(.09, .16)) => box(x, z, w, d, yaw, (i, j, u, v) => { const rim = Math.min(w / 2 - Math.abs(u), d / 2 - Math.abs(v)) < .7; put(i, j, h + (rim ? .6 : 0), rim ? a * 1.5 : a * (.8 + .4 * hash(i >> 2, j >> 2, 2))); });
  const saw = (x, z, w, d, yaw, eave, tooth = 7, a = rand(.09, .13)) => box(x, z, w, d, yaw, (i, j, u, v) => { const t = mod(v + d / 2, tooth) / tooth; put(i, j, eave + t * 3.2, t > .8 ? a * 2.1 : a); });
  const stack = (x, z, r, h, a = .13) => round(x, z, r, (i, j, d) => put(i, j, h, d > .55 ? a * 1.6 : .02));
  const tree = (x, z, r) => round(x, z, r, (i, j, d, px, pz) => { const n = noise(i / 3.1, j / 3.1, 1e6, 8), k = 1 - d * d; if (k + n * .5 > .32) put(i, j, r * 1.1 + 2 + k * r * .8 + n * 1.6, .055 + .03 * n); });
  const strip = (pts, half, a) => { for (let k = 0; k + 1 < pts.length; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1], l = Math.hypot(x1 - x0, z1 - z0); box((x0 + x1) / 2, (z0 + z1) / 2, l + half * .7, half * 2, -Math.atan2(z1 - z0, x1 - x0), (i, j) => lay(i, j, typeof a === 'function' ? a(i, j) : a)); } };
  const tar = (i, j) => .085 + .02 * hash(i >> 3, j >> 3, 12) + (hash(i >> 5, j >> 4, 13) < .1 ? -.02 : 0), flags = () => .19, setts = (i, j) => .1 + .03 * hash(i, j, 3);
  const car = (x, z, yaw) => { const a = pick([.05, .08, .16, .3, .12]); box(x, z, 4.1, 1.7, yaw, (i, j, u) => put(i, j, Math.abs(u) < 1 ? 1.4 : .9, Math.abs(u) < 1 ? a * .5 : a)); };
  const grass = (x, z, w, d, yaw = 0, a = .06) => box(x, z, w, d, yaw, (i, j) => lay(i, j, a * (.8 + .5 * hash(i >> 1, j >> 1, 5) + .5 * fbm(i / 60, j / 60, 1e6, 3, 6))));

  /* ---------- lamps ---------- */
  const lamp = (x, z, power = 1, h = 7) => { if (!chance(.09)) lights.push({ x: mod(x, T), z: mod(z, T), power: power * rand(.7, 1.15), h, lamp: true }); };
  const windowAt = (x, z, power = rand(.35, .8)) => lights.push({ x: mod(x, T), z: mod(z, T), power, lamp: false });
  // Lamps along a street, on one side and then the other, never at its corners; now and then a stretch of them has died.
  function lampsAlong(at, from, to, half, { every = 31, power = 1, dead = .1 } = {}) {
    if (chance(dead)) return; const gone = chance(.22) ? rand(from, to) : 1e9;
    for (let t = from + rand(3, 9), i = 0; t < to; t += every * rand(.86, 1.12), i++) { if (Math.abs(t - gone) < 34) continue; const [x, z, nx, nz] = at(t), s = i % 2 ? 1 : -1; lamp(x + nx * (half - .4) * s, z + nz * (half - .4) * s, power); }
  }

  /* ---------- the roads themselves ---------- */
  for (let j = 0; j < N * N; j++) A[j] = .085 + .03 * hash(j % N >> 2, (j / N | 0) >> 2, 21);
  const streets = [];
  for (let k = 0; k < GRID; k++) for (let m = 0; m < GRID; m++) {
    const n = nsAt(k, m); if (n) { const pts = []; for (let t = 0; t <= B; t += 16) pts.push([nsx(k, m * B + t), m * B + t]); streets.push({ kind: n, pts, k, m, ns: true }); }
    const e = ewAt(k, m); if (e) { const pts = [], z = x => ewz(k, m, x); for (let t = 0; t <= B; t += 16) pts.push([m * B + t, z(m * B + t)]); pts[0][0] = nsx(m, pts[0][1]); pts[pts.length - 1][0] = nsx(m + 1, pts[pts.length - 1][1]); streets.push({ kind: e, pts, k, m, ns: false }); }
  }
  for (const s of streets) if (PAVE[s.kind]) strip(s.pts, HALF[s.kind] + PAVE[s.kind], flags);
  for (const s of streets) if (s.kind < 3) strip(s.pts, HALF[s.kind], s.kind === 1 && hash(s.k, s.m, s.ns ? 31 : 32) < .25 ? setts : tar);
  for (const s of streets) if (s.kind === 2) for (let k = 0; k + 1 < s.pts.length; k++) for (const t of [.2, .45, .7, .95]) { const [x0, z0] = s.pts[k], [x1, z1] = s.pts[k + 1]; box(lerp(x0, x1, t), lerp(z0, z1, t), 2, .5, -Math.atan2(z1 - z0, x1 - x0), (i, j) => lay(i, j, .3)); }
  // the railway: ballast, four rails, a bridge of dark where streets go under it
  const railZ = RAIL * B, rails = () => box(T / 2, railZ, T, 15, 0, (i, j, u, v) => { const o = mod(j, N) * N + mod(i, N); A[o] = Math.abs(v) > 6.5 ? .045 : [-3.6, -2.2, 2.2, 3.6].some(r => Math.abs(v - r) < .28) ? .34 : .10 + .03 * hash(i >> 1, j, 4); H[o] = .2; });

  /* ---------- the houses ---------- */
  const lit = (x, z, p = .1) => { if (chance(p)) windowAt(x, z); };
  // A row of joined houses from a to b (metres along), its middle line at `at`; `ns`: it runs north and south. front: which side its street is on.
  function terrace(a, b, at, ns, front, { depth = 8.5, wide = 5.2, alley = 11, dark = 0 } = {}) {
    const yaw = ns ? Math.PI / 2 : 0, P2 = (t, o) => ns ? [at(t) + o, t] : [t, at(t) + o]; let a0 = slate(), eave = rand(5.2, 6.2), n = 0;
    for (let t = a; t + wide <= b; t += wide, n++) {
      if (n % 7 === 6 && chance(.3)) { t += rand(2, 9); a0 = slate(); eave = rand(5, 6.4); }                 // a way through, a house gone
      if (chance(.12)) a0 = slate();
      const [x, z] = P2(t + wide / 2, 0), r = rnd(); gable(x, z, wide + .1, depth, yaw, eave, a0 * rand(.9, 1.1));
      if (n % 2) { const [cx, cz] = P2(t, front * -.6); box(cx, cz, 1.1, 2, yaw, (i, j) => put(i, j, eave + 4.6, .17)); }   // chimneys on the party walls
      const back = -front * (depth / 2 + 2.6), [ox, oz] = P2(t + wide * (n % 2 ? .3 : .7), back); if (r < .8) gable(ox, oz, 5.4, 2.8, ns ? 0 : Math.PI / 2, 3, a0 * .9);
      const [yx, yz] = P2(t + wide, -front * (depth / 2 + alley * .5)); box(yx, yz, alley, .4, ns ? 0 : Math.PI / 2, (i, j) => put(i, j, 1.8, .14));              // yard walls
      if (r > .55) { const [sx, sz] = P2(t + wide * .5, -front * (depth / 2 + alley - 1.4)); flat(sx, sz, 2.2, 2, yaw, 2.2); }
      if (chance(.05)) { const [gx, gz] = P2(t + wide * .5, -front * (depth / 2 + alley * .7)); tree(gx, gz, rand(1.6, 3)); }
      const [wx, wz] = P2(t + wide / 2, front * (depth / 2 + .7)), [vx, vz] = P2(t + wide / 2, -front * (depth / 2 + 1)); lit(wx, wz, dark ? 0 : .04); lit(vx, vz, dark ? 0 : .035);
      if (chance(.3)) { const [kx, kz] = P2(t + rand(1, 4), front * (depth / 2 + 4)); car(kx, kz, yaw); }
    }
  }
  const semi = (x, z, yaw, front) => { const a = slate(); gable(x, z, rand(11, 14), 8.4, yaw, 5, a, 1); box(x, z, 1.4, 1.6, yaw, (i, j) => put(i, j, 9.6, .17)); if (chance(.5)) flat(x + rand(8, 9.5) * Math.cos(yaw), z - rand(8, 9.5) * Math.sin(yaw), 3, 5.4, yaw, 2.4); const s = Math.sin(yaw), c = Math.cos(yaw); lit(x + s * front * 5, z + c * front * 5, .16); lit(x - s * front * 5.4, z - c * front * 5.4, .1); };

  for (let bz = 0; bz < GRID; bz++) for (let bx = 0; bx < GRID; bx++) {
    const l = land(bx, bz), cx = bx * B + 64, cz = bz * B + 64;
    const W = z => nsx(bx, z) + (nsAt(bx, bz) ? HALF[nsAt(bx, bz)] + PAVE[nsAt(bx, bz)] : 0), E = z => nsx(bx + 1, z) - (nsAt(bx + 1, bz) ? HALF[nsAt(bx + 1, bz)] + PAVE[nsAt(bx + 1, bz)] : 0);
    const Nn = x => ewz(bz, bx, x) + (ewAt(bz, bx) ? HALF[ewAt(bz, bx)] + PAVE[ewAt(bz, bx)] + (ewAt(bz, bx) === 3 ? 5 : 0) : 0), So = x => ewz(bz + 1, bx, x) - (ewAt(bz + 1, bx) ? HALF[ewAt(bz + 1, bx)] + PAVE[ewAt(bz + 1, bx)] + (ewAt(bz + 1, bx) === 3 ? 5 : 0) : 0);
    const n0 = Nn(cx), s0 = So(cx), w0 = W(cz), e0 = E(cz);
    if (l === 'T') {
      if (hash(bx, bz, 40) < .68) {                               // rows north and south, a street of their own between them
        const mid = cx + rand(-4, 4), end = hash(bx, bz, 41), za = n0 + 2, zb = s0 - 2, lane = z => mid + Math.sin((z - za) / (zb - za) * Math.PI) * (end - .5) * 9;
        strip(Array.from({ length: 9 }, (_, i) => { const z = lerp(n0 - 1, end < .4 ? s0 - 26 : s0 + 1, i / 8); return [lane(z), z]; }), 5.2, flags); strip(Array.from({ length: 9 }, (_, i) => { const z = lerp(n0 - 1, end < .4 ? s0 - 26 : s0 + 1, i / 8); return [lane(z), z]; }), 3.2, tar);
        terrace(za, zb, z => W(z) + 4.5, true, -1); terrace(za, zb, z => E(z) - 4.5, true, 1); terrace(za, zb, z => lane(z) - 10, true, 1); terrace(za, zb, z => lane(z) + 10, true, -1);
        for (const o of [(w0 + mid) / 2, (e0 + mid) / 2]) strip([[o, za], [o + rand(-1, 1), zb]], 1.3, setts);
        lampsAlong(z => [lane(z), z, 1, 0], za + 14, end < .4 ? zb - 22 : zb - 12, 3.4, { every: 34, power: .85, dead: .14 });
        if (end < .4) flat(mid, s0 - 14, rand(12, 20), 9, 0, 5);                                                                   // a corner shop, a works at the lane's end
      } else {                                                     // rows east and west
        const mid = cz + rand(-5, 5), wa = w0 + 2, wb = e0 - 2, lane = x => mid + Math.sin((x - wa) / (wb - wa) * Math.PI) * (hash(bx, bz, 42) - .5) * 8;
        strip(Array.from({ length: 9 }, (_, i) => { const x = lerp(w0 - 1, e0 + 1, i / 8); return [x, lane(x)]; }), 5.2, flags); strip(Array.from({ length: 9 }, (_, i) => { const x = lerp(w0 - 1, e0 + 1, i / 8); return [x, lane(x)]; }), 3.2, tar);
        terrace(wa, wb, x => Nn(x) + 4.5, false, -1); terrace(wa, wb, x => So(x) - 4.5, false, 1); terrace(wa, wb, x => lane(x) - 10, false, 1); terrace(wa, wb, x => lane(x) + 10, false, -1);
        // (where the yards leave a wide gap: lock-up garages back to back, or what grows there)
        for (const [a, b] of [[Nn(cx) + 20, lane(cx) - 25], [lane(cx) + 25, So(cx) - 20]]) if (b - a > 13) { const m = (a + b) / 2; if (chance(.6)) { box(cx, m, 88, Math.min(26, b - a), 0, (i, j) => lay(i, j, .13)); for (let x = cx - 40, t = slate(); x < cx + 40; x += 2.8) if (chance(.93)) { flat(x, m - 3.2, 2.7, 5.2, 0, 2.3, t); flat(x, m + 3.2, 2.7, 5.2, 0, 2.3, t); } lamp(cx + rand(-30, 30), b - 2, .7, 5); } else for (let i = 0; i < 12; i++) tree(cx + rand(-46, 46), rand(a, b), rand(2, 4)); }
        lampsAlong(x => [x, lane(x), 0, 1], wa + 14, wb - 12, 3.4, { every: 34, power: .85, dead: .14 });
      }
    } else if (l === 'C') {
      grass(cx, cz, e0 - w0, s0 - n0, 0, .062);
      // a close that turns in from the west or the east street and ends in a round head
      const from = chance(.5) ? w0 : e0, sgn = from === w0 ? 1 : -1, z0 = cz + rand(-14, 14), len = rand(56, 78), bend = rand(-20, 20), path1 = Array.from({ length: 9 }, (_, i) => [from + sgn * len * i / 8, z0 + bend * ease(i / 8)]);
      strip(path1, 4.6, flags); strip(path1, 2.9, tar); const [hx, hz] = path1[8]; round(hx, hz, 10, (i, j) => lay(i, j, .19)); round(hx, hz, 8.4, (i, j) => lay(i, j, .09));
      for (let i = 1; i < 8; i += 2.4) { const p = path1[Math.floor(i)], a = Math.atan2(bend * .2, sgn * 10); semi(p[0], p[1] - 15, 0 - a * 0, 1); semi(p[0] + 3, p[1] + 15, 0, -1); }
      semi(hx + sgn * 20, hz, Math.PI / 2, -sgn); lamp(path1[2][0], path1[2][1] + 4.4, .8); lamp(path1[5][0], path1[5][1] - 4.4, .8); lamp(hx + sgn * 8, hz + 3, .8);
      for (let t = n0 + 12; t < s0 - 8; t += rand(16, 19)) { if (Math.abs(t - z0) > 13 || from !== w0) semi(W(t) + 11, t, Math.PI / 2, -1); if (Math.abs(t - z0) > 13 || from === w0) semi(E(t) - 11, t, Math.PI / 2, 1); }
      for (let i = 0; i < 26; i++) tree(rand(w0 + 6, e0 - 6), rand(n0 + 6, s0 - 6), rand(1.6, 4.2));
    } else if (l === 'E') {
      grass(cx, cz, e0 - w0, s0 - n0, 0, .058); const turn = chance(.5), n = 3; for (let i = 0; i < n; i++) {
        const o = (i - (n - 1) / 2) * 36, x = turn ? cx + o : cx + rand(-8, 8), z = turn ? cz + rand(-8, 8) : cz + o, w = rand(58, 82), yaw = (turn ? Math.PI / 2 : 0) + rand(-.05, .05);
        flat(x, z, w, 11, yaw, 14, .13); for (let k = -1; k <= 1; k += 2) flat(x + Math.cos(yaw) * k * w * .3, z - Math.sin(yaw) * k * w * .3, 4, 5, yaw, 17, .17);
        for (let k = 0; k < 9; k++) { const u = rand(-w / 2, w / 2), s = chance(.5) ? 6.4 : -6.4; if (chance(.42)) windowAt(x + Math.cos(yaw) * u + Math.sin(yaw) * s, z - Math.sin(yaw) * u + Math.cos(yaw) * s); }
        strip([[x - Math.cos(yaw) * w / 2 + Math.sin(yaw) * 14, z + Math.sin(yaw) * w / 2 + Math.cos(yaw) * 14], [x + Math.cos(yaw) * w / 2 + Math.sin(yaw) * 14, z - Math.sin(yaw) * w / 2 + Math.cos(yaw) * 14]], 3, tar);
        for (let k = -1; k <= 1; k++) { lamp(x + Math.cos(yaw) * k * 28 + Math.sin(yaw) * 16, z - Math.sin(yaw) * k * 28 + Math.cos(yaw) * 16, .8); if (chance(.7)) car(x + Math.cos(yaw) * (k * 20 + 6) + Math.sin(yaw) * 12, z - Math.sin(yaw) * (k * 20 + 6) + Math.cos(yaw) * 12, yaw + Math.PI / 2); }
      }
      for (let i = 0; i < 9; i++) tree(rand(w0 + 5, e0 - 5), rand(n0 + 5, s0 - 5), rand(2, 4.5));
    } else if (l === 'W') {
      const mx = hash(bx, bz, 51) < .5 ? 1 : -1, mz = hash(bx, bz, 52) < .5 ? 1 : -1;
      box(cx, cz, e0 - w0 + 8, s0 - n0 + 8, 0, (i, j) => lay(i, j, .11 + .04 * hash(i >> 3, j >> 3, 9)));
      const v = hash(bx, bz, 50);
      if (v < .34) { for (const [ox, oz, r] of [[-26, -22, 24], [27, -14, 19], [-4, 32, 16]].map(([a, b, r]) => [a * mx, b * mz, r * rand(.85, 1.08)])) { round(cx + ox, cz + oz, r, (i, j, d, px, pz) => put(i, j, 13 + (1 - d) * 3, d > .93 ? .3 : .10 + .05 * (Math.sin(Math.atan2(pz, px) * 24) > .85 ? 1 : 0))); for (let k = 0; k < 14; k++) stack(cx + ox + Math.cos(k / 14 * TAU) * (r + .8), cz + oz + Math.sin(k / 14 * TAU) * (r + .8), .8, 22, .2); } }   // gasholders
      else if (v < .7) { saw(cx - 16 * mx, cz - 18 * mz, rand(58, 70), 56, 0, 6); saw(cx - 10 * mx, cz + 36 * mz, 74, 28, 0, 5.5, 9); flat(cx + 40 * mx, cz - 6 * mz, 22, 70, 0, 11); gable(cx + 40 * mx, cz + 44 * mz, 24, 12, 0, 7); stack(cx + 26 * mx, cz + 14 * mz, 2.4, 42, .2); }
      else { for (let i = 0; i < 4; i++) gable(cx + (-39 + i * 21) * mx, cz - 14 * mz, 20, rand(60, 78), 0, 9, .12); for (let i = 0; i < 4; i++) stack(cx + 47 * mx, cz + (-36 + i * 15) * mz, 5.6, rand(9, 14), .13); flat(cx - 22 * mx, cz + 42 * mz, 60, 18, 0, 8); stack(cx + 24 * mx, cz + 40 * mz, 3, 48, .2); stack(cx + 33 * mx, cz + 44 * mz, 2.2, 40, .2); }
      for (let i = 0; i < 4; i++) lamp(rand(w0 + 3, e0 - 3), chance(.5) ? n0 + 3 : s0 - 3, 1.1, 8); for (let i = 0; i < 3; i++) if (chance(.6)) windowAt(rand(w0 + 8, e0 - 8), rand(n0 + 8, s0 - 8), .7);
      for (let i = 0; i < 12; i++) car(rand(w0 + 3, e0 - 3), chance(.5) ? n0 + 4 : s0 - 5, rand(-.2, .2));
    } else if (l === 'P') {
      grass(cx, cz, 128, 128, 0, .05); for (let i = 0; i < 74; i++) { const x = rand(bx * B, bx * B + B), z = rand(bz * B, bz * B + B); if (fbm(x / 64, z / 64, 32, 2, 60) > -.12) tree(x, z, rand(2.6, 6.4)); }
    } else if (l === 'A') {
      grass(cx, cz, 128, 128, 0, .05); const yaw = rand(-.12, .12), c = Math.cos(yaw), s = Math.sin(yaw);
      for (let i = -5; i <= 5; i++) for (let k = -3; k <= 3; k++) { const u = i * 10.5, v = k * 17, x = cx + u * c + v * s, z = cz - u * s + v * c; if (chance(.12)) continue; box(x, z, 8.6, 14.5, yaw, (ii, jj, uu) => lay(ii, jj, (mod(uu, 1.6) < .7 ? .05 : .1) * (.7 + .6 * hash(i, k, 70)))); if (chance(.45)) gable(x + 2.4 * c, z - 2.4 * s, 2.6, 2.2, yaw, 1.9, .16); if (chance(.12)) box(x - 2 * c, z + 2 * s, 3, 6, yaw, (ii, jj) => put(ii, jj, 2.2, .24)); }
      if (chance(.7)) windowAt(cx + rand(-40, 40), cz + rand(-40, 40), .5);
    } else if (l === 'S') {
      box(cx, cz, e0 - w0, s0 - n0, 0, (i, j) => lay(i, j, .10 + .02 * hash(i >> 4, j >> 4, 9))); gable(cx - 4, cz - 26, 84, 14, 0, 8, .12); for (const o of [-38, -4, 30]) gable(cx + o, cz - 2, 12, 40, 0, 7, .12); flat(cx + 26, cz + 36, 34, 18, 0, 7); stack(cx - 20, cz - 18, 1.2, 18);
      grass(cx - 28, cz + 40, 50, 34); lamp(cx - 50, cz + 12, .9); lamp(cx + 50, cz + 20, .9); windowAt(cx + 5, cz + 19, .7); windowAt(cx - 33, cz - 18, .5);
    } else {                                                       // 'O' the old town, 'H' the middle of it: houses all round a block, yards within, no two alike
      const big = l === 'H', step = () => big ? rand(11, 19) : rand(5.5, 10), deep = () => big ? rand(13, 19) : rand(8, 12), tall = () => big ? rand(8.5, 13) : rand(5, 8);
      box(cx, cz, e0 - w0, s0 - n0, 0, (i, j) => lay(i, j, .10 + .03 * hash(i, j, 3)));
      for (const ns of [true, false]) for (const front of [-1, 1]) for (let t = (ns ? n0 : w0) + 1; t < (ns ? s0 : e0) - 5;) {
        const w = step(), d = deep(), m = t + w / 2, e = ns ? (front < 0 ? W(m) + d / 2 : E(m) - d / 2) : (front < 0 ? Nn(m) + d / 2 : So(m) - d / 2), x = ns ? e : m, z = ns ? m : e, yaw = (ns ? Math.PI / 2 : 0); t += w + (chance(.12) ? rand(2.4, 5) : .1);
        if (big && chance(.4)) flat(x, z, w, d, yaw, tall()); else if (chance(.3)) gable(x, z, d, w, yaw + Math.PI / 2, tall()); else gable(x, z, w, d, yaw, tall());
        if (chance(.5)) box(x + rand(-2, 2), z + rand(-2, 2), 1.2, 1.8, yaw, (i, j) => put(i, j, 13, .17)); lit(x + (ns ? front * (d / 2 + 1) : 0), z + (ns ? 0 : front * (d / 2 + 1)), big ? .22 : .16);
      }
      for (let i = 0; i < (big ? 6 : 16); i++) { const x = rand(w0 + 24, e0 - 24), z = rand(n0 + 24, s0 - 24); chance(.6) ? gable(x, z, rand(6, 16), rand(5, 9), pick([0, Math.PI / 2]) + rand(-.2, .2), rand(3, 7)) : flat(x, z, rand(5, 14), rand(5, 12), rand(-.2, .2), rand(3, 5)); if (chance(.15)) windowAt(x + 6, z + 4); }
      if (!big) { const o = rand(-14, 14); lamp(cx + o, cz + rand(-14, 14), .7, 5); lamp(cx - o * 1.7, cz + 26, .7, 5); } else { lamp(cx + rand(-9, 9), cz + rand(-9, 9), .9); }
    }
  }
  // The park's pond, its paths and few lamps; the big park lies at blocks 2..3, 9..11.
  { const px = 3 * B - 6, pz = 10.6 * B; round(px, pz, 58, (i, j, d, x, z) => { const o = mod(j, N) * N + mod(i, N), r = d + noise(i / 46, j / 46, 1e6, 80) * .34 + Math.abs(x) / 200; if (r < .72) { H[o] = 0; A[o] = .018; } else if (r < .78) { H[o] = 0; A[o] = .12; } });
    const way = (f, n) => { const pts = []; for (let i = 0; i <= n; i++) pts.push(f(i / n)); for (let k = 0; k < n; k++) { const [x0, z0] = pts[k], [x1, z1] = pts[k + 1]; box((x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) + 1, 3.4, -Math.atan2(z1 - z0, x1 - x0), (i, j) => { const o = mod(j, N) * N + mod(i, N); if (A[o] > .02) { H[o] = 0; A[o] = .15; } }); } return pts; };
    const a = way(t => [2 * B + 10 + t * 236, 9 * B + 26 + Math.sin(t * 7) * 24 + t * 200], 26); for (const i of [3, 7, 12, 18, 23]) lamp(a[i][0] + 3, a[i][1], .75, 5);
    const b = way(t => [px + Math.cos(t * TAU) * 62, pz + Math.sin(t * TAU) * 54], 30); for (const i of [2, 11, 19]) lamp(b[i][0], b[i][1], .7, 5);
    const c = way(t => [9.4 * B + Math.sin(t * 5) * 40 + t * 80, 3 * B + 8 + t * 230], 24); for (const i of [4, 11, 20]) lamp(c[i][0] + 3, c[i][1], .7, 5); }
  // A round place where two main roads would cross: a ring of lamps, dark within.
  for (const [k, m] of [[8, 0], [0, 8]]) { const x = k * B, z = m * B; for (let j = Math.floor((z - 34) * S); j < (z + 34) * S; j++) for (let i = Math.floor((x - 34) * S); i < (x + 34) * S; i++) { const d = Math.hypot((i + .5) / S - x, (j + .5) / S - z), o = mod(j, N) * N + mod(i, N); if (d < 34) { H[o] = 0; A[o] = d < 15 ? .055 : d < 16 ? .24 : d < 28 ? .085 : .19; } }
    for (let i = 0; i < 9; i++) lights.push({ x: mod(x + Math.cos(i / 9 * TAU) * 30, T), z: mod(z + Math.sin(i / 9 * TAU) * 30, T), power: 1.15, h: 8, lamp: true }); tree(x + 3, z - 4, 5); tree(x - 5, z + 3, 4); }
  rails();
  // street lamps, after everything that decides how the streets lie
  for (const s of streets) {
    const len = B, at = t => { const f = clamp01(t / len) * (s.pts.length - 1), i = Math.min(s.pts.length - 2, Math.floor(f)), [x0, z0] = s.pts[i], [x1, z1] = s.pts[i + 1], l = Math.hypot(x1 - x0, z1 - z0); return [lerp(x0, x1, f - i), lerp(z0, z1, f - i), -(z1 - z0) / l, (x1 - x0) / l]; };
    const a = land(s.ns ? s.k - 1 : s.m, s.ns ? s.m : s.k - 1), b = land(s.ns ? s.k : s.m, s.ns ? s.m : s.k);
    if (s.kind === 2 && !s.ns && (s.k === 8 && s.m === 15 || s.k === 0 && s.m === 7)) continue;             // (three ways, never four, leave a round place lit)
    if (s.kind === 3) { if (hash(s.m, 5, 90) < .5) lamp(s.m * B + 40, railZ + 7, .8, 9); continue; }
    if (s.ns) lampsAlong(at, 6, B - 4, HALF[s.kind] + .9, s.kind === 2 ? { every: 27, power: 1.25, dead: 0 } : { dead: open(a) || open(b) ? .3 : .07 }); else lampsAlong(at, 24, B - 22, HALF[s.kind] + .9, s.kind === 2 ? { every: 27, power: 1.25, dead: 0 } : { dead: .18 });
    // cars asleep along the kerb
    for (let t = 14; t < B - 12; t += rand(5.4, 14)) if (chance(.42)) { const [x, z, nx, nz] = at(t), sd = chance(.5) ? 1 : -1; car(x + nx * (HALF[s.kind] - 1) * sd, z + nz * (HALF[s.kind] - 1) * sd, Math.atan2(nx, nz)); }
  }

  /* ---------- the light of every lamp, houses in its way ---------- */
  const lamps = lights.filter(l => l.lamp), REACH = 30;
  for (const l of lamps) {
    const lx = l.x * S, lz = l.z * S, r = REACH * S, h = l.h;
    for (let j = Math.floor(lz - r); j <= lz + r; j++) for (let i = Math.floor(lx - r); i <= lx + r; i++) {
      const dx = (i + .5 - lx), dz = (j + .5 - lz), d = Math.hypot(dx, dz) / S; if (d > REACH) continue;
      const o = mod(j, N) * N + mod(i, N), y = H[o]; let seen = 1;
      for (let k = 1, n = Math.ceil(d / .6); k < n; k++) { const t = k / n, q = mod(Math.floor(lz + dz * t), N) * N + mod(Math.floor(lx + dx * t), N), over = H[q] - (h + (y - h) * t); if (over > .25) { seen = 0; break; } }
      if (!seen) continue;
      const up = Math.max(0, h - y), w = 1 - (d / REACH) ** 2, e = up / Math.pow(d * d + up * up + 2, 1.5) * 60;
      // a wall that looks at the lamp shows as a bright edge of the roof above it
      let wall = 0; if (y > 3) { const q = mod(Math.floor(lz + dz * (1 - 1.3 / Math.max(1.4, d))), N) * N + mod(Math.floor(lx + dx * (1 - 1.3 / Math.max(1.4, d))), N); if (H[q] < y - 2.5) wall = 34 * d / Math.pow(d * d + 9, 1.5) * .55 / Math.max(.05, A[o]); }
      G[o] += l.power * w * w * (e + wall * .9);
    }
  }

  // (the lamp itself: far off, where no point is drawn for it any more, it is part of the picture)
  for (const l of lamps) round(l.x, l.z, 1.6, (i, j, d) => { G[mod(j, N) * N + mod(i, N)] += l.power * 9 * (1 - d * d); });

  /* ---------- what the night itself shows ---------- */
  // Light from all round, less between tall houses, and a little from one side, so that a roof has a bright slope and a dark one.
  const soft = blur(H, N, 9, true), wide = blur(H, N, 34, true), cold = new Float32Array(N * N), warm = new Float32Array(N * N), L = [-.42, .74, -.52];
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const o = j * N + i, gx = (H[j * N + mod(i + 1, N)] - H[j * N + mod(i - 1, N)]) * S / 2, gz = (H[mod(j + 1, N) * N + i] - H[mod(j - 1, N) * N + i]) * S / 2, c = Math.max(-3, Math.min(3, gx)), e = Math.max(-3, Math.min(3, gz)), k = 1 / Math.hypot(c, 1, e);
    const ao = clamp01(1 - Math.max(0, soft[o] - H[o]) * .11 - Math.max(0, wide[o] - H[o]) * .03), ndl = Math.max(0, (-c * L[0] + L[1] - e * L[2]) * k);
    cold[o] = A[o] * (.42 * ao + .95 * ndl * ao * ao); warm[o] = A[o] * G[o];
  }
  const out = async (f, name, k) => {
    const px = Buffer.alloc(N * N); let top = 0; for (let o = 0; o < N * N; o++) { const v = Math.sqrt(clamp01(f[o] * k)); px[o] = Math.min(255, v * 255 + .5); top += px[o]; }
    for (const size of [2048, 1024]) { const q = path.join(OUT, `town-${name}-${size}.webp`); await sharp(px, { raw: { width: N, height: N, channels: 1 } }).resize(size, size, { kernel: 'cubic' }).webp({ quality: size > 1024 ? 80 : 78, effort: 6 }).toFile(q); say(q); }
    console.log(name, 'mean', (top / N / N).toFixed(1)); return px;
  };
  const c = await out(cold, 'roofs', 3.4), g = await out(warm, 'glow', 1.5);

  /* ---------- the lights themselves ---------- */
  // Four pictures below one another: one light each 16 m, then the brighter ones of those each 32, 64 and 128 m, for where
  // the town overhead is so far off that more would only be a shimmer. A light that is not in the next one fades before it.
  const C = 128, chain = Buffer.alloc(C * 240 * 3); let cells = new Array(C * C).fill(null), nl = 0, nw = 0, lost = 0;
  for (const l of lights.sort((a, b) => b.lamp - a.lamp || b.power - a.power)) {
    const o = Math.floor(l.z / 16) % C * C + Math.floor(l.x / 16) % C; if (cells[o]) { lost++; continue; }
    cells[o] = { ...l, own: Math.floor(rnd() * 64), last: 0, rank: Math.sqrt(l.power) * rand(.5, 1.3) * (l.lamp ? 1 : .6) }; l.lamp ? nl++ : nw++;
  }
  for (let v = 0, n = C, top = 0; v < 4; v++) {
    const next = new Array(n * n / 4).fill(null), size = T / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const l = cells[j * n + i], o = (j >> 1) * (n >> 1) + (i >> 1); if (l && (!next[o] || next[o].rank < l.rank)) next[o] = l; }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const l = cells[j * n + i], o = ((top + j) * C + i) * 3; if (!l) continue; chain[o] = Math.floor((l.x / size - i) * 16) << 4 | Math.floor((l.z / size - j) * 16); chain[o + 1] = Math.max(20, Math.min(255, l.power * 190)); chain[o + 2] = (l.lamp ? 0 : 128) + (next.includes(l) ? 64 : 0) + l.own; }
    cells = next; top += n; n >>= 1;
  }
  const f = path.join(OUT, 'town-lamps.webp'); await sharp(chain, { raw: { width: C, height: 240, channels: 3 } }).webp({ lossless: true, effort: 6 }).toFile(f); say(f);
  console.log(nl, 'lamps,', nw, 'windows,', lost, 'gave way to another');
  if (LOOK) {                                                     // the two together, as sky.js will show them without haze
    const px = Buffer.alloc(N * N * 3); for (let o = 0; o < N * N; o++) { const a = (c[o] / 255) ** 2 * .5, b = (g[o] / 255) ** 2 * 1.4; px[o * 3] = 255 * Math.pow(clamp01(a * .55 + b), .4545); px[o * 3 + 1] = 255 * Math.pow(clamp01(a * .85 + b * .5), .4545); px[o * 3 + 2] = 255 * Math.pow(clamp01(a + b * .12), .4545); }
    fs.mkdirSync(LOOK, { recursive: true }); const pic = sharp(px, { raw: { width: N, height: N, channels: 3 } }); await pic.clone().resize(1600).jpeg({ quality: 88 }).toFile(path.join(LOOK, 'town.jpg'));
    await sharp(px, { raw: { width: N, height: N, channels: 3 } }).extract({ left: 0, top: 2560, width: 1536, height: 1536 }).jpeg({ quality: 90 }).toFile(path.join(LOOK, 'town-a.jpg')); await sharp(px, { raw: { width: N, height: N, channels: 3 } }).extract({ left: 2560, top: 2560, width: 1536, height: 1536 }).jpeg({ quality: 90 }).toFile(path.join(LOOK, 'town-b.jpg'));
  }
}
// Three box passes, round the edges when `wrap`.
function blur(src, W, r) {
  let a = Float32Array.from(src), b = new Float32Array(W * W); const n = 2 * r + 1;
  for (let pass = 0; pass < 2; pass++) {
    for (let y = 0; y < W; y++) { let s = 0; const o = y * W; for (let i = -r; i <= r; i++) s += a[o + mod(i, W)]; for (let x = 0; x < W; x++) { b[o + x] = s / n; s += a[o + (x + r + 1) % W] - a[o + (x - r + W) % W]; } }
    for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[mod(i, W) * W + x]; for (let y = 0; y < W; y++) { a[y * W + x] = s / n; s += b[(y + r + 1) % W * W + x] - b[(y - r + W) % W * W + x]; } }
  }
  return a;
}

/* ================================================================ the cloud */
// Low cloud torn by wind: long soft banks, their edges pulled to threads. How much of it stands in the way, 0..1.
async function cloud() {
  const M = 1024, px = Buffer.alloc(M * M), f = new Float32Array(M * M); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
    const x = i / M, y = j / M, wx = fbm(x * 4, y * 4, 4, 5, 1) * .16, wy = fbm(x * 4, y * 4, 4, 5, 2) * .16, a = x + wx, b = y + wy;
    const bank = fbm(a * 3, b * 3, 3, 3, 3), body = fbm(a * 6 + .3, b * 6, 6, 6, 4, .56), thread = 1 - Math.abs(fbm(a * 5 + wy * 3, b * 10 + wx * 3, 5, 6, 5, .58)) * 2.2;
    const v = bank * .9 + body * .7 + (thread - .5) * .07; f[j * M + i] = v; lo = Math.min(lo, v); hi = Math.max(hi, v);
  }
  // (by rank, so that every tone is as common as another: sky.js cuts it where it likes)
  const rank = Float32Array.from(f).sort(), at = v => { let a = 0, b = rank.length - 1; while (a < b) { const m = a + b >> 1; if (rank[m] < v) a = m + 1; else b = m; } return a / rank.length; };
  for (let o = 0; o < f.length; o++) px[o] = 255 * at(f[o]);
  for (const size of [1024, 512]) { const q = path.join(OUT, `town-cloud-${size}.webp`); await sharp(px, { raw: { width: M, height: M, channels: 1 } }).resize(size).webp({ quality: 84, effort: 6 }).toFile(q); say(q); }
  if (LOOK) { fs.mkdirSync(LOOK, { recursive: true }); await sharp(px, { raw: { width: M, height: M, channels: 1 } }).jpeg().toFile(path.join(LOOK, 'cloud.jpg')); }
}
if (what === 'all' || what === 'town') await town();
if (what === 'all' || what === 'cloud') await cloud();
// Every tall part of the town as a flat shape, for the horizon beyond what is drawn (run again when the Fold's parts change).
if (what === 'all' || what === 'outlines') execFileSync(process.execPath, [path.join(REPO, 'scripts/plain/sky.mjs'), 'outlines'], { stdio: 'inherit', env: { ...process.env, PLAIN_REALM: 'town', OUT } });
