// The Folded Town: the shapes of its tunnels. Sizes: public/town/parts-under.js (P.BORES, P.TUN), which this file reads, so
// that what one sees is what stops one. Tools: ../../plain/kit.mjs.
//
// A bore is a section (points from its right foot up over the crown to its left foot, seen along +z) drawn along frames:
// places on its middle line with the way they look. The same section along a straight or round a bend: they always meet.
import { createRequire } from 'node:module';
import { Shape, box, put, face, extrude, tube, cylinder, lathe, sheet, normals, rng, clamp, lerp, fbm, noise, smooth, build } from '../../plain/kit.mjs';
import { Town } from '../house.mjs';
const P = Town(); createRequire(import.meta.url)('../../../public/town/parts-under.js');
const { BORES, TUN } = P, PI = Math.PI, EIGHTH = PI / 4;
const mul = (a, k) => Array.isArray(k) ? [a[0] * k[0], a[1] * k[1], a[2] * k[2]] : [a[0] * k, a[1] * k, a[2] * k], mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];

/* ================================================================ sections and frames */
const mesh = () => ({ p: [], n: [], uv: [], i: [] });
const at = (f, x, y) => [f.x + x * Math.cos(f.yaw), y, f.z - x * Math.sin(f.yaw)];
// Frames along a straight of length L (n pieces, or at the given places), and round a bend.
const along = (L, n) => (Array.isArray(n) ? n : Array.from({ length: n + 1 }, (_, k) => -L / 2 + L * k / n)).map(z => ({ x: 0, z, yaw: 0, u: z + L / 2 }));
const round = (R, n) => Array.from({ length: n + 1 }, (_, k) => { const a = (k / n - .5) * EIGHTH; return { x: R - R * Math.cos(a), z: R * Math.sin(a), yaw: a, u: (k / n) * R * EIGHTH }; });
// Draws a section along frames: its face is on the right hand of whoever walks the section. rough: metres it bulges.
function loft(sec, frames, { us = 1, vs = 1, hard = 38, rough = 0, seed = 1, skip = null, v0 = 0 } = {}) {
  const m = mesh(), N = sec.length, run = [v0]; for (let i = 1; i < N; i++) run.push(run[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1]));
  const nor = sec.map((q, i) => { const a = sec[Math.max(0, i - 1)], b = sec[Math.min(N - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }), last = frames.length - 1;
  frames.forEach((f, k) => sec.forEach(([x, y], i) => {
    let d = 0; if (rough && k && k < last && y > .02) d = fbm(f.u * .9, i * .37, seed, seed, 2) * rough;
    m.p.push(...at(f, x + nor[i][0] * d, y + nor[i][1] * d)); m.n.push(0, 1, 0); m.uv.push(f.u * us, run[i] * vs);
  }));
  for (let k = 0; k < last; k++) for (let i = 0; i + 1 < N; i++) { if (skip && skip(k, i)) continue; const a = k * N + i, b = a + 1, c = b + N, d = a + N; m.i.push(a, b, c, a, c, d); }
  return normals(m, hard);
}
const inset = (sec, d) => sec.map((q, i) => { const a = sec[Math.max(0, i - 1)], b = sec[Math.min(sec.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [q[0] + (b[1] - a[1]) / l * d, q[1] - (b[0] - a[0]) / l * d]; });
// A band standing out of a bore between two frames (an arch ring, a rib), with its two cheeks.
function band(sec, frames, d, o = {}) {
  const inner = inset(sec, d), m = loft(inner, frames, o), out = [m];
  for (const [f, s] of [[frames[0], 1], [frames[frames.length - 1], -1]]) { const c = mesh(); for (let i = 0; i + 1 < sec.length; i++) { const q = [at(f, ...sec[i]), at(f, ...sec[i + 1]), at(f, ...inner[i + 1]), at(f, ...inner[i])]; face(c, s > 0 ? q : q.reverse()); } out.push(c); }
  return join(out);
}
function join(list) { const o = mesh(); for (const m of list) { const b = o.p.length / 3; for (const k of ['p', 'n', 'uv']) for (const v of m[k]) o[k].push(v); for (const v of m.i) o.i.push(v + b); } return o; }
// A beam of rectangular section along frames, and a pipe along them.
const beam = (frames, x0, x1, y0, y1, o = {}) => loft([[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]], frames, { hard: 30, ...o });
const pipe = (frames, x, y, r, seg = 8, sag = null) => tube(frames.map((f, k) => [...at(f, x, y - (sag ? sag(k) : 0)), r]), seg, { cap: false });
const quad = (w, h) => face(mesh(), [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]]);
// An arch from (-w, y0) over its crown at y1 to (w, y0), as points (a half ellipse).
const arch = (w, y0, y1, n) => Array.from({ length: n + 1 }, (_, i) => { const a = PI - PI * i / n; return [Math.cos(a) * w, y0 + Math.sin(a) * (y1 - y0)]; });

const SECTION = {
  sew: q => { const n = [10, 6, 4][q], foot = q === 2 ? [[-1.52, -.03]] : [[-1.5, -.03], [-1.58, .5], [-1.63, 1]], a = arch(1.64, 1.28, 2.9, n); return [...foot, ...a, ...foot.map(([x, y]) => [-x, y]).reverse()]; },
  gal: q => q === 2 ? [[-1.3, -.03], [-1.3, 2.15], [-1, 2.45], [1, 2.45], [1.3, 2.15], [1.3, -.03]] : [[-1.3, -.03], [-1.3, .7], [-1.3, 1.45], [-1.3, 2.15], [-1, 2.45], [-.35, 2.45], [.35, 2.45], [1, 2.45], [1.3, 2.15], [1.3, 1.45], [1.3, .7], [1.3, -.03]],
  sub: q => [[-1.5, -.03], ...arch(1.5, 1.72, 2.6, [10, 6, 4][q]), [1.5, -.03]],
  riv: q => [[-4.5, -.03], ...(q ? [] : [[-4.5, .8]]), ...arch(4.5, 1.6, 4.4, [14, 8, 6][q]), ...(q ? [] : [[4.5, .8]]), [4.5, -.03]]
};

/* ================================================================ dirt */
// Tints by where a point is. Rain comes down through the crown and runs down the walls; what the water leaves is a dark
// slime to its own height and a pale line above it; soot lies on the crown; lime grows out of the joints.
function grime(base, { seed = 1, slime = .55, tide = 1, lime = .35, soot = .35, top = 2.9, green = .3, spots = 1 } = {}) {
  return (x, y, z) => {
    const n = fbm(x * .7 + seed, y * .5, z * .7, seed, 3), run = fbm((z + x * .4) * 1.9, y * .22, seed * 2.7, seed + 3, 2), low = slime + n * .22, k = 1 + n * .3 * spots + run * .16;
    let c = mul(base, k * (1 - soot * smooth(top * .62, top, y + n * .5)));
    c = mix(c, [base[0] * .28, base[1] * .36, base[2] * .24], 1 - smooth(low - .16, low + .1, y));
    if (tide) c = mix(c, [base[0] * 1.25, base[1] * 1.2, base[2] * 1.05], .55 * tide * smooth(low, low + .07, y) * (1 - smooth(low + .07, low + .2, y)));
    if (lime) c = mix(c, [1.7, 1.66, 1.5], lime * smooth(.2, .55, run) * smooth(.5, 1.4, y));
    if (green) c = mix(c, [c[0] * .62, c[1] * .98, c[2] * .55], green * smooth(.05, .45, fbm(z * .6, y * .8, x * .6, seed + 9, 2)));
    return c;
  };
}
const BRICK = [1.55, 1.2, 1.02], STONE = [1.15, 1.1, .97], CONCRETE = [1.12, 1.18, 1.1], CREAM = [.9, .86, .7], OXBLOOD = [.42, .11, .08], IRON = [.62, .56, .5], OLDPAINT = [.2, .27, .22], WATER = [2.2, 2.3, 2.1];
const speck = (tint, seed = 1, k = .3, f = 1.7) => (x, y, z) => mul(tint, 1 + fbm(x * f, y * f, z * f, seed, 3) * k);
// Water that runs down a bore's wall: a film a finger or two wide that wanders from joint to joint and spreads where it
// comes to the floor. It lies on the wall as that bulges (rough, seed: the bore's own) and is the wall's colour, wetted.
function onWall(sec, frames, rough, seed) {
  const L = sec.length, len = [0]; for (let i = 1; i < L; i++) len.push(len[i - 1] + Math.hypot(sec[i][0] - sec[i - 1][0], sec[i][1] - sec[i - 1][1]));
  const spot = (u, v, lift = .007) => {
    let i = 1; while (i < L - 1 && len[i] < v) i++; const t = clamp((v - len[i - 1]) / (len[i] - len[i - 1])), a = sec[i - 1], b = sec[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = lerp(a[0], b[0], t), y = lerp(a[1], b[1], t);
    const d = lift + (rough && y > .02 ? fbm(u * .9, (i - 1 + t) * .37, seed, seed, 2) * rough + .004 : 0); return at(place(frames, u), x + (b[1] - a[1]) / l * d, y - (b[0] - a[0]) / l * d);
  };
  return { spot, total: len[L - 1], U: frames[frames.length - 1].u };
}
// The slime at the foot of a wall that stands in water: near black, slick, its upper edge ragged. Down here it is what
// catches the lamps, all along a bore. high: how far up it has come; gap: where its +x side has a hole in it.
function slick(s, q, sec, frames, { high = .34, rough = 0, seed = 1, gap = null, tint = [.12, .14, .09] } = {}) {
  if (q === 2) return; const { spot, total, U } = onWall(sec, frames, q ? 0 : rough, seed), n = Math.max(2, Math.round(U / (q ? 1 : .3)));
  for (const left of [false, true]) {
    const m = mesh(); for (let k = 0; k <= n; k++) { const u = U * k / n, top = Math.max(.12, high * (1 + .55 * fbm(u * 1.3, left ? 7 : 2, seed, seed + 5, 3)) + .07); for (const [v, lift] of [[.05, .012], [top * .6, .012], [top, .003]]) { m.p.push(...spot(u, left ? total - v : v, lift)); m.n.push(0, 1, 0); m.uv.push(u, v); } }
    for (let k = 0; k < n; k++) for (let i = 0; i < 2; i++) { const u = (k + .5) * U / n; if (gap && left && u > gap[0] && u < gap[1]) continue; const a = k * 3 + i, f = [a, a + 1, a + 4, a + 3]; if (left) f.reverse(); m.i.push(f[0], f[1], f[2], f[0], f[2], f[3]); }
    s.add(normals(m, 60), 'paint', { tint: (x, y, z) => mul(mix(tint, [.3, .26, .19], smooth(high * .55, high * 1.15, y)), 1 + .5 * fbm(x * 3, y * 6, z * 3, seed, 2)) });
  }
}
function runs(s, sec, frames, r, n, { from = .3, to = .74, wide = .05, rough = 0, seed = 1, gap = null, tint = [.3, .23, .18] } = {}) {
  const { spot, total, U } = onWall(sec, frames, rough, seed);
  for (let j = 0; j < n; j++) {
    const u0 = r.range(.4, U - .4), left = r() < .5 && !(gap && u0 > gap[0] - .2 && u0 < gap[1] + .2), v1 = total * lerp(from, to, r()) / 2, w = wide * (.5 + r() * r() * 1.7), m = mesh(), K = 12, ph = r() * 9;
    for (let k = 0; k <= K; k++) {
      const t = k / K, v = v1 * (1 - t), mid = u0 + .05 * Math.sin(ph + t * 4) + .025 * noise(t * 9, ph, j, 7), hw = Math.max(.0015, w * (.62 * smooth(0, .4, t) + .34 * smooth(0, .15, t) * noise(t * 7, ph, j, 9) + 1.7 * smooth(.8, 1, t)) / 2);
      for (const e of [-1, 1]) { m.p.push(...spot(clamp(mid + e * hw, .02, U - .02), left ? total - v : v)); m.n.push(0, 1, 0); m.uv.push(e * hw, v); }
    }
    for (let k = 0; k < K; k++) { const a = k * 2, q = [a, a + 1, a + 3, a + 2]; if (!left) q.reverse(); m.i.push(q[0], q[1], q[2], q[0], q[2], q[3]); }
    // (its face must look into the bore)
    const o = normals(m, 60); let turn = 0; for (let v = 0; v < o.p.length; v += 3) turn += o.n[v] * -o.p[v] + o.n[v + 1] * (1.2 - o.p[v + 1]) * .5; if (turn < 0) { for (let v = 0; v < o.n.length; v++) o.n[v] = -o.n[v]; for (let v = 0; v < o.i.length; v += 3) [o.i[v + 1], o.i[v + 2]] = [o.i[v + 2], o.i[v + 1]]; }
    s.add(o, 'paint', { tint: mul(tint, .7 + r() * .6) });
  }
}

/* ================================================================ bores */
// Its floor: benches of flags on either side of the black water (nothing is built where the water is: the ground is there).
function benches(s, w, inner, frames, q, layer, tint, edge) {
  for (const e of [-1, 1]) {
    const a = e > 0 ? inner : -w - .14, b = e > 0 ? w + .14 : -inner, n = q ? 1 : 3, top = Array.from({ length: n + 1 }, (_, i) => [lerp(b, a, i / n), .05 - (e > 0 ? i : n - i) / n * .012]);
    s.add(loft(top.reverse().map(p => p), frames, { hard: 20 }).i.length ? flip(loft(top, frames)) : mesh(), layer, { tint });
    const f = e * inner; s.add(e > 0 ? flip(loft([[f, .038], [f, -.06]], frames)) : loft([[f, .038], [f, -.06]], frames), layer, { tint: mul(edge, .5) });
    if (!q) s.add(beam(frames, Math.min(f, f + e * .16), Math.max(f, f + e * .16), -.04, .062), layer, { tint: edge });
  }
}
const flip = m => { const o = { ...m, n: m.n.map(v => -v), i: m.i.slice() }; for (let k = 0; k < o.i.length; k += 3) [o.i[k + 1], o.i[k + 2]] = [o.i[k + 2], o.i[k + 1]]; return o; };
const flat = (x0, x1, z0, z1, y, up = true) => { const m = mesh(), q = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]; return face(m, up ? q : q.reverse(), [0, 0, 1]); };

function sewer(q, frames, { seed = 1, wet = 7, skip = null, sec = SECTION.sew(q), ring = false, gap = null } = {}) {
  const s = new Shape(), r = rng(seed * 91 + 3), wall = grime(BRICK, { seed, soot: .3 });
  s.add(loft(sec, frames, { rough: q ? 0 : .03, seed, skip }), 'brick', { tint: q === 2 ? (x, y) => mul(BRICK, y < .5 ? .42 : .86) : wall });
  benches(s, 1.5, BORES.sew.bench, frames, q, 'stone', q === 2 ? mul(STONE, .55) : (x, y, z) => { const n = fbm(x * 1.4, 0, z * 1.4, seed + 5, 3), j = Math.abs((z * 1.25 + 50) % 1 - .5) > .46 ? .55 : 1; return mul(STONE, (.6 + n * .3) * j); }, mul(BRICK, .62));
  if (!ring) slick(s, q, sec, frames, { rough: .03, seed, gap }); if (!q && !ring) runs(s, sec, frames, r, wet, { from: .12, to: .34, wide: .1, rough: .03, seed, gap, tint: [.2, .19, .13] });
  if (q < 2 && !ring) { const U = frames[frames.length - 1].u; if (U > 5) for (const e of [-1, 1]) { const side = sec.filter(p => p[0] * e > 0 && p[1] > .9 && p[1] < 1.3)[0]; if (!side) continue; s.add(pipe(frames, e * 1.585, 2.02, .032, q ? 4 : 6), 'iron', { tint: mul(IRON, .8) }); } }
  return s;
}
function gallery(q, frames, { seed = 1, joints = [], skip = null, sec = SECTION.gal(q) } = {}) {
  const s = new Shape(), r = rng(seed * 57 + 1), wall = grime(CONCRETE, { seed, slime: .16, tide: .5, lime: .4, soot: .22, top: 2.6, green: .22 });
  s.add(loft(sec, frames, { us: .75, skip }), 'concrete', { tint: q === 2 ? mul(CONCRETE, .8) : wall });
  const P1 = q ? 5 : 9; for (const e of [-1, 1]) { s.add(pipe(frames, e * 1.07, 2.16, .105, P1), 'paint', { tint: speck(e > 0 ? [.3, .33, .28] : [.36, .2, .13], seed, .5) }); if (q < 2) s.add(pipe(frames, e * .84, 2.32, .045, q ? 4 : 6), 'iron', { tint: IRON }); }
  if (q === 2) return s;
  // Cables that hang from hook to hook, a drain down the middle of the floor.
  const U = frames[frames.length - 1].u; for (const e of [-1, 1]) for (let c = 0; c < (q ? 1 : 3); c++) s.add(pipe(frames, e * (1.262 - c * .004), 1.8 - c * .075, .022, q ? 3 : 5, k => { const t = frames[k].u % 2 / 2; return Math.sin(t * PI) * (.035 + c * .02); }), 'bark', { tint: mul([.22, .22, .24], .8 + c * .5) });
  s.add(flat2(frames, .09), 'iron', { tint: mul(IRON, .22) });
  if (q) return s;
  for (const f of joints) { s.add(band(sec, [f, { ...f, x: f.x + Math.sin(f.yaw) * .05, z: f.z + Math.cos(f.yaw) * .05, u: f.u + .05 }], .008), 'concrete', { tint: [.3, .3, .27] }); }
  for (let u = 1; u < U; u += 2) { const f = place(frames, u); for (const e of [-1, 1]) { s.add(put(box(.04, .3, .05), { at: at(f, e * 1.27, 1.58), rot: [0, f.yaw, 0] }), 'iron', { tint: IRON }); s.add(put(box(.03, .26, .06), { at: at(f, e * 1.07, 2.16), rot: [0, f.yaw, -e * PI / 4] }), 'iron', { tint: IRON }); } }
  runs(s, sec, frames, r, 8, { tint: [.38, .41, .37] }); return s;
}
const flat2 = (frames, w) => flip(loft([[-w, .006], [w, .006]], frames));
const place = (frames, u) => { let k = 1; while (k < frames.length - 1 && frames[k].u < u) k++; const a = frames[k - 1], b = frames[k], t = clamp((u - a.u) / (b.u - a.u)); return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), yaw: lerp(a.yaw, b.yaw, t), u }; };
function subway(q, frames, { seed = 1, skip = null, sec = SECTION.sub(q), gone = 0 } = {}) {
  const s = new Shape(), r = rng(seed * 33 + 7), crown = sec.slice(1, -1), stained = grime(CREAM, { seed, slime: .12, tide: 0, lime: 0, soot: .1, top: 2.6, green: .3 });
  s.add(loft(crown, frames, { us: .75, rough: q ? 0 : .02, seed, skip: skip && ((k, i) => skip(k, i + 1)) }), 'render', { tint: q === 2 ? [.62, .6, .5] : grime([.8, .78, .66], { seed, slime: 0, tide: 0, lime: .1, soot: .45, top: 2.6, green: .35 }) });
  for (const e of [-1, 1]) {
    const side = (y0, y1, x, layer, tint, n = 1) => { const p = Array.from({ length: n + 1 }, (_, i) => [e < 0 ? -x : x, e < 0 ? lerp(y0, y1, i / n) : lerp(y1, y0, i / n)]); s.add(loft(p, frames, { v0: y0, skip: skip && ((k, i) => skip(k, e < 0 ? 0 : 99, i)) }), layer, { tint }); };
    side(-.03, .24, 1.49, 'lino', mul([.12, .13, .13], 1)); side(.24, 1.44, 1.5, 'lino', q === 2 ? mul(CREAM, .8) : stained, q ? 1 : 3); side(1.44, 1.68, 1.488, 'lino', speck(OXBLOOD, seed, .3)); side(1.68, 1.73, 1.47, 'stone', mul(STONE, .6));
    if (q < 2) { s.add(pipe(frames, e * 1.42, .98, .026, q ? 4 : 7), 'paint', { tint: [.16, .24, .2] }); }
    if (!q) { s.add(flip2(loft([[e * 1.5, 1.73], [e * 1.47, 1.73]], frames), e), 'stone', { tint: STONE }); const U = frames[frames.length - 1].u; for (let u = 1; u < U; u += 2) { const f = place(frames, u); s.add(put(box(.09, .035, .035), { at: at(f, e * 1.46, .95), rot: [0, f.yaw, 0] }), 'iron', { tint: IRON }); } }
  }
  // Tiles that came away: the bed of mortar under them, dark, with a ragged edge. Three by three at least: of a smaller patch only the middle and its four sides came away, and that is a cross.
  if (!q) {
    const U = frames[frames.length - 1].u, t = .12, rows = [3, 4, 5, 6, 9, 10, 11];
    for (let j = 0; j < gone; j++) {
      const e = r() < .5 ? -1 : 1, u0 = Math.round(r.range(1, U - 1) / t), mid = r() < .7 ? 4 : 10, m = mesh(), reach = r.range(2.1, 3.5);
      for (const v of rows) for (let u = u0 - 4; u <= u0 + 4; u++) { if (Math.hypot((u - u0) * .8, v - mid) + noise(u * .9, v * .9, j, seed + 2) * .7 > reach || (u + 1) * t > U || u < 0) continue; const a = place(frames, u * t + .004), b = place(frames, (u + 1) * t - .004), x = e * 1.4965, q4 = [at(a, x, v * t + .004), at(b, x, v * t + .004), at(b, x, (v + 1) * t - .004), at(a, x, (v + 1) * t - .004)]; face(m, e > 0 ? q4 : q4.reverse()); }
      if (m.i.length) s.add(m, 'concrete', { tint: (x, y, z) => mul([.36, .33, .27], 1 + .4 * noise(x * 9, y * 9, z * 9, 4)) });
    }
    runs(s, sec, frames, r, 7, { from: .25, to: .6, wide: .035, tint: [.5, .47, .36] });
  }
  return s;
}
const flip2 = (m, e) => e > 0 ? flip(m) : m;
function river(q, frames, { seed = 1, ribs = [0, -1], sec = SECTION.riv(q), skip = null, gap = null } = {}) {
  const s = new Shape(), r = rng(seed * 71 + 5), low = sec.filter(p => p[1] <= 1.61), mid = low.length / 2, stone = grime([1.5, 1.38, 1.15], { seed, slime: .75, tide: 1, lime: .3, soot: .2, top: 4.4, green: .5 });
  const crown = sec.filter(p => p[1] >= 1.59);
  s.add(loft(crown, frames, { rough: q ? 0 : .05, seed, skip: skip && ((k, i) => skip(k, i, 'crown')) }), 'brick', { tint: q === 2 ? mul(BRICK, .8) : grime(mul(BRICK, .95), { seed, slime: 0, tide: 0, lime: .6, soot: .5, top: 4.4 }) });
  for (const [part, name] of [[low.slice(0, mid), 'right'], [low.slice(mid), 'left']]) s.add(loft(part, frames, { us: .5, vs: .5, skip: skip && ((k, i) => skip(k, i, name)) }), 'slate', { tint: q === 2 ? [.95, .9, .75] : stone });
  benches(s, 4.5, BORES.riv.bench, frames, q, 'stone', q === 2 ? mul(STONE, .55) : (x, y, z) => { const n = fbm(x * .9, 0, z * .9, seed + 5, 3), wetEdge = smooth(2.7, 3.4, Math.abs(x)); return mul(STONE, (.42 + .3 * wetEdge) * (1 + n * .5)); }, [.75, .72, .62]);
  // The string course the arch stands on, and the ribs: rings of cut stone where two lengths meet.
  if (q < 2) for (const e of [-1, 1]) s.add(beam(frames, e > 0 ? 4.36 : -4.56, e > 0 ? 4.56 : -4.36, 1.5, 1.68), 'stone', { tint: speck(STONE, seed, .4) });
  const n = frames.length - 1; for (const k of ribs) { const f = frames[k < 0 ? n : k], g = { ...f, u: f.u }, dir = k < 0 ? -1 : 1, h = { x: f.x + Math.sin(f.yaw) * .34 * dir, z: f.z + Math.cos(f.yaw) * .34 * dir, yaw: f.yaw, u: f.u + .34 }; s.add(band(sec, k < 0 ? [h, g] : [g, h], .2, { hard: 30 }), 'stone', { tint: q === 2 ? mul(STONE, .85) : (x, y, z) => mul(STONE, (.5 + .5 * smooth(.2, 1.4, y)) * (1 + fbm(Math.atan2(y - 1.6, x) * 9, 0, z, seed, 2) * .55)) }); }
  slick(s, q, sec, frames, { high: .36, seed, gap }); if (!q) runs(s, sec, frames, r, 14, { from: .1, to: .2, wide: .13, seed, gap, tint: [.2, .19, .13] });
  return s;
}
// A square shaft up out of a bore's crown, between x a..b and z -h..h, to `top`: the four walls from the bore's skin up.
function shaft(s, sec, a, b, h, top, layer, tint) {
  const m = mesh(), run = sec.filter(p => p[0] >= a - 1e-6 && p[0] <= b + 1e-6 && p[1] > 1.2), y = x => { for (let i = 1; i < sec.length; i++) { const p = sec[i - 1], q = sec[i]; if (p[1] > 1.2 && q[1] > 1.2 && x >= p[0] - 1e-9 && x <= q[0] + 1e-9) return lerp(p[1], q[1], (x - p[0]) / (q[0] - p[0] || 1)); } return 2; };
  for (let i = 0; i + 1 < run.length; i++) { const [p, q] = [run[i], run[i + 1]]; face(m, [[p[0], p[1], -h], [q[0], q[1], -h], [q[0], top, -h], [p[0], top, -h]]); face(m, [[q[0], q[1], h], [p[0], p[1], h], [p[0], top, h], [q[0], top, h]]); }
  face(m, [[a, y(a), h], [a, y(a), -h], [a, top, -h], [a, top, h]]); face(m, [[b, y(b), -h], [b, y(b), h], [b, top, h], [b, top, -h]]); s.add(m, layer, { tint });
}
const cutIn = (sec, xs) => { const o = []; sec.forEach((p, i) => { o.push(p); const n = sec[i + 1]; if (!n) return; for (const x of xs) if (p[1] > 1.2 && n[1] > 1.2 && x > p[0] + .01 && x < n[0] - .01) o.push([x, lerp(p[1], n[1], (x - p[0]) / (n[0] - p[0]))]); }); return o; };
const rungs = (s, x, top, q, z = 0) => { if (q === 2) return; for (const e of [-1, 1]) s.add(box(.05, top, .025), 'iron', { at: [x, 0, z + e * .2], tint: IRON }); for (let y = .35; y < top; y += .3) s.add(tube([[x, y, z - .2, .014], [x, y, z + .2, .014]], q ? 3 : 5, { cap: false }), 'iron', { tint: mul(IRON, 1.3) }); };
// A wall with a dark niche in it: the pocket's own skin, w to w + deep, half `half` wide.
function niche(s, w, half, top, deep, layer, tint) {
  const m = mesh(), a = w - .02, b = w + deep; face(m, [[b, 0, half], [b, 0, -half], [b, top, -half], [b, top, half]].reverse()); face(m, [[a, 0, half], [b, 0, half], [b, top, half], [a, top, half]].reverse()); face(m, [[b, 0, -half], [a, 0, -half], [a, top, -half], [b, top, -half]].reverse()); face(m, [[a, top, -half], [b, top, -half], [b, top, half], [a, top, half]]); s.add(m, layer, { tint });
}
const LAY = { sew: sewer, gal: gallery, sub: subway, riv: river };
const steps = (L, q) => q === 0 ? L * (L > 5 ? 1.5 : 2) : q === 1 ? L / 2 : 1;
const three = f => () => [0, 1, 2].map(q => { const s = f(q); return q === 2 ? s : s.shade({ rays: q ? 14 : 28, reach: 1.3, dark: .4 }); });

function bores(parts) {
  for (const kind of ['sew', 'gal', 'sub', 'riv']) {
    const lay = LAY[kind], B = BORES[kind], sec = SECTION[kind], J = L => kind === 'gal' ? { joints: along(L, [-L / 2, ...(L > 5 ? [0] : [])]) } : {};
    parts[`tun_${kind}_a`] = three(q => { const s = lay(q, along(8, steps(8, q)), { seed: 3, gone: 5, ...J(8) }); dress[kind](s, q, 8); return s; });
    parts[`tun_${kind}_4`] = three(q => lay(q, along(4, steps(4, q)), { seed: 8, wet: 4, gone: 2, ...J(4) }));
    parts[`tun_${kind}_k`] = three(q => lay(q, round(B.R, kind === 'riv' ? [10, 5, 3][q] : [6, 3, 2][q]), { seed: 5, wet: 4, gone: 1 }));
    // The ring over a joint: the same skin a hand's breadth further in, its ends closed, a proud course at either end.
    parts[`tun_${kind}_r`] = three(q => {
      const own = inset(sec(q), .1), fr = along(4, steps(4, q)), s = new Shape(), base = kind === 'gal' ? CONCRETE : kind === 'sub' ? [.6, .58, .48] : BRICK, layer = kind === 'gal' || kind === 'sub' ? 'concrete' : 'brick';
      s.add(loft(own, fr), layer, { tint: q === 2 ? mul(base, .8) : grime(base, { seed: 12, top: B.h, slime: kind === 'gal' || kind === 'sub' ? .15 : .5 }) });
      for (const z of [-2, 2]) { const f = [{ x: 0, z: Math.min(z, z * .86), yaw: 0, u: 0 }, { x: 0, z: Math.max(z, z * .86), yaw: 0, u: .28 }]; s.add(band(inset(sec(q), -.03), f, kind === 'riv' ? .3 : .19), kind === 'riv' ? 'stone' : layer, { tint: q === 2 ? base : grime(mul(base, .85), { seed: 14, top: B.h, lime: .1 }) }); }
      if (B.bench) benches(s, B.w, B.bench, fr, q, 'stone', mul(STONE, .5), mul(BRICK, .6));
      if (kind === 'sub' && !q) for (const e of [-1, 1]) s.add(box(.12, .1, 4), 'stone', { at: [e * 1.38, 0, 0], tint: mul(STONE, .4) });
      return s;
    });
    if (kind === 'riv') continue;
    parts[`tun_${kind}_b`] = three(q => {
      const zs = q === 0 ? [-4, -3.3, -2.6, -1.9, -1.2, -.6, 0, .6, 1.2, 1.9, 2.6, 3.3, 4] : q === 1 ? [-4, -2, -.6, .6, 2, 4] : [-4, -.6, .6, 4], fr = along(8, zs), S = sec(q), k0 = zs.indexOf(-.6), k1 = zs.indexOf(.6), top = kind === 'sew' ? 1.9 : 1.95;
      // (the niche's head: a point of its own in the section, on its +x side)
      const own = []; S.forEach((p, i) => { own.push(p); const n = S[i + 1]; if (n && p[0] > 0 && p[1] > top && n[1] < top) own.push([lerp(p[0], n[0], (p[1] - top) / (p[1] - n[1])), top]); });
      const cut = own.findIndex(p => p[0] > 0 && Math.abs(p[1] - top) < 1e-6), skip = kind === 'sub' ? (k, i) => i === 99 && k >= k0 && k < k1 || i !== 0 && i < 90 && i >= cut && k >= k0 && k < k1 : (k, i) => i >= cut && k >= k0 && k < k1;
      const s = lay(q, fr, { seed: 6, wet: 5, gone: 3, skip, sec: own, gap: [3.3, 4.7], ...J(8) }), x = kind === 'sew' ? 1.62 : B.w; niche(s, kind === 'sew' ? 1.48 : x - .02, .6, top, kind === 'sew' ? 1.32 : 1.3, kind === 'gal' ? 'concrete' : 'brick', (px, y) => mul(kind === 'gal' ? CONCRETE : BRICK, .5 * (1 - .75 * smooth(x, x + 1.2, px)) * (.7 + .3 * smooth(0, 1, y))));
      s.add(flat(x - .1, x + 1.3, -.6, .6, .045), 'stone', { tint: mul(STONE, .3) });
      if (q < 2) { for (const e of [-1, 1]) s.add(box(.16, top + .1, .14, .01), kind === 'gal' ? 'concrete' : 'stone', { at: [x - .02, 0, e * .66], tint: mul(kind === 'gal' ? CONCRETE : STONE, .75) }); s.add(box(.2, .16, 1.5, .01), kind === 'gal' ? 'concrete' : 'stone', { at: [x - .02, top - .02, 0], tint: mul(kind === 'gal' ? CONCRETE : STONE, .8) }); }
      return s;
    });
    // Rungs up a shaft at its +x wall.
    const over = (name, a, b, h, top) => { parts[name] = three(q => {
      if (q === 2) { const s = lay(2, along(4, 1), { seed: 9 }); return s; }
      const zs = q ? [-2, -h, h, 2] : [-2, -1.4, -.9, -h, 0, h, .9, 1.4, 2], S = cutIn(sec(q), [a, b]), k0 = zs.indexOf(-h), k1 = zs.indexOf(h), inA = (k, i) => k >= k0 && k < k1 && S[i][1] > 1.2 && S[i + 1] && S[i + 1][1] > 1.2 && S[i][0] >= a - 1e-6 && S[i + 1][0] <= b + 1e-6;
      const s = lay(q, along(4, zs), { seed: 9, wet: 4, gone: 1, sec: S, skip: kind === 'sub' ? (k, i) => i > 0 && i < 90 && inA(k, i) : inA, ...J(4) }), base = kind === 'gal' ? CONCRETE : BRICK;
      shaft(s, S, a, b, h, top, kind === 'gal' ? 'concrete' : 'brick', (x, y) => mul(base, 1 - .45 * smooth(2.6, 4, y)));
      return s;
    }); };
    over(`tun_${kind}_l`, B.w - .92, kind === 'sew' ? 1.5 : kind === 'gal' ? .99 : 1.42, .42, 4.5);
    const plain = parts[`tun_${kind}_l`]; parts[`tun_${kind}_l`] = () => { const l = plain(), x = B.w - .1; l.forEach((s, q) => { const t = new Shape(); rungs(t, kind === 'gal' ? .93 : x - .02, 4.4, q); if (q < 2) { t.add(put(cylinder(.36, .03, q ? 8 : 18), { at: [B.w - .5, 4.42, 0], rot: [0, 0, PI] }), 'glass', { tint: [.6, .9, 1.4], glow: .35 }); t.shade({ rays: 10, reach: .5 }); s.join(t); } }); return l; };
    if (kind === 'sew') { over('tun_sew_g', -.46, .46, .46, 4.3); const g = parts.tun_sew_g; parts.tun_sew_g = () => { const l = g(); for (let i = 0; i < 9; i++) l[0].add(box(.92, .06, .035), 'iron', { at: [0, 4.2, -.42 + i * .105], tint: IRON }); for (const s of l.slice(0, 2)) s.add(flat(-.6, .6, -.6, .6, 4.34, false), 'glass', { tint: [.5, .8, 1.3], glow: .22 }); return l; }; }
  }
  // The river's others: outfalls and drift; rungs; a door in its left wall; the ends.
  const bank = (q, zs) => along(8, q === 0 ? zs || 12 : q === 1 ? (zs ? [-4, -1.1, 1.1, 4] : 4) : zs ? [-4, -1.1, 1.1, 4] : 1);
  parts.tun_riv_b = three(q => {
    const s = river(q, bank(q), { seed: 11 }), r = rng(4); if (q === 2) return s;
    for (const [e, z, R, y] of [[-1, 1.2, .5, .7], [1, -2, .32, 1.05]]) { s.add(put(lathe([[R, 0], [R + .09, 0], [R + .09, .5], [R, .5]], q ? 10 : 20), { at: [e * 4.6, y + .1, z], rot: [0, 0, e * PI / 2] }), 'iron', { tint: IRON }); s.add(put(cylinder(R, .02, q ? 10 : 18), { at: [e * 4.45, y + .1, z], rot: [0, 0, e * PI / 2] }), 'glass', { tint: [.12, .12, .12] }); if (!q) { const w = R * 1.1, X = e * 4.1; s.add(sheet((u, v) => { const a = v * 1.5; return [e * (4.12 - Math.sin(a) * .34), y - .25 - (1 - Math.cos(a)) * (y - .3) * 1.02 + (v > .95 ? -.04 : 0), z + (u - .5) * w * (1 + .3 * Math.sin(v * 9 + u * 4)) * (.8 + v * .5)]; }, 5, 9, { width: w, height: 1 }), 'glass', { tint: mul(WATER, 1.3) }); void X; } }
    // What the water brought: timbers against the ledge, a sheet of iron, something in sacking.
    for (let i = 0; i < 7; i++) { const l = r.range(1, 2.6), a = r.range(-.6, .6); s.add(box(.14 + r() * .08, .09, l), 'planks', { at: [-2.5 + r() * .7, .02 + i * .045, 1 + r.range(-1, 1)], rot: [r.range(-.08, .14), a, r.range(-.2, .2)], tint: mul([.5, .44, .36], .7 + r() * .5) }); }
    s.add(sheet((u, v) => [-3.3 + u * 1.4, .12 + Math.sin(u * 14) * .02 + v * .12, 2.6 + v * .9], 12, 1, { width: 1.4, height: .9 }), 'iron', { tint: [.7, .6, .52] }); return s;
  });
  parts.tun_riv_l = three(q => { const S = q === 2 ? SECTION.riv(2) : cutIn(SECTION.riv(q), [3.5, 4.25]), zs = q === 2 ? [-2, 2] : [-2, -1.2, -.42, .42, 1.2, 2], hole = (k, i, side) => side === 'crown' && zs[k] === -.42 && (() => { const c = S.filter(p => p[1] >= 1.59); return c[i][0] >= 3.49 && c[i + 1][0] <= 4.26; })(); const s = river(q, along(4, zs), { seed: 15, ribs: [], sec: S, skip: q === 2 ? null : hole }); if (q < 2) { shaft(s, S, 3.5, 4.25, .42, 5, 'brick', (x, y) => mul(BRICK, 1 - .5 * smooth(3, 4.6, y))); rungs(s, 4.2, 4.9, q); s.add(put(cylinder(.36, .03, q ? 8 : 16), { at: [3.88, 4.94, 0], rot: [0, 0, PI] }), 'glass', { tint: [.6, .9, 1.4], glow: .35 }); } return s; });
  parts.tun_riv_p = three(q => { const zs = q === 0 ? [-4, -3, -2, -1.1, 0, 1.1, 2, 3, 4] : null, s = river(q, bank(q, zs || [0]), { seed: 17, gap: [2.85, 5.15], skip: (k, i, side) => side === 'left' && (q === 0 ? k === 3 || k === 4 : k === 1) }); const m = new Shape(); mouthWall(m, q, 1.25, 1.75, 'stone'); s.join(m, { at: [4.62, 0, 0], rot: [0, -PI / 2, 0] }); s.add(flat(4.4, 5.1, -1.1, 1.1, .055), 'stone', { tint: mul(STONE, .55) }); return s; });
  parts.tun_riv_e = three(q => {
    const s = new Shape(), S = SECTION.riv(Math.min(q, 1)).map(([x, y]) => [x * 1.02, y * 1.01]), out = [...S].reverse(), M = 2.85, hole = [[M - 1.1, -.03], [M - 1.1, 1.65], ...arch(1.1, 1.65, 2.35, q ? 6 : 10).slice(1, -1).map(([x, y]) => [M + x, y]), [M + 1.1, 1.65], [M + 1.1, -.03]], grid = [[-4, -.03], [-4, 1.3], ...arch(2.35, 1.3, 2.7, q ? 6 : 10).slice(1, -1).map(([x, y]) => [-1.65 + x, y]), [.7, 1.3], [.7, -.03]];
    // (one outline: the wall's edge and, cut up from below, the two openings)
    const pts = [...out.slice(0, -1), out[out.length - 1], ...grid, ...hole]; s.add(extrude(pts, .44), 'slate', { tint: grime([1.4, 1.3, 1.1], { seed: 21, slime: .8, top: 4.4, green: .5 }) });
    for (let x = -3.85; x < .7; x += .16) s.add(tube([[x, 0, 0, .024], [x, Math.min(2.72, 1.3 + Math.sqrt(Math.max(0, 1 - ((x + 1.65) / 2.35) ** 2)) * 1.4), 0, .024]], q ? 3 : 6, { cap: false }), 'iron', { tint: IRON });
    s.add(quad(4.8, 2.75), 'glass', { at: [-1.65, 0, -.12], tint: [.1, .12, .12] }); s.add(quad(4.8, 2.75), 'glass', { at: [-1.65, 0, .12 - .3], rot: [0, PI, 0], tint: [.1, .12, .12] });
    if (q < 2) { const m = new Shape(); archRing(m, q, 1.1, 1.65, 2.35, .24, 'stone'); s.join(m, { at: [M, 0, 0] }); s.add(flat(1.75, 3.95, -.25, .25, .055), 'stone', { tint: mul(STONE, .5) }); for (let i = 0; i < (q ? 3 : 9); i++) s.add(box(.12, .1, 1.2 + (i % 3) * .5), 'planks', { at: [-3.4 + i * .45, .02 + (i % 3) * .07, .7], rot: [.1, (i % 5 - 2) * .4, .1], tint: [.4, .36, .3] }); }
    return s;
  });
}
// Things particular to the plain eight metres of a kind.
const dress = {
  sew(s, q) { if (q) return; const r = rng(6); for (let i = 0; i < 10; i++) { const x = r() < .5 ? -1.47 : 1.47, z = r.range(-3.6, 3.6); s.add(box(.05 + r() * .06, .05 + r() * .04, .14 + r() * .1, .008), 'brick', { at: [x * r.range(.72, .97), .04, z], rot: [0, r() * 3, 0], tint: mul(BRICK, .7) }); } for (const z of [-1.3, 2.4]) s.add(put(lathe([[.1, 0], [.14, 0], [.14, .16], [.1, .16]], 10), { at: [z > 0 ? -1.66 : 1.66, .95, z], rot: [0, 0, z > 0 ? -PI / 2 : PI / 2] }), 'stone', { tint: mul(STONE, .7) }); },
  gal(s, q) { if (q === 2) return; s.add(box(.12, .5, .36, .012), 'paint', { at: [1.24, 1.02, -1.4], tint: OLDPAINT }); s.add(tube([[1.25, 1.5, -1.4, .02], [1.25, 1.66, -1.4, .02]], 5), 'iron', { tint: IRON }); if (q) return; s.add(box(.1, .22, .22, .01), 'iron', { at: [-1.25, 1.25, 1.7], tint: IRON }); s.add(put(tube(Array.from({ length: 17 }, (_, i) => [Math.cos(i / 8 * PI) * .15, 0, Math.sin(i / 8 * PI) * .15, .014]), 5, { cap: false }), { at: [.98, 1.98, 2.6], rot: [0, 0, 1.1] }), 'paint', { tint: [.5, .1, .06] }); s.add(cylinder(.03, .16, 6), 'iron', { at: [1.02, 1.96, 2.6], tint: IRON }); },
  sub(s, q) { if (q === 2) return; for (const [e, z] of [[-1, -1.6], [-1, 1.7], [1, 0]]) { s.add(put(box(1.1, .78, .03), { at: [e * 1.485, .54, z], rot: [0, -e * PI / 2, 0] }), 'paint', { tint: [.14, .2, .17] }); s.add(put(quad(1, .68), { at: [e * 1.467, .59, z], rot: [0, -e * PI / 2, 0] }), 'paper', { tint: (x, y) => mul([.5, .46, .36], .6 + .5 * fbm(x * 3, y * 3, z, 4, 2)) }); } },
  riv() {}
};

/* ================================================================ mouths and shut sides */
// The dressed ring round a mouth, on both faces of its wall.
function archRing(s, q, w, y0, y1, d, layer) {
  const r = rng(19), inn = inset([[-w, 0], [-w, .55], [-w, 1.1], ...arch(w, y0, y1, q ? 7 : 11), [w, 1.1], [w, .55], [w, 0]], .014), out = inset(inn, -d - .014);      // (a finger proud of the wall's own edge, all round)
  for (const e of [-1, 1]) for (let i = 0; i + 1 < inn.length; i++) { const z = e * .285, t = mul(STONE, .7 + r() * .35), g = .012, m = mesh(), L = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], a = L(inn[i], inn[i + 1], g), b = L(inn[i + 1], inn[i], g), c = L(out[i + 1], out[i], g), o = L(out[i], out[i + 1], g), Z = (p, zz) => [p[0], p[1], zz]; const f = [Z(o, z), Z(c, z), Z(b, z), Z(a, z)]; face(m, e > 0 ? f.reverse() : f); if (!q) { const f2 = [Z(o, z - e * .05), Z(c, z - e * .05), Z(c, z), Z(o, z)]; face(m, e > 0 ? f2.reverse() : f2); } s.add(m, layer, { tint: (x, y) => mul(t, .55 + .45 * smooth(0, 1, y)) }); }
  const soff = mesh(); for (let i = 0; i + 1 < inn.length; i++) face(soff, [[...inn[i], -.285], [...inn[i + 1], -.285], [...inn[i + 1], .285], [...inn[i], .285]]); s.add(soff, layer, { tint: (x, y) => mul(STONE, .4 + .4 * smooth(0, 1, y)) });
}
function wallWith(s, q, half, h, layer, tint, holes = []) {
  // (its outline with the openings cut up from the foot; a grid of points for the dirt)
  const w = 1.1, inn = [[-w, -.03], [-w, 1.65], ...arch(w, 1.65, 2.35, q ? 7 : 11).slice(1, -1), [w, 1.65], [w, -.03]], pts = [[half, -.03], [half, h], [-half, h], [-half, -.03], ...(holes.length ? inn : [])];
  const m = extrude(pts, TUN.T); s.add(q ? m : splitTo(m, 1), layer, { tint });
}
const splitTo = (m, d) => split1(m, d);
function split1(m, max) { const o = { p: m.p.slice(), n: m.n.slice(), uv: m.uv.slice(), i: m.i.slice() }; for (let g = 0; g < 5; g++) { const mid = new Map(), out = []; let cut = false; const len = (a, b) => Math.hypot(o.p[a * 3] - o.p[b * 3], o.p[a * 3 + 1] - o.p[b * 3 + 1], o.p[a * 3 + 2] - o.p[b * 3 + 2]), half = (a, b) => { const k = [0, 1, 2].map(j => Math.round((o.p[a * 3 + j] + o.p[b * 3 + j]) * 500)).join() + '|' + Math.min(a, b) + ',' + Math.max(a, b); let v = mid.get(k); if (v === undefined) { v = o.p.length / 3; for (const [l, n] of [[o.p, 3], [o.n, 3], [o.uv, 2]]) for (let j = 0; j < n; j++) l.push((l[a * n + j] + l[b * n + j]) / 2); mid.set(k, v); } return v; };
  for (let k = 0; k < o.i.length; k += 3) { let t = [o.i[k], o.i[k + 1], o.i[k + 2]]; const e = [len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])], L = Math.max(...e); if (L <= max) { out.push(...t); continue; } cut = true; const j = e.indexOf(L); t = [t[j], t[(j + 1) % 3], t[(j + 2) % 3]]; const h = half(t[0], t[1]); out.push(t[0], h, t[2], h, t[1], t[2]); } o.i = out; if (!cut) break; } return o; }
function mouthWall(s, q, half, h, layer = 'brick', tint = null) { wallWith(s, q, half, h, layer, tint || grime(layer === 'brick' ? BRICK : STONE, { seed: 23, top: h, slime: .3 }), [1]); if (q < 2) archRing(s, q, 1.1, 1.65, 2.35, .26, 'stone'); }
const sill = s => s.add(flat(-1.1, 1.1, -.3, .3, .056), 'stone', { tint: mul(STONE, .5) });

function doors(parts) {
  const S = TUN.side / 2, H = 3.5, wall = (q, seed = 31, base = BRICK) => grime(base, { seed, top: 3.5, slime: .35 });
  parts.tun_mouth = three(q => { const s = new Shape(); mouthWall(s, q, S, H); sill(s); return s; });
  const side = (q, seed) => { const s = new Shape(); wallWith(s, q, S, H, 'brick', wall(q, seed)); return s; };
  // An arch filled in with other bricks, badly: the joints ooze.
  parts.tun_side_brick = three(q => { const s = side(q, 33), r = rng(8); if (q === 2) return s; archRing(s, q, 1.1, 1.65, 2.35, .24, 'stone'); const m = extrude([[1.1, 0], [1.1, 1.65], ...arch(1.1, 1.65, 2.35, 9).slice(1, -1).reverse(), [-1.1, 1.65], [-1.1, 0]].reverse(), .02); s.add(m, 'brick', { at: [0, 0, .262], scale: 1, tint: (x, y, z) => mul([.8, .78, .74], 1 + fbm(x * 2, y * 2, z, 3, 3) * .4) }); if (!q) for (let i = 0; i < 26; i++) { const a = r.range(-1, 1), y = .1 + Math.floor(r() * 16) * .13; s.add(flip(sheet((u, v) => [a + (u - .5) * r.range(.12, .3), y - v * r.range(.03, .09), .276 + .02 * Math.sin(v * PI)], 2, 1, { double: false })), 'bone', { tint: [.6, .58, .5] }); } return s; });
  // Bars, and behind them nothing one can see the end of. A chain hangs from the lock.
  parts.tun_side_gate = three(q => {
    const s = new Shape(), back = [.05, .055, .06]; wallWith(s, q, S, H, 'brick', wall(q, 35), [1]); if (q < 2) archRing(s, q, 1.1, 1.65, 2.35, .24, 'stone'); s.add(quad(2.3, 2.45), 'glass', { at: [0, 0, -.24], tint: back });
    for (let x = -1; x < 1.05; x += .125) s.add(tube([[x, .15, .06, .016], [x, 1.62 + Math.sqrt(Math.max(0, 1 - (x / 1.1) ** 2)) * .72, .06, .016]], q ? 3 : 6, { cap: false }), 'iron', { tint: IRON });
    if (q) return s; s.add(box(2.16, .09, .05, .006), 'iron', { at: [0, .1, .06], tint: IRON }); s.add(box(.4, .34, .05, .01), 'iron', { at: [.06, .92, .085], tint: mul(IRON, 1.2) }); s.add(box(.13, .17, .07, .01), 'iron', { at: [.1, 1, .12], tint: mul(IRON, 1.5) }); s.add(tube(Array.from({ length: 9 }, (_, i) => [.1 + Math.sin(i * 2) * .015, 1 - i * .07, .14, .014]), 4), 'iron', { tint: IRON }); return s;
  });
  parts.tun_side_pipe = three(q => {
    const s = side(q, 37); if (q === 2) { s.add(put(cylinder(.4, .1, 8), { at: [0, 1.15, .2], rot: [PI / 2, 0, 0] }), 'glass', { tint: [.1, .1, .1] }); return s; }
    s.add(put(lathe([[.42, -.2], [.42, .3], [.53, .3], [.53, .2], [.6, .2], [.6, 0]].reverse(), q ? 10 : 22), { at: [0, 1.15, .25], rot: [PI / 2, 0, 0] }), 'iron', { tint: IRON }); s.add(put(cylinder(.42, .01, q ? 10 : 20), { at: [0, 1.15, .28], rot: [PI / 2, 0, 0] }), 'glass', { tint: [.08, .1, .1] });
    // the water: over the lip and down into a stone trough
    s.add(sheet((u, v) => { const a = Math.min(1, v * 1.1), w = .5 - .14 * Math.sin(a * PI) + .1 * a; return [(u - .5) * w + .02 * Math.sin(v * 17 + u * 6), .82 - .72 * a * a + (u - .5) ** 2 * .25 * (1 - a), .56 + .18 * Math.sqrt(a)]; }, q ? 2 : 6, q ? 4 : 12, { width: .5, height: 1 }), 'paint', { tint: (x, y) => mul([.26, .32, .28], .7 + .5 * smooth(.3, .1, Math.abs(y - .45))), sway: .06 });
    for (const [w, d, x, z] of [[1.5, .16, 0, .78], [.16, .55, -.67, .5], [.16, .55, .67, .5]]) s.add(box(w, .48, d, .02), 'stone', { at: [x, 0, z], tint: (px, y) => mul(STONE, .35 + .5 * smooth(0, .5, y)) }); s.add(flat(-.62, .62, .25, .72, .4), 'glass', { tint: mul(WATER, 1.4) }); s.add(extrude([[-.36, 0], [.36, 0], [.24, .72], [-.2, .7]], .012), 'glass', { at: [0, .1, .262], tint: WATER }); return s;
  });
  parts.tun_side_niche = three(q => {
    const s = new Shape(), half = .75, pts = [[S, -.03], [S, H], [-S, H], [-S, -.03], [-half, -.03], [-half, 1.6], ...arch(half, 1.6, 2, q ? 4 : 8).slice(1, -1), [half, 1.6], [half, -.03]]; s.add(q ? extrude(pts, .5) : split1(extrude(pts, .5), 1), 'brick', { tint: wall(q, 39) });
    const m = mesh(), D = -1.62; face(m, [[-half, 0, D], [half, 0, D], [half, 2.1, D], [-half, 2.1, D]]); face(m, [[-half, 0, -.2], [-half, 0, D], [-half, 2.1, D], [-half, 2.1, -.2]]); face(m, [[half, 0, D], [half, 0, -.2], [half, 2.1, -.2], [half, 2.1, D]]); face(m, [[-half, 2.05, D], [half, 2.05, D], [half, 2.05, -.2], [-half, 2.05, -.2]]); s.add(m, 'brick', { tint: (x, y, z) => mul(BRICK, .5 * (1 - .8 * smooth(-.3, -1.6, z))) }); s.add(flat(-half, half, D, .25, .045), 'stone', { tint: mul(STONE, .35) });
    if (!q) for (const e of [-1, 1]) for (let i = 0; i < 5; i++) s.add(box(.17, .3, .06, .008), 'stone', { at: [e * (half + .1), i * .32, .25], tint: mul(STONE, .55 + (i * 7 % 4) * .1) }); return s;
  });
  // Somebody's front door, painted, its step scrubbed, two milk bottles out. There is light under it.
  parts.tun_side_door = three(q => {
    const s = side(q, 41), green = [.1, .17, .14]; s.add(box(1.12, 2.24, .1, .01), 'paint', { at: [0, .1, .24], tint: [.55, .52, .45] }); s.add(box(.9, 2.04, .06, .006), 'paint', { at: [0, .15, .285], tint: speck(green, 2, .3) }); if (q === 2) return s;
    for (let i = 0; i < 3; i++) s.add(box(.62, .46, .02, .008), 'paint', { at: [0, .3 + i * .6, .315], tint: mul(green, 1.5) }); s.add(box(.3, .09, .02, .005), 'iron', { at: [0, 1.38 - .24, .335], tint: [1.6, 1.25, .5] }); s.add(put(lathe([[0, 0], [.035, .01], [.04, .04], [0, .06]], q ? 6 : 10), { at: [-.36, 1.08, .315], rot: [PI / 2, 0, 0] }), 'iron', { tint: [1.8, 1.4, .6] }); s.add(box(1.3, .14, .42, .015), 'stone', { at: [0, 0, .36], tint: [1.25, 1.2, 1.05] }); s.add(box(1.4, .1, .22, .01), 'stone', { at: [0, 2.36, .3], tint: mul(STONE, .8) }); s.add(box(.6, .025, .3), 'carpet', { at: [0, .14, .4], tint: [.3, .24, .16] });
    if (!q) for (const x of [.4, .49]) { s.add(lathe([[0, 0], [.036, .005], [.036, .13], [.018, .18], [.02, .22], [0, .22]], 9), 'bone', { at: [x, .14, .46], tint: [1.1, 1.1, 1.05] }); } return s;
  });
  parts.tun_door_glow = () => { const s = new Shape(); s.add(quad(.86, .02), 'carpet', { at: [0, .147, .325], tint: [1.6, .95, .4], glow: 1 }); s.add(quad(.26, .02), 'carpet', { at: [0, 1.165, .349], tint: [1.6, .95, .4], glow: 1 }); s.add(flat(-.5, .5, .33, .56, .147), 'carpet', { tint: [.9, .5, .2], glow: .3 }); return [s, s, s]; };
}

/* ================================================================ halls and rooms */
function halls(parts) {
  const ap = TUN.oct, R = a => a / Math.cos(EIGHTH / 2), ring = (a, y) => Array.from({ length: 9 }, (_, i) => { const t = (i + .5) * EIGHTH; return [Math.sin(t) * R(a), y, Math.cos(t) * R(a)]; });
  for (const skin of ['a', 'b']) parts['tun_oct_' + skin] = three(q => {
    const s = new Shape(), brick = skin === 'a', layer = brick ? 'brick' : 'concrete', base = brick ? BRICK : CONCRETE, rise = brick ? [[4.45, 3.2], [4.1, 3.62], [3.3, 3.98], [2.1, 4.2], [.55, 4.3]] : [[4.45, 3.45], [3.9, 3.8], [.9, 3.8], [.9, 4.25]], tint = grime(base, { seed: brick ? 51 : 53, slime: 0, tide: 0, soot: .3, top: 4.3, lime: .3 });
    const rows = q === 2 ? [rise[0], rise[2], rise[rise.length - 1]] : rise;
    for (let k = 0; k + 1 < rows.length; k++) { const a = ring(...rows[k]), b = ring(...rows[k + 1]), m = mesh(); for (let i = 0; i < 8; i++) { const n = q ? 1 : 3; for (let j = 0; j < n; j++) { const L = (p, v, t) => p.map((c, d) => lerp(c, v[d], t)); face(m, [L(a[i], a[i + 1], (j + 1) / n), L(a[i], a[i + 1], j / n), L(b[i], b[i + 1], j / n), L(b[i], b[i + 1], (j + 1) / n)]); } } s.add(m, layer, { tint }); }
    const cap = ring(...rows[rows.length - 1]), top = mesh(); face(top, cap.slice(0, 8).reverse()); s.add(top, brick ? 'stone' : 'iron', { tint: brick ? mul(STONE, .6) : [.3, .28, .26] });
    // Piers in the corners; from each, in brick, a rib to the stone in the crown.
    for (let i = 0; i < 8; i++) { const a = (i + .5) * EIGHTH, r = R(ap) - .08; s.add(put(box(.42, 3.3, .34, q ? 0 : .02), { at: [Math.sin(a) * r, 0, Math.cos(a) * r], rot: [0, a, 0] }), layer, { tint: grime(mul(base, .9), { seed: i + 3, top: 4 }) }); if (q === 2) continue; s.add(put(box(.56, .16, .46, .02), { at: [Math.sin(a) * r, 3.12, Math.cos(a) * r], rot: [0, a, 0] }), 'stone', { tint: mul(STONE, .8) }); if (brick) { const pts = rise.map(([v, y]) => [Math.sin(a) * R(v) * .985, y - .02, Math.cos(a) * R(v) * .985, .13]); s.add(tube(pts, q ? 4 : 6, { cap: false }), 'stone', { tint: speck(mul(STONE, .8), i, .4) }); } }
    // The floor: flags round a black pool.
    const inner = brick ? 1.5 : .9, a = ring(4.95, .05), b = ring(inner, .035), c = ring(inner, -.05), m = mesh(), e = mesh(); for (let i = 0; i < 8; i++) { const n = q ? 1 : 4, L = (p, v, t) => p.map((w, d) => lerp(w, v[d], t)); for (let j = 0; j < n; j++) for (let k = 0; k < (q ? 1 : 3); k++) { const K = q ? 1 : 3, u = (x, y) => L(L(a[i], a[i + 1], x), L(b[i], b[i + 1], x), y); face(m, [u(j / n, k / K), u((j + 1) / n, k / K), u((j + 1) / n, (k + 1) / K), u(j / n, (k + 1) / K)], [0, 0, 1]); } face(e, [b[i + 1], b[i], c[i], c[i + 1]].reverse()); }
    s.add(m, brick ? 'stone' : 'slate', { tint: (x, y, z) => mul(brick ? STONE : [1.3, 1.35, 1.25], .5 + .35 * fbm(x * .8, 0, z * .8, 61, 3) + .12 * smooth(1.5, 4, Math.hypot(x, z))) }); s.add(e, 'stone', { tint: mul(STONE, .3) });
    if (!brick && q < 2) { s.add(cylinder(.9, .05, q ? 10 : 20, { caps: false }), 'iron', { at: [0, 4.2, 0], tint: IRON }); for (const x of [-.55, -.2, .2, .55]) s.add(box(.06, .08, 1.6), 'iron', { at: [x, 4.1, 0], tint: IRON }); }
    return s;
  });

  /* ---------- cellars ---------- */
  parts.tun_cel_bay = three(q => {
    const s = new Shape(), W = [1.3, 1.24, 1.12]; const lane = arch(.96, 2.5, 2.66, q === 2 ? 2 : 6);
    for (const x of [-1, 1]) s.add(put(loft(lane, along(4.06, q ? 1 : 4)), { at: [x, 0, 0] }), 'brick', { tint: (px, y, z) => mul(W, (.62 + .25 * fbm(px, y, z, 5, 3)) * (1 - .3 * smooth(.6, 1, Math.abs(px - x)))) });
    for (const x of [-2, 0, 2]) { s.add(box(.16, .025, 4.06), 'iron', { at: [x, 2.475, 0], tint: IRON }); if (q < 2) for (const e of [-1, 1]) s.add(put(quad(4.06, .1), { at: [x + e * .02, 2.5, 0], rot: [0, e * PI / 2, 0] }), 'iron', { tint: mul(IRON, .8) }); }
    return s;
  });
  const CW = [1.25, 1.18, 1.02], lime = (seed, base = CW) => (x, y, z) => { const n = fbm(x * 1.1, y * 1.1, z + seed, seed, 4), peel = smooth(.08, .2, n + (y < .7 ? (.7 - y) * .5 : 0)), k = 1 - .45 * (1 - smooth(.05, .8, y + n * .4)); return mul(mix(base, mul(BRICK, .75), peel), k); };
  // Three skins: limewashed brick; plaster in two paints, a line between them at the height of a hand; glazed tiles to the
  // shoulder with a dark course on top. (The lower half is a skin of its own, a hair in front: its edge is a true line.)
  const damp = (seed, base, under) => (x, y, z) => { const n = fbm(x * 1.3, y * 1.1, z + seed, seed, 4), k = 1 - .5 * (1 - smooth(.02, .7, y + n * .5)); return mul(mix(base, under, smooth(.14, .2, n + (y < .5 ? (.5 - y) * .4 : 0) + smooth(2, 2.6, y) * .08)), k); };
  const field = (x0, x1, y0, y1, z, q, f = 3) => { const m = mesh(), nx = q ? 1 : Math.ceil((x1 - x0) * f), ny = q ? 1 : Math.ceil((y1 - y0) * f); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const a = lerp(x0, x1, i / nx), b = lerp(x0, x1, (i + 1) / nx), c = lerp(y0, y1, j / ny), d = lerp(y0, y1, (j + 1) / ny); face(m, [[a, c, z], [b, c, z], [b, d, z], [a, d, z]]); } return m; };
  const SKIN = {
    '': (s, q, seed, port) => port ? mouthWall(s, q, 2, 3.5, 'brick', lime(seed)) : wallWith(s, q, 2, 3.5, 'brick', lime(seed)),
    _p: (s, q, seed, port) => {
      const t = damp(seed, [.86, .78, .56], [.42, .3, .22]); if (port) mouthWall(s, q, 2, 3.5, 'render', t); else wallWith(s, q, 2, 3.5, 'render', t);
      for (const [a, b] of port ? [[-2, -1.37], [1.37, 2]] : [[-2, 2]]) { s.add(field(a, b, 0, 1.25, .254, q), 'paint', { tint: damp(seed + 3, [.13, .22, .17], [.4, .33, .25]) }); s.add(field(a, b, 1.25, 1.29, .256, 1), 'paint', { tint: [.42, .1, .07] }); }
    },
    _t: (s, q, seed, port) => {
      const t = damp(seed, [.8, .84, .76], [.4, .4, .34]); if (port) mouthWall(s, q, 2, 3.5, 'render', t); else wallWith(s, q, 2, 3.5, 'render', t);
      for (const [a, b] of port ? [[-2, -1.37], [1.37, 2]] : [[-2, 2]]) { s.add(field(a, b, 0, 1.68, .262, q), 'lino', { tint: grime([.86, .92, .84], { seed, slime: .1, tide: .4, lime: 0, soot: 0, top: 9, green: .4 }) }); s.add(field(a, b, 1.44, 1.56, .264, 1), 'lino', { tint: [.1, .22, .18] }); s.add(put(box(b - a, .035, .035, .006), { at: [(a + b) / 2, 1.68, .26] }), 'lino', { tint: [.1, .22, .18] }); }
    }
  };
  const skinned = (name, seed, dress, port) => { for (const k in SKIN) parts[name + k] = three(q => { const s = new Shape(); SKIN[k](s, q, seed, port); return dress ? dress(s, q) : s; }); };
  skinned('tun_cel_a', 71, (s, q) => { if (!q) { s.add(pipe(along(4, 6).map(f => ({ ...f, x: f.z, z: 0, yaw: PI / 2 })), -.36, 2.28, .07, 8), 'iron', { tint: IRON }); for (const x of [-1.2, 1]) s.add(box(.05, .2, .16), 'iron', { at: [x, 2.18, .32], tint: IRON }); s.add(box(4, .12, .03), 'paint', { at: [0, 0, .272], tint: [.12, .12, .12] }); } return s; });
  // Shelves of what a town puts by: jars, tins, ledgers.
  skinned('tun_cel_b', 73, (s, q) => {
    const r = rng(12), wood = [.5, .42, .34]; for (const y of [.12, .62, 1.12, 1.62]) s.add(box(2.6, .035, .4), 'planks', { at: [0, y, .46], tint: wood }); for (const x of [-1.28, -.43, .43, 1.28]) s.add(box(.05, 1.655, .4), 'planks', { at: [x, 0, .46], tint: mul(wood, .8) }); if (q === 2) return s;
    for (const y of [.155, .655, 1.155]) for (let x = -1.2; x < 1.2;) { const w = r.range(.07, .2), h = r.range(.14, .36), kind = r(); if (kind < .3) { x += w; continue; } if (kind < .62) s.add(cylinder(w / 2, h, q ? 5 : 8), 'glass', { at: [x + w / 2, y, .44 + r() * .08], tint: r.pick([[2.4, 2.2, 1], [1.2, 2.2, 1.2], [3, 1.5, .6]]) }); else if (kind < .82) s.add(box(w * 1.5, h * .7, .26), 'cloth', { at: [x + w * .8, y, .45], rot: [0, r.range(-.1, .1), 0], tint: mul([.6, .5, .36], .6 + r() * .5) }); else for (let k = 0; k < 4; k++) s.add(box(.035, h, .22), 'paper', { at: [x + k * .042, y, .45], rot: [0, 0, r.range(-.06, .06)], tint: r.pick([[.35, .1, .07], [.14, .2, .16], [.4, .33, .2]]) }); x += w * 1.6 + .02; }
    return s;
  });
  skinned('tun_cel_c', 77, (s, q) => { if (q === 2) return s; for (const x of [-1.1, -.3, .5, 1.3]) s.add(tube([[x, 1.75, .25, .012], [x, 1.76, .33, .012], [x, 1.7, .36, .012], [x, 1.74, .39, .01]], 5), 'iron', { tint: IRON }); s.add(box(3.4, .1, .03), 'planks', { at: [.1, 1.72, .26], tint: [.4, .34, .28] }); if (!q) { s.add(sheet((u, v) => [.5 + (u - .5) * (.3 + .2 * v), 1.7 - v * 1.05, .33 + .05 * Math.sin(u * 9) * v], 8, 6, { width: .5, height: 1 }), 'cloth', { tint: [.34, .32, .28], sway: (x, y) => .12 * (1.7 - y) }); s.add(tube([[-1.1, 1.7, .36, .02], [-1.12, 1.3, .36, .02], [-1.05, 1.1, .37, .02], [-1.02, 1.35, .36, .02], [-1.08, 1.7, .36, .02]], 5), 'cloth', { tint: [.5, .42, .3] }); } return s; });
  skinned('tun_cel_port', 79, s => { sill(s); return s; }, true);
  for (const [k, layer, t] of [['', 'brick', lime(81)], ['_p', 'render', damp(81, [.6, .56, .42], [.42, .3, .22])], ['_t', 'lino', grime([.8, .86, .78], { seed: 82, slime: .1, lime: 0, top: 9 })]]) parts['tun_cel_corner' + k] = three(() => { const s = new Shape(); s.add(split1(box(.6, 3.5, .6), 1.2), layer, { tint: t }); return s; });
  parts.tun_cel_post = three(q => { const s = new Shape(); s.add(q === 2 ? cylinder(.12, 2.5, 5, { caps: false }) : lathe([[.2, 0], [.2, .06], [.12, .12], [.1, .2], [.095, 2.15], [.11, 2.2], [.17, 2.36], [.17, 2.5]], q ? 8 : 16), 'iron', { tint: speck([.44, .46, .42], 3, .4) }); return s; });

  /* ---------- the reservoir ---------- */
  const half = 2.15, spring = 3.3, crown = 4.45, vault = q => arch(half, spring, crown, [10, 6, 4][q]), sideways = (m, x = 0) => put(m, { at: [x, 0, 0], rot: [0, PI / 2, 0] }), arcade = q => arch(2.1, 1.75, 3, [12, 7, 4][q]);
  const wetBrick = (seed, k = 1) => grime(mul(BRICK, k), { seed, slime: .9, tide: 1, lime: .75, soot: .25, top: 4.5, green: .35 });
  parts.tun_vlt_bay = three(q => { const s = new Shape(), f = along(5.04, [5, 3, 1][q]); s.add(sideways(loft([[-2.5, spring], ...vault(q), [2.5, spring]].slice(1, -1), f, { rough: q ? 0 : .03, seed: 4 })), 'brick', { tint: q === 2 ? mul(BRICK, .8) : wetBrick(91) }); if (!q) { const r = rng(5), c = vault(0); for (let i = 0; i < 5; i++) { const t = r.range(.15, .85), k = Math.floor(t * (c.length - 1)), x = r.range(-2.2, 2.2), l = r.range(.08, .3); s.add(lathe([[.02, 0], [.004, -l]].reverse(), 5), 'bone', { at: [x, c[k][1] + .02, -c[k][0]], tint: [1.1, 1.05, .9] }); } } return s; });
  // The wall over an arch: spandrels either side, the soffit, a ring of headers.
  const spandrel = (s, q, zs, thick, seed) => { const c = arcade(q), top = spring + .06, pts = [[2.52, 1.75], [2.52, top], [-2.52, top], [-2.52, 1.75], ...c.map(p => p)]; const m = extrude(pts, thick); s.add(q ? m : split1(m, 1), 'brick', { at: [0, 0, zs], tint: wetBrick(seed) }); if (q < 2) { const r = rng(seed), d = .22, o = inset(c, -d); for (const e of thick > .5 ? [-1, 1] : [1]) for (let i = 0; i + 1 < c.length; i++) for (let k = 0; k < (q ? 1 : 2); k++) { const n = q ? 1 : 2, L = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)], g = .06, a = L(c[i], c[i + 1], (k + g) / n), b = L(c[i], c[i + 1], (k + 1 - g) / n), p = L(o[i], o[i + 1], (k + 1 - g) / n), w = L(o[i], o[i + 1], (k + g) / n), z = zs + e * (thick / 2 + .012), f = [[...w, z], [...p, z], [...b, z], [...a, z]], mm = mesh(); face(mm, e > 0 ? f.reverse() : f); s.add(mm, 'brick', { tint: mul([1.3, .8, .62], .6 + r() * .5) }); } } };
  parts.tun_vlt_arch = three(q => { const s = new Shape(); spandrel(s, q, 0, .7, 93); return s; });
  parts.tun_vlt_pier = three(q => { const s = new Shape(), t = wetBrick(95, .95); if (q === 2) { s.add(box(.8, 1.8, .8), 'brick', { tint: t }); return s; } s.add(box(.94, .34, .94, .03), 'stone', { tint: mul(STONE, .3) }); s.add(box(.8, 1.3, .8, .02), 'brick', { at: [0, .3, 0], tint: (x, y, z) => t(x, y, z) }); s.add(box(.92, .16, .92, .03), 'stone', { at: [0, 1.6, 0], tint: speck(mul(STONE, .8), 3, .4) }); return s; });
  const backWall = (s, q, h, seed, open) => { if (open) mouthWall(s, q, 2.5, h, 'brick', wetBrick(seed)); else { const m = extrude([[2.52, -.03], [2.52, h], [-2.52, h], [-2.52, -.03]], TUN.T); s.add(q ? m : split1(m, 1.1), 'brick', { tint: wetBrick(seed) }); } if (open) sill(s); };
  parts.tun_vlt_long = three(q => { const s = new Shape(); backWall(s, q, 3.4, 97, false); spandrel(s, q, .42, .36, 98); for (const x of [-2.3, 2.3]) s.add(box(.42, 1.8, .36), 'brick', { at: [x, 0, .42], tint: wetBrick(99) }); return s; });
  parts.tun_vlt_door = three(q => { const s = new Shape(); backWall(s, q, 3.4, 97, true); spandrel(s, q, .42, .36, 98); for (const x of [-2.3, 2.3]) s.add(box(.42, 1.8, .36), 'brick', { at: [x, 0, .42], tint: wetBrick(99) }); return s; });
  parts.tun_vlt_end = three(q => { const s = new Shape(); backWall(s, q, 4.6, 101, false); if (q < 2) s.add(box(5, .1, .1), 'stone', { at: [0, 3.2, .28], tint: mul(STONE, .7) }); return s; });
  parts.tun_vlt_port = three(q => { const s = new Shape(); backWall(s, q, 4.6, 101, true); return s; });

  /* ---------- the shelter ---------- */
  const shell = q => [[-3.5, -.03], [-3.5, 1], [-3.5, 1.9], ...arch(3.5, 1.9, 2.6, [12, 8, 4][q]).slice(1, -1), [3.5, 1.9], [3.5, 1], [3.5, -.03]], WHITE = [1.05, 1.02, .9];
  const shelter = (q, open) => {
    const s = new Shape(), sec = shell(q), low = 2, zs = q === 0 ? (open ? [-4, -3, -2, -1.1, 1.1, 2, 3, 4] : [-4, -3, -2, -1, 0, 1, 2, 3, 4]) : [-4, -1.1, 1.1, 4], n = sec.length;
    s.add(loft(sec.slice(0, low + 1), along(8, zs)), 'brick', { tint: lime(111, WHITE) }); s.add(loft(sec.slice(n - low - 1), along(8, zs), { skip: open ? k => zs[k] === -1.1 : null }), 'brick', { tint: lime(113, WHITE) });
    const crownS = sec.slice(low, n - low), waves = q === 0 ? 56 : q === 1 ? 8 : 1, m = loft(crownS, along(8, waves), { hard: 60 }); if (!q) { const rows = crownS.length; void rows; for (let v = 0; v < m.p.length; v += 3) { const z = m.p[v + 2], edge = smooth(4, 3.9, Math.abs(z)); m.p[v + 1] += .022 * Math.cos(z * 2 * PI / .286) * edge; } }
    s.add(q ? m : normals(m, 60), 'paint', { tint: (x, y, z) => { const rust = smooth(.1, .42, fbm(x * .9, y, z * .6, 7, 4) + .1 * noise(x * 6, 0, z * 6, 3)); return mul(mix([.74, .76, .66], [.34, .16, .08], rust), .86 + .14 * Math.cos(z * 2 * PI / .286)); } });
    if (q < 2) for (const z of [-3, -1, 1, 3]) s.add(band(crownS, [{ x: 0, z: z - .05, yaw: 0, u: 0 }, { x: 0, z: z + .05, yaw: 0, u: .1 }], .11), 'iron', { tint: mul(IRON, 1.1) });
    // A band of paint at the height of a hand: one follows it in the dark. A plank walk down the middle, over the water.
    for (const e of [-1, 1]) if (!(open && e > 0)) s.add(put(quad(8, .09), { at: [e * 3.488, 1.2, 0], rot: [0, -e * PI / 2, 0] }), 'paint', { tint: [.5, .09, .06] });
    const r = rng(9); for (let i = 0; i < (q === 0 ? 26 : q === 1 ? 7 : 1); i++) { const N = q === 0 ? 26 : q === 1 ? 7 : 1, L = 8 / N, gone = !q && r() < .16; if (!gone) s.add(box(1.05, .03, L * .86), 'planks', { at: [r.range(-.03, .03), .04, -4 + (i + .5) * L], rot: [0, r.range(-.04, .04), 0], tint: mul([.62, .54, .42], .7 + r() * .4) }); }
    return s;
  };
  parts.tun_shl_a = three(q => shelter(q, false)); parts.tun_shl_p = three(q => { const s = shelter(q, true), m = new Shape(); mouthWall(m, q, 1.35, 2.75, 'brick', lime(115, WHITE)); s.join(m, { at: [3.62, 0, 0], rot: [0, -PI / 2, 0] }); s.add(flat(3.4, 4.1, -1.1, 1.1, .056), 'stone', { tint: mul(STONE, .5) }); return s; });
  parts.tun_shl_end = three(q => { const s = new Shape(); mouthWall(s, q, 3.8, 3.4, 'brick', lime(117, WHITE)); sill(s); return s; }); parts.tun_shl_shut = three(q => { const s = new Shape(); wallWith(s, q, 3.8, 3.4, 'brick', lime(119, WHITE)); return s; });
  parts.tun_shl_wall = three(q => { const s = new Shape(), m = box(4.2, 2.6, .4, .02); s.add(q ? m : split1(m, 1), 'brick', { tint: lime(121, WHITE) }); for (const e of [-1, 1]) s.add(put(quad(4.2, .09), { at: [0, 1.2, e * .206], rot: [0, e > 0 ? 0 : PI, 0] }), 'paint', { tint: [.5, .09, .06] }); return s; });

  /* ---------- the dead platform ---------- */
  const tube2 = q => [[-4.1, -.03], ...arch(4.1, 1.9, 4.4, [14, 9, 5][q]), [4.1, -.03]];
  for (const v of ['a', 'b', 'c']) parts['tun_pla_' + v] = three(q => {
    const s = new Shape(), f = along(8, [8, 4, 1][q]), sec = tube2(q), crownS = sec.slice(1, -1), seed = 130 + v.charCodeAt(0), tile = grime(CREAM, { seed, slime: .1, tide: 0, lime: 0, soot: .1, top: 4.4, green: .25 });
    s.add(loft(crownS, f, { us: .75, rough: q ? 0 : .02, seed }), 'render', { tint: q === 2 ? [.75, .74, .62] : grime([1, .98, .84], { seed, slime: 0, tide: 0, soot: .5, top: 4.4, lime: .1, green: .3 }) });
    // Track side: sooted brick to the spring. Platform side: tiles in bands, frames for posters.
    s.add(loft([[-4.1, -.03], [-4.1, .9], [-4.1, 1.9]], f), 'brick', { tint: grime(mul(BRICK, .85), { seed, slime: .4, top: 3 }) });
    const right = (y0, y1, x, layer, tint) => s.add(loft([[x, y1], [x, y0]], f), layer, { tint }); right(.95, 2.3, 4.1, 'lino', q === 2 ? mul(CREAM, .8) : tile); right(2.05, 2.3, 4.07, 'lino', speck(OXBLOOD, seed, .3)); right(.95, 1.12, 4.07, 'lino', mul(OXBLOOD, .8));
    s.add(loft([[.8, -.05], [.8, .95]], f), 'brick', { tint: (x, y, z) => mul(BRICK, .28 + .4 * smooth(.1, .9, y) + .1 * noise(z, y, 1, 3)) }); s.add(beam(f, .62, 1.05, .87, .965), 'stone', { tint: speck([1.2, 1.18, 1.05], seed, .3) }); s.add(flat(1.05, 4.1, -4, 4, .955), 'slate', { tint: (x, y, z) => mul([.9, .9, .85], .75) });
    s.add(flat(1.07, 1.17, -4, 4, .962), 'paint', { tint: [.8, .78, .7] });
    // The rails, still there, and the sleepers under the water's skin.
    for (const x of [-2.37, -.93]) { s.add(beam(f, x - .035, x + .035, .08, .16), 'iron', { tint: mul(IRON, 1.2) }); if (q < 2) s.add(beam(f, x - .07, x + .07, 0, .03), 'iron', { tint: mul(IRON, .7) }); } if (q < 2) for (let z = -3.6; z < 4; z += .8) s.add(box(2.5, .07, .24, .01), 'planks', { at: [-1.65, -.02, z], tint: mul([.36, .32, .27], 1 + .3 * noise(z * 3, 0, 0, 5)) });
    if (q === 2) return s;
    for (const z of v === 'b' ? [-3, 3] : [-2.6, 0, 2.6]) { s.add(put(box(1.5, 1, .04), { at: [4.08, 1.1, z], rot: [0, -PI / 2, 0] }), 'paint', { tint: [.13, .18, .16] }); s.add(put(quad(1.36, .86), { at: [4.055, 1.17, z], rot: [0, -PI / 2, 0] }), 'paper', { tint: (x, y, pz) => mul([.6, .55, .44], .5 + .5 * fbm(pz * 2, y * 3, z, 9, 3)) }); }
    if (v === 'b') { s.add(box(1, 1.95, 2.8, .02), 'planks', { at: [3.5, .95, 0], tint: OLDPAINT }); s.add(box(1.2, .1, 3, .02), 'paint', { at: [3.45, 2.86, 0], tint: [.42, .1, .07] }); s.add(put(quad(1.7, .8), { at: [2.985, 1.85, .3], rot: [0, -PI / 2, 0] }), 'glass', { tint: [.6, .6, .6] }); for (const z of [-.5, .3, 1.1]) s.add(box(.05, .8, .05), 'paint', { at: [2.98, 1.85, z], tint: [.4, .38, .3] }); s.add(box(.35, .05, 2.4), 'planks', { at: [2.9, 1.78, .1], tint: [.4, .34, .27] }); }
    if (v === 'c') for (const z of [-3.9, 3.9]) s.add(band(sec, [{ x: 0, z: z - .1, yaw: 0, u: 0 }, { x: 0, z: z + .1, yaw: 0, u: .2 }], .16), 'stone', { tint: mul(STONE, .7) });
    return s;
  });
  parts.tun_pla_end = three(q => { const s = new Shape(), M = -1.7, out = tube2(Math.min(q, 1)).map(([x, y]) => [x * 1.02, y * 1.01]).reverse(), hole = [[M - 1.1, -.03], [M - 1.1, 1.65], ...arch(1.1, 1.65, 2.35, 9).slice(1, -1).map(([x, y]) => [M + x, y]), [M + 1.1, 1.65], [M + 1.1, -.03]], m = extrude([...out, ...hole], .46); s.add(q ? m : split1(m, 1.1), 'brick', { tint: grime([1, .95, .86], { seed: 141, top: 4.4, slime: .3 }) }); if (q < 2) { const a = new Shape(); archRing(a, q, 1.1, 1.65, 2.35, .2, 'brick'); s.join(a, { at: [M, 0, 0] }); } s.add(flat(M - 1.1, M + 1.1, -.3, .3, .056), 'stone', { tint: mul(STONE, .4) }); return s; });
}

/* ================================================================ lamps, and what is left */
const wood = [.52, .44, .36], ink = [.1, .1, .11];
function things(parts) {
  const soft = (f, o = {}) => () => { const l = [0, 1, 2].map(q => f(q)); return l.map((s, q) => q === 2 ? s : s.shade({ rays: q ? 12 : 28, reach: .8, dark: .36, ...o })); };
  // A bulkhead lamp: an iron dish, a dome of thick glass, a cage of hoops that all run one way.
  const dome = (r0, d, n) => put(lathe([[0, d], [r0 * .55, d * .86], [r0 * .88, d * .5], [r0, 0]].reverse(), n), { rot: [PI / 2, 0, 0], scale: [1, 1.35, 1] });
  parts.tun_lamp = () => [0, 1, 2].map(q => { const s = new Shape(), n = [14, 10, 8][q]; s.add(put(lathe([[.15, 0], [.15, .05], [.125, .06]], n), { at: [0, .21, 0], rot: [PI / 2, 0, 0], scale: [1, 1.35, 1] }), 'iron', { tint: OLDPAINT.map(v => v * 1.6) }); s.add(put(dome(.115, .1, n), { at: [0, .21, .05] }), 'glass', { tint: [1.6, 1.7, 1.6] }); if (q === 0) for (const x of [-.06, 0, .06]) s.add(tube(Array.from({ length: 7 }, (_, i) => { const a = (i / 6 - .5) * PI; return [x, .21 + Math.sin(a) * .185, .05 + Math.cos(a) * .135, .007]; }), 4), 'iron', { tint: IRON }); if (q < 2) s.add(tube([[0, .4, .03, .013], [0, .62, .03, .013]], 5), 'iron', { tint: IRON }); return s; });
  for (const [c, t] of [['green', [.5, 1.5, .8]], ['rust', [2, .72, .16]], ['blue', [.6, 1.1, 2.2]]]) parts['tun_glow_' + c] = () => [0, 1, 2].map(q => { const s = new Shape(); s.add(put(dome(.129, .116, [14, 10, 8][q]), { at: [0, .21, .05] }), 'bone', { tint: t, glow: 1 }); return s; });
  parts.tun_moon = () => [0, 1, 2].map(q => { const s = new Shape(), r = rng(3); for (let i = 0; i < 8; i++) s.add(flat(-.46, .46, -.4 + i * .105 + .02, -.4 + i * .105 + .085, 4.19, false), 'bone', { tint: [.5, .75, 1.15], glow: .55 }); if (!q) for (let i = 0; i < 34; i++) { const x = r.range(-.44, .44), z = r.range(-.4, .4), y = r.range(.1, 3.6), l = r.range(.03, .13), m = mesh(), a = r() * 3, c = Math.cos(a) * .0022, d = Math.sin(a) * .0022; face(m, [[x - c, y, z - d], [x + c, y, z + d], [x + c, y + l, z + d], [x - c, y + l, z - d]]); face(m, [[x + c, y, z + d], [x - c, y, z - d], [x - c, y + l, z - d], [x + c, y + l, z + d]]); s.add(m, 'bone', { tint: [.3, .42, .6], glow: .1 }); } return s; });
  // A lit window lying in the water, upside down, long as reflections are. Overhead there is only brick.
  parts.tun_window = () => [0, 1, 2].map(q => { const s = new Shape(), r = rng(77), side = (z, e) => e * (.55 + .022 * Math.sin(z * 11 + e) + .014 * Math.sin(z * 29 + e * 2)); for (let i = 0; i < 3; i++) { const z0 = -1.1 + i * .74, z1 = z0 + .68, N = q ? 4 : 12; for (let k = 0; k < N; k++) {
    // (three whole panes, only their edges and their light broken by the water: bands with gaps between them read as the slats of a blind)
    const a = lerp(z0, z1, k / N), b = lerp(z0, z1, (k + 1) / N), m = mesh(); face(m, [[side(b, -1), .02, b], [side(b, 1), .02, b], [side(a, 1), .02, a], [side(a, -1), .02, a]]); s.add(m, 'bone', { tint: mul([1.1, .56, .18], .86 + .12 * Math.sin((a + i) * 17) + r.range(-.05, .05)), glow: .13 + .05 * i, sway: .1 });
  } } const body = [[-.24, -.2], [.24, -.2], [.27, .34], [.13, .47], [.13, .7], [.07, .8], [-.07, .8], [-.13, .7], [-.13, .47], [-.27, .34]]; const m = mesh(); face(m, body.map(([x, z]) => [x + .12, .03, -.75 + z * 1.35]).reverse()); s.add(m, 'glass', { tint: [.1, .1, .1], sway: .1 }); return s; });

  parts.tun_fuse = soft(q => {
    const s = new Shape(); s.add(box(.44, .62, .16, .012), 'paint', { at: [0, 1.1, .08], tint: speck([.24, .3, .27], 3, .4, 5) }); if (q === 2) return s; s.add(box(.38, .54, .01), 'iron', { at: [0, 1.14, .156], tint: [.18, .17, .16] });
    for (let i = 0; i < 3; i++) { s.add(box(.075, .3, .05, .008), 'bone', { at: [-.12 + i * .12, 1.3, .17], tint: [1.15, 1.12, 1] }); for (const y of [1.27, 1.62]) s.add(box(.05, .035, .06), 'iron', { at: [-.12 + i * .12, y, .17], tint: [1.7, 1.2, .5] }); }
    s.add(put(box(.44, .62, .018, .004), { at: [.22, 0, 0] }), 'paint', { at: [.22, 1.1, .16], rot: [0, -1.9, 0], tint: speck([.24, .3, .27], 4, .4, 5) }); for (const x of [-.1, 0, .1]) s.add(tube([[x, 1.7, .06, .016], [x, 1.95, .05, .016], [x * .4, 2.42, .04, .016]], 5), 'iron', { tint: IRON }); s.add(box(.2, .1, .02), 'paint', { at: [0, 1.17, .17], tint: [.62, .5, .1] }); return s;
  });
  parts.tun_steps = soft(q => { const s = new Shape(), N = 9; for (let i = 0; i < N; i++) s.add(box(1.36, .2 * (i + 1), .27, q ? 0 : .012), 'stone', { at: [0, 0, 1.1 - i * .27], tint: (x, y, z) => mul(STONE, .55 + .3 * fbm(x * 2, y * 2, z * 2, i, 2) - (Math.abs(x) < .3 ? .1 : 0)) }); s.add(box(1.4, .06, 1, .01), 'planks', { at: [0, 2.44, -.9], rot: [.06, 0, 0], tint: wood }); s.add(box(1.2, .012, .02), 'bone', { at: [0, 2.4, -.36], tint: [.6, .9, 1.4], glow: .5 }); if (q < 2) for (const e of [-1, 1]) s.add(tube([[e * .62, .9, 1.2, .02], [e * .62, 2.5, -.7, .02]], 5), 'iron', { tint: IRON }); return s; });

  for (const v of ['tun_bunk', 'tun_bunk_b']) parts[v] = soft(q => {
    const s = new Shape(), r = rng(v.length), full = v.endsWith('_b'); for (const x of [-.95, .95]) for (const z of [-.36, .36]) s.add(box(.06, 1.95, .06), 'planks', { at: [x, 0, z], tint: wood });
    [.3, .95, 1.6].forEach((y, i) => {
      s.add(box(1.9, .05, .74), 'planks', { at: [0, y, 0], tint: mul(wood, .8) }); if (q === 2) return; if (i !== 2 || full) s.add(box(1.8, .08, .68, .03), 'cloth', { at: [0, y + .05, 0], rot: [0, 0, r.range(-.01, .01)], tint: mul([.52, .5, .42], .6 + r() * .4) });
      const body = full && i === 1; if (body || r() < .6) s.add(sheet((u, w) => { const x = lerp(-.88, body ? .6 : .2, u), a = (w - .5) * 2, lump = body ? .2 * Math.exp(-((u - .8) ** 2) * 18) + .16 * Math.sqrt(Math.max(0, 1 - ((u - .45) / .55) ** 2)) + .07 * Math.exp(-((u - .05) ** 2) * 60) : .05 + .03 * noise(u * 5, w * 5, i, 3); return [x, y + .13 + lump * Math.max(0, 1 - a * a) + .012 * noise(u * 14, w * 9, 1, 5) - (Math.abs(a) > .92 ? .12 : 0), a * .37]; }, q ? 6 : 16, q ? 4 : 10, { width: 1.5, height: .8 }), 'cloth', { tint: (x, py, z) => mul(i % 2 ? [.3, .32, .3] : [.36, .27, .2], Math.sin(x * 22) > .7 ? 1.5 : 1) });
    }); if (full && !q) { const foot = [.72, 1.12, .1]; for (const z of [.02, .17]) s.add(put(lathe([[0, 0], [.035, .02], [.045, .1], [.04, .16], [0, .18]], 7), { at: [foot[0] - .06, foot[1] - .03, z - .1], rot: [0, 0, -.15] }), 'bone', { tint: [.7, .62, .54] }); } return s;
  });
  parts.tun_bench = soft(q => { const s = new Shape(); for (const z of [-.1, .1]) s.add(box(2.3, .04, .17, .006), 'planks', { at: [0, .43, z], tint: wood }); for (const x of [-.95, .95]) s.add(box(.07, .43, .32), 'planks', { at: [x, 0, 0], tint: mul(wood, .8) }); return s; });
  // The table laid for the roll: a plate, a cup and a card for each; the names on the cards are scratched out.
  parts.tun_table = soft(q => {
    const s = new Shape(), r = rng(21); s.add(box(5, .05, .92, .008), 'planks', { at: [0, .73, 0], tint: wood }); for (const x of [-2.2, 0, 2.2]) for (const z of [-.36, .36]) s.add(box(.08, .73, .08), 'planks', { at: [x, 0, z], tint: mul(wood, .8) }); s.add(flip(sheet((u, v) => { const x = lerp(-2.46, 2.46, u), a = lerp(-.62, .62, v), e = Math.abs(a) - .47; return [x, e > 0 ? .79 - e * 1.6 - .02 * Math.sin(x * 13) : .79 + .004 * noise(x * 6, a * 6, 0, 2), e > 0 ? Math.sign(a) * (.47 + .02 + .014 * Math.sin(x * 13)) : a]; }, q ? 6 : 34, q ? 4 : 9, { width: 5, height: 1.2, double: false })), 'cloth', { tint: (x, y, z) => mul([1.05, 1, .85], .5 + .35 * fbm(x * 2, 0, z * 3, 5, 3)) }); if (q === 2) return s;
    for (let i = 0; i < 8; i++) for (const e of [-1, 1]) { const x = -2.18 + i * .62, z = e * .29; s.add(lathe([[.068, .006], [.118, .026], [.07, .013], [0, .012]], q ? 7 : 12), 'iron', { at: [x, .79, z], tint: [1.35, 1.3, 1.2] }); if (q) continue; s.add(lathe([[.034, 0], [.038, .075], [.033, .074], [.03, .012], [0, .012]], 8), 'iron', { at: [x + .17, .79, z - e * .1], tint: [1.2, 1.2, 1.15] }); const card = [x, .795, e * .08]; s.add(put(quad(.15, .085), { rot: [-PI / 2, 0, 0] }), 'bone', { at: [card[0], card[1], card[2] + .0425], rot: [0, r.range(-.2, .2), 0], tint: [1.3, 1.25, 1.1] }); for (let k = 0; k < 4; k++) s.add(put(quad(.11 + r() * .02, .007), { rot: [-PI / 2, 0, 0] }), 'glass', { at: [card[0], .7985, card[2] - .012 + k * .011], rot: [0, r.range(-.14, .14), 0], tint: ink }); }
    for (const x of [-1.24, 1.24]) { s.add(cylinder(.024, .16, 7), 'bone', { at: [x, .79, 0], tint: [1.3, 1.2, .95] }); s.add(cylinder(.05, .015, 8), 'iron', { at: [x, .788, 0], tint: IRON }); } s.add(put(quad(.34, .46), { rot: [-PI / 2, 0, 0] }), 'paper', { at: [2.2, .8, .1], rot: [0, .2, 0], tint: [.9, .86, .7] }); return s;
  });
  const chair = (s, q, x, z, yaw, tip = 0) => { const c = new Shape(); c.add(box(.4, .035, .38, .006), 'planks', { at: [0, .43, 0], tint: wood }); for (const a of [-.17, .17]) { c.add(box(.036, .43, .036), 'planks', { at: [a, 0, .16], tint: wood }); c.add(box(.036, .9, .036), 'planks', { at: [a, 0, -.17], tint: wood }); } for (const y of q ? [.62] : [.6, .72, .84]) c.add(box(.36, q ? .27 : .055, .018), 'planks', { at: [0, y, -.17], tint: mul(wood, 1.1) }); s.join(c, { at: [x, tip ? .2 : 0, z], rot: [tip, yaw, 0] }); };
  parts.tun_chairs = soft(q => { const s = new Shape(), r = rng(4); for (let i = 0; i < 7; i++) for (const e of [-1, 1]) { if (e > 0 && i === 4) continue; const x = -2.1 + i * .7; if (q === 2) { s.add(box(.4, .45, .38), 'planks', { at: [x, 0, e * 1.02], tint: mul(wood, .6) }); s.add(box(.4, .45, .04), 'planks', { at: [x, .45, e * 1.2], tint: wood }); continue; } chair(s, q, x + r.range(-.05, .05), e * (1 + r() * .12), (e > 0 ? PI : 0) + r.range(-.16, .16)); } if (q < 2) chair(s, q, .85, 1.42, 2.2, -1.5); return s; });
  // Shoes in pairs, toes to the wall, as if they had only been told to wait outside.
  // (a heel that stands up straight, a dark mouth for the foot)
  const shoe = (q, l, high) => { const n = q ? 4 : 7, k = q ? 3 : 6; return flip(sheet((uu, v) => { const u = Math.max(0, (uu * n - 1) / (n - 1)), shut = uu ? 1 : .05, a = v * PI, z = (u - .5) * l, w = (.038 + .012 * Math.sin(u * PI * 1.3 + .3) - .014 * smooth(.85, 1, u)) * shut, h = lerp(high, .052, smooth(.32, .62, u)) * (1 - .5 * smooth(.9, 1, u)); return [Math.cos(a) * w, Math.max(0, Math.sin(a)) ** .55 * h, z]; }, n, k, { width: l, height: .15, double: false })); };
  parts.tun_shoes = soft(q => { const s = new Shape(), r = rng(14), N = q === 2 ? 5 : 11; for (let i = 0; i < N; i++) { const x = -1.65 + i * 3.3 / (N - 1) + r.range(-.03, .03), small = r() < .3 ? .72 : 1, t = r.pick([[.16, .12, .1], [.1, .1, .11], [.3, .17, .1], [.34, .07, .06], [.13, .13, .16]]), z = r.range(-.05, .05); for (const e of [-1, 1]) { const at0 = [x + e * .06 * small, 0, z + r.range(-.02, .02)], turn = PI + e * -.09 + r.range(-.08, .08), l = .27 * small, high = (r() < .35 ? .15 : .095) * small; s.add(shoe(Math.min(q, 1), l, high), 'paint', { at: at0, rot: [0, turn, 0], tint: t }); if (q === 2) continue; const c = mesh(); face(c, [[-.7, -.3], [0, -.42], [.7, -.3], [.8, .5], [0, .75], [-.8, .5]].map(([a, b]) => [a * .034 * small, high + .003, l * (-.29 + b * .2)]).reverse()); s.add(c, 'bark', { at: at0, rot: [0, turn, 0], tint: [.12, .11, .1] }); if (!q) s.add(box(.086 * small, .012, l + .008), 'bark', { at: at0, rot: [0, turn, 0], tint: ink }); } } return s; }, { reach: .25 });
  // Coats on hooks, wet, all at the height of shoulders. One has its collar up and a hat over it.
  parts.tun_coats = soft(q => { const s = new Shape(), r = rng(31); s.add(box(3.3, .12, .03, .004), 'planks', { at: [0, 1.72, .03], tint: wood }); const N = 6; for (let i = 0; i < N; i++) { const x = -1.35 + i * .54 + r.range(-.05, .05), L = r.range(.85, 1.2), t = r.pick([[.22, .21, .2], [.26, .2, .14], [.15, .18, .2], [.3, .26, .2], [.13, .13, .13]]), hat = i === 3; s.add(sheet((u, v) => { const a = u * PI * 2, drop = v * L, w = .07 + .16 * smooth(0, .16, v) + .05 * v, d = .035 + .075 * smooth(0, .2, v) + .03 * v, fold = 1 + .13 * Math.sin(a * 5 + i) * v; return [x + Math.cos(a) * w * fold, 1.7 - drop - .05 * smooth(.02, .16, v) * Math.abs(Math.cos(a)), .15 + Math.sin(a) * d * fold]; }, q === 2 ? 5 : q ? 8 : 15, q === 2 ? 2 : q ? 4 : 7, { width: .8, height: L, double: q === 2 }), 'cloth', { tint: (px, y) => mul(t, .55 + .5 * smooth(.6, 1.6, y)), sway: (px, y) => .1 * smooth(1.6, .7, y) }); if (q < 2) for (const e of [-1, 1]) s.add(tube([[x + e * .2, 1.58, .15, .055], [x + e * .25, 1.3, .17, .055], [x + e * .235, 1.02, .19, .05]], q ? 4 : 7), 'cloth', { tint: mul(t, .8) }); if (hat) s.add(lathe([[0, .13], [.09, .12], [.1, .02], [.17, 0], [.17, -.012], [.1, 0]].reverse(), q ? 8 : 14), 'cloth', { at: [x, 1.74, .16], rot: [.14, 0, 0], tint: ink.map(v => v * 1.6) }); } return s; });
  // Chalk: somebody counted, five and a gap, five and a gap, for years. Only strokes: they never struck a five through.
  parts.tun_tally = () => [0, 1, 2].map(q => { const s = new Shape(), r = rng(17); if (q === 2) { const m = quad(2.3, 1.1); s.add(m, 'bone', { at: [0, .85, .012], tint: [.34, .33, .3] }); return s; } for (let j = 0; j < 7; j++) for (let i = 0; i < 40; i++) { if (i % 6 === 5 || j === 6 && i > 13 || q && i % 2) continue; const x = -1.2 + i * .06 + r.range(-.008, .008), y = 1.95 - j * .19 + r.range(-.012, .012), h = r.range(.1, .145), l = r.range(-.012, .012), w = .006 + r() * .004, m = mesh(); face(m, [[x - w, y - h, .012], [x + w, y - h, .012], [x + w + l, y, .012], [x - w + l, y, .012]]); s.add(m, 'bone', { tint: mul([1.5, 1.48, 1.4], .5 + r() * .6) }); } return s; });

  parts.tun_boiler = soft(q => {
    const s = new Shape(), n = [22, 12, 7][q], shellT = (x, y, z) => { const rust = smooth(.12, .5, fbm(x * 1.3, y * .8, z * 1.6, 5, 4) + .12 * noise(z * 7, y * 1.2, x, 6)), lag = z < 1.8; return mul(mix(lag ? [1.5, 1.46, 1.32] : [.5, .55, .58], [.7, .42, .28], rust), lag ? 1 : .6 + .4 * smooth(.6, 2, y)); }; s.add(put(lathe([[0, 0], [.96, .02], [1, .08], [1, 3.6], [.96, 3.66], [0, 3.7]], n), { at: [0, 1.32, -1.85], rot: [PI / 2, 0, 0] }), 'iron', { tint: shellT }); s.add(split1(box(2.44, 1.36, 3.5), q ? 9 : .9), 'brick', { at: [0, 0, -.06], tint: grime(mul(BRICK, .8), { seed: 45, slime: .12, tide: 0, soot: .2, top: 2, lime: .2 }) }); s.add(box(2.52, .08, 3.6, .01), 'stone', { at: [0, 1.34, -.06], tint: mul(STONE, .55) }); if (q === 2) return s;
    if (!q) for (let i = 0; i < 26; i++) { const a = i / 26 * PI * 2; s.add(put(cylinder(.022, .02, 5), { at: [Math.cos(a) * .9, 1.32 + Math.sin(a) * .9, 1.8], rot: [PI / 2, 0, 0] }), 'iron', { tint: mul(IRON, 1.4) }); } for (const z of [-1.62, 1.62]) s.add(put(lathe([[1, 0], [1.03, 0], [1.03, .07], [1, .07]], n), { at: [0, 1.32, z], rot: [PI / 2, 0, 0] }), 'iron', { tint: mul(IRON, .9) }); for (const x of [-.42, .42]) { s.add(put(lathe([[0, .1], [.24, .09], [.29, .04], [.3, 0]].reverse(), q ? 8 : 16), { at: [x, 1.05, 1.84], rot: [PI / 2, 0, 0] }), 'iron', { tint: [.5, .42, .36] }); s.add(box(.3, .035, .03), 'iron', { at: [x + .12, 1.05, 1.96], tint: [1.2, 1.1, .9] }); }
    for (const [x, y] of [[-.3, 1.8], [.05, 1.86], [.36, 1.76]]) { s.add(put(cylinder(.1, .05, q ? 8 : 14), { at: [x, y, 1.84], rot: [PI / 2, 0, 0] }), 'iron', { tint: [1.5, 1.2, .6] }); s.add(put(cylinder(.08, .005, q ? 8 : 12), { at: [x, y, 1.892], rot: [PI / 2, 0, 0] }), 'bone', { tint: [1.2, 1.15, 1] }); } s.add(tube([[0, 2.2, -1, .2], [0, 2.5, -1, .2]], q ? 6 : 12), 'iron', { tint: IRON }); s.add(tube([[-.6, 2.1, .4, .07], [-.6, 2.4, .4, .07], [-.6, 2.44, -1.8, .07]], q ? 5 : 8), 'cloth', { tint: [.7, .68, .6] }); return s;
  });
  parts.tun_pump = soft(q => {
    const s = new Shape(), n = [20, 11, 6][q], green = (x, y, z) => { const rust = smooth(.05, .32, fbm(x * 1.7, y * 1.1, z * 1.7, 6, 4) + .14 * noise(x * 8, y * 1.5, z * 8, 7) + .2 * smooth(.75, .4, y)); return mul(mix([.17, .33, .25], [.5, .22, .1], rust), .7 + .3 * smooth(.4, 1.8, y)); }; s.add(box(2.3, .35, 3.2, .04), 'concrete', { tint: mul(CONCRETE, .8) }); s.add(put(lathe([[0, 0], [.46, .02], [.5, .1], [.5, 1.1], [.44, 1.16], [0, 1.16]], n), { at: [0, .98, .25], rot: [PI / 2, 0, 0] }), 'paint', { tint: green }); s.add(lathe([[.75, 0], [.75, .1], [.5, .2], [.42, .6], [.62, .9], [.66, 1.3], [.4, 1.7], [.24, 1.8], [.24, 2.05]], n), 'paint', { at: [0, .35, -.7], tint: green }); if (q === 2) return s;
    for (let i = 0; i < (q ? 6 : 12); i++) s.add(put(box(.03, .06, 1), { at: [0, .5, 0] }), 'paint', { at: [0, .98, .85], rot: [0, 0, i * PI * 2 / (q ? 6 : 12)], tint: green }); for (const z of [-.02, .06, 1.22, 1.3]) s.add(put(lathe([[.44, 0], [.57, 0], [.57, .05], [.44, .05]], q ? 11 : 20), { at: [0, .98, z], rot: [PI / 2, 0, 0] }), 'iron', { tint: mul(IRON, 1.1) }); if (!q) for (let i = 0; i < 10; i++) { const a = i * PI / 5; for (const z of [.11, 1.35]) s.add(put(cylinder(.022, .03, 6), { at: [Math.cos(a) * .535, .98 + Math.sin(a) * .535, z], rot: [PI / 2, 0, 0] }), 'iron', { tint: mul(IRON, 1.5) }); } s.add(put(cylinder(.12, .05, q ? 8 : 16), { at: [.2, 2.02, -.38], rot: [PI / 2 - .3, 0, 0] }), 'iron', { tint: [1.7, 1.3, .6] }); s.add(put(cylinder(.1, .006, q ? 8 : 16), { at: [.2, 2.005, -.33], rot: [PI / 2 - .3, 0, 0] }), 'bone', { tint: [1.2, 1.15, 1] }); s.add(tube([[.4, .9, -.7, .17], [1, .9, -.7, .17], [1.12, .75, -.7, .17], [1.14, .2, -.7, .17]], q ? 7 : 12), 'iron', { tint: IRON }); s.add(tube([[-.4, 1.2, -.7, .17], [-1, 1.2, -.7, .17], [-1.12, 1.4, -.7, .17], [-1.12, 2.4, -.7, .17]], q ? 7 : 12), 'iron', { tint: IRON });
    s.add(put(tube(Array.from({ length: 25 }, (_, i) => [Math.cos(i / 12 * PI) * .34, 0, Math.sin(i / 12 * PI) * .34, .024]), q ? 4 : 7, { cap: false }), { at: [0, 2.42, -.7] }), 'paint', { tint: [.5, .09, .06] }); for (const a of [0, 2.09, 4.19]) s.add(tube([[0, 2.42, -.7, .016], [Math.cos(a) * .34, 2.42, -.7 + Math.sin(a) * .34, .016]], 4), 'paint', { tint: [.5, .09, .06] }); return s;
  });
  parts.tun_gurney = soft(q => { const s = new Shape(); s.add(box(.6, .05, 1.95, .015), 'iron', { at: [0, .72, 0], tint: [1, 1, .95] }); s.add(box(.56, .08, 1.85, .03), 'carpet', { at: [0, .77, 0], tint: [.24, .2, .16] }); if (q === 2) return s; for (const x of [-.26, .26]) for (const z of [-.8, .8]) { s.add(tube([[x, .72, z, .016], [x, .1, z, .016]], 5), 'iron', { tint: [1, 1, .95] }); s.add(put(cylinder(.055, .025, 8), { at: [x - .012, .055, z], rot: [0, 0, PI / 2] }), 'bark', { tint: ink }); } for (const x of [-.31, .31]) s.add(tube([[x, .74, -.5, .012], [x, .95, -.45, .012], [x, .95, .45, .012], [x, .74, .5, .012]], 5), 'iron', { tint: [1, 1, .95] }); s.add(sheet((u, v) => { const x = (v - .5) * .9, e = Math.max(0, Math.abs(x) - .29); return [clamp(x, -.31, .31), .862 - e * 1.6 + .008 * noise(u * 12, v * 12, 1, 2), lerp(-.9, .5, u)]; }, q ? 5 : 14, q ? 4 : 10, { width: 1.4, height: .9 }), 'cloth', { tint: (x, y, z) => mix([1.1, 1.08, .98], [.3, .1, .06], .75 * smooth(.42, .2, Math.hypot(x * 1.4, z + .1) + .2 * noise(x * 6, 0, z * 6, 4))) }); for (const z of [-.45, .3]) s.add(box(.66, .012, .05), 'bark', { at: [0, .875, z], tint: [.3, .2, .12] }); return s; });
  parts.tun_coal = soft(q => { const s = new Shape(), r = rng(41), m = sheet((u, v) => { const a = u * PI * 2, k = v, R = k * (1.12 + .16 * Math.sin(a * 3)); return [Math.cos(a) * R * 1.1, .82 * (1 - k) ** 1.1 + (k < 1 ? .06 * noise(Math.cos(a) * R * 4, k, Math.sin(a) * R * 4, 3) : -.03), Math.sin(a) * R * .92]; }, q ? 8 : 18, q ? 3 : 7, { double: false }); const up = normals(m, 180); let t = 0; for (let k = 1; k < up.n.length; k += 3) t += up.n[k]; s.add(t < 0 ? flip(up) : up, 'rock', { tint: [.3, .3, .32] }); if (!q) for (let i = 0; i < 60; i++) { const a = r() * PI * 2, k = Math.sqrt(r()), d = r.range(.05, .15); s.add(box(d, d * .8, d * 1.1), 'glass', { at: [Math.cos(a) * k * 1.2, Math.max(0, .78 * (1 - k) - .02), Math.sin(a) * k], rot: [r() * 3, r() * 3, 0], tint: [.9, .9, .95] }); } return s; });
  parts.tun_crates = soft(q => { const s = new Shape(); for (const [x, y, z, w, h, d, a] of [[-.42, 0, 0, .8, .6, .7, .08], [.45, 0, .05, .7, .5, .62, -.2], [-.3, .6, 0, .62, .42, .5, .3]]) { s.add(put(box(w, h, d), { at: [x, y, z], rot: [0, a, 0] }), 'planks', { tint: mul(wood, .75) }); if (q === 2) continue; for (const e of [-1, 1]) for (const yy of [.03, h - .1]) s.add(put(box(w + .02, .08, .02), { at: [0, yy, e * (d / 2 + .008)] }), 'planks', { at: [x, y, z], rot: [0, a, 0], tint: wood }); } return s; });
  parts.tun_rubble = soft(q => { const s = new Shape(), r = rng(51); for (let i = 0; i < [44, 18, 6][q]; i++) { const a = r() * PI * 2, k = Math.sqrt(r()), big = q === 2 ? 2.2 : 1; s.add(box(.21 * big, .07 * big, .1 * big), 'brick', { at: [Math.cos(a) * k * .95, Math.max(0, .4 * (1 - k * 1.1)) + r() * .03, Math.sin(a) * k * .6], rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], tint: mul(BRICK, .5 + r() * .4) }); } return s; });
  parts.tun_pram = soft(q => {
    const s = new Shape(), n = q ? 6 : 14, navy = [.07, .09, .14]; s.add(sheet((u, v) => { const a = -PI * v, z = lerp(-.42, .42, u), w = .2 * (1 - .25 * Math.abs(u - .5) * 2); return [Math.cos(a) * w, .78 + Math.sin(a) * (.27 - .1 * (2 * u - 1) ** 2), z]; }, n, q ? 4 : 8, { width: 1, height: .7 }), 'paint', { tint: navy }); s.add(sheet((u, v) => { const a = PI * v, b = u * 1.5; return [Math.cos(a) * .21, .78 + Math.sin(a) * .34 * Math.cos(b * .4), -.42 + Math.sin(b) * .36 * (.3 + .7 * Math.sin(a))]; }, q ? 4 : 8, q ? 4 : 8, { width: .6, height: .7 }), 'cloth', { tint: [.16, .16, .19] }); if (q === 2) return s;
    for (const x of [-.24, .24]) for (const z of [-.28, .3]) { s.add(put(tube(Array.from({ length: q ? 9 : 17 }, (_, i, l) => { const a = i / (q ? 8 : 16) * PI * 2; return [0, Math.cos(a) * .2, Math.sin(a) * .2, .011]; }), 4, { cap: false }), { at: [x, .21, z] }), 'iron', { tint: [.9, .85, .8] }); if (!q) for (let k = 0; k < 7; k++) { const a = k / 7 * PI * 2; s.add(tube([[x, .21, z, .004], [x, .21 + Math.cos(a) * .2, z + Math.sin(a) * .2, .004]], 3, { cap: false }), 'iron', { tint: [.9, .85, .8] }); } } for (const x of [-.18, .18]) s.add(tube([[x, .8, .42, .012], [x, 1, .62, .012]], 5), 'iron', { tint: [1, .95, .9] }); s.add(tube([[-.18, 1, .62, .016], [.18, 1, .62, .016]], 5), 'bone', { tint: [.9, .85, .75] }); s.add(tube([[-.22, .21, -.28, .01], [-.16, .52, 0, .01], [-.22, .21, .3, .01]], 4), 'iron', { tint: IRON }); s.add(tube([[.22, .21, -.28, .01], [.16, .52, 0, .01], [.22, .21, .3, .01]], 4), 'iron', { tint: IRON }); return s;
  });
  parts.tun_reels = soft(q => { const s = new Shape(), n = [20, 11, 7][q]; for (const [x, R, z] of [[-.35, .62, 0], [.55, .42, .1]]) { for (const e of [-1, 1]) s.add(put(cylinder(R, .05, n), { at: [x, R, z + e * .34 - .025], rot: [PI / 2, 0, 0] }), 'planks', { tint: mul(wood, .9) }); s.add(put(cylinder(R * .72, .64, n, { caps: false }), { at: [x, R, z - .32], rot: [PI / 2, 0, 0] }), 'bark', { tint: [.16, .16, .18] }); } return s; });
  // Seats out of the cinema, four in a row, one down.
  parts.tun_seats = soft(q => { const s = new Shape(), red = [.4, .06, .05]; for (let i = 0; i < 4; i++) { const x = -.84 + i * .56, down = i === 2; s.add(box(.5, .52, .09, .03), 'carpet', { at: [x, .42, -.2], rot: [-.16, 0, 0], tint: red }); s.add(box(.46, .1, .44, .03), 'carpet', { at: down ? [x, .4, .04] : [x, .44, -.1], rot: down ? [0, 0, 0] : [-1.25, 0, 0], tint: mul(red, .8) }); } if (q < 2) for (let i = 0; i < 5; i++) { s.add(box(.05, .6, .42, .015), 'iron', { at: [-1.12 + i * .56, 0, -.02], tint: IRON }); s.add(box(.07, .04, .4, .01), 'planks', { at: [-1.12 + i * .56, .6, -.02], tint: wood }); } return s; });
}

/* ================================================================ the ways down, in the street */
function hatches(parts) {
  const soft = f => () => [0, 1, 2].map(q => { const s = f(q); return q === 2 ? s : s.shade({ rays: q ? 12 : 28, reach: .9, dark: .36 }); });
  // A board on two feet, in worn red and white; the feet stand under its ends, so that it is a table's outline and no other.
  const trestle = (s, q, x, z, yaw, w) => { const t = new Shape(); t.add(box(w, .2, .035, .004), 'paint', { at: [0, .8, 0], tint: q === 2 ? [.6, .35, .3] : (px, y, pz) => { const k = Math.floor((px + 9 + y * .4) / .28) & 1; return k ? [.95, .92, .84] : [.6, .08, .05]; } }); if (!q) { const m = new Shape(); for (let i = 0; i < Math.round(w / .28); i++) m.add(box(.14, .2, .04), 'paint', { at: [-w / 2 + .14 + i * .28 - .07, .8, 0], tint: i & 1 ? [.6, .08, .05] : [.95, .92, .84] }); t.join(m); } for (const e of [-1, 1]) for (const d of [-1, 1]) t.add(tube([[e * (w / 2 - .07), .96, 0, .018], [e * (w / 2 - .05), 0, d * .22, .018]], q ? 3 : 5), 'iron', { tint: IRON }); s.join(t, { at: [x, 0, z], rot: [0, yaw, 0] }); };
  const lamp = (s, q, x, y, z) => { s.add(lathe([[.075, 0], [.085, .015], [.085, .09], [.05, .11]], q ? 7 : 12), 'paint', { at: [x, y, z], tint: [.55, .4, .06] }); s.add(lathe([[.06, .11], [.075, .15], [.075, .24], [.05, .29], [0, .3]], q ? 7 : 12), 'bone', { at: [x, y, z], tint: [1.5, .5, .06], glow: .42 }); };
  const hole = (s, q, r) => { s.add(lathe([[r + .13, -.02], [r + .13, .035], [r + .02, .045], [r, .03], [r - .02, .008]], q ? 12 : 26), 'iron', { tint: mul(IRON, 1.1) }); s.add(put(cylinder(r, .004, q ? 12 : 24), { at: [0, .01, 0] }), 'glass', { tint: [.05, .06, .07] }); };
  parts.tun_hatch_man = soft(q => {
    const s = new Shape(); hole(s, q, .38); trestle(s, q, 0, -1.12, 0, 1.7); trestle(s, q, -1.05, -.1, PI / 2, 1.6); trestle(s, q, 1.05, -.1, PI / 2, 1.6); lamp(s, q, .62, 1, -1.12); if (q === 2) return s;
    for (const e of [-1, 1]) s.add(tube([[e * .19, 0, -.3, .018], [e * .19, .85, -.33, .018], [e * .19, .92, -.27, .018]], 6), 'iron', { tint: IRON }); for (const y of [.2, .48, .76]) s.add(tube([[-.19, y, -.31, .013], [.19, y, -.31, .013]], 5), 'iron', { tint: IRON });
    s.add(put(lathe([[0, 0], [.4, 0], [.4, .05], [0, .05]], q ? 12 : 24), { at: [.72, .03, .62], rot: [.06, .3, .05] }), 'iron', { tint: IRON }); if (!q) { for (let i = -3; i <= 3; i++) s.add(put(box(.6 - Math.abs(i) * .08, .012, .035), { at: [.72, .083, .62 + i * .09], rot: [.06, .1, .05] }), 'iron', { tint: mul(IRON, 1.4) }); s.add(tube([[.3, .06, .9, .013], [-.35, .06, 1.02, .013], [-.42, .1, 1.03, .013]], 5), 'iron', { tint: IRON }); s.add(box(.34, .2, .22, .02), 'paint', { at: [-.72, 0, .6], rot: [0, .5, 0], tint: [.1, .17, .2] }); }
    return s;
  });
  // A cellar flap in the pavement, as every public house has: two leaves thrown back, a ladder's top, the dark.
  parts.tun_hatch_flap = soft(q => {
    const s = new Shape(); s.add(flat(-.62, .62, -.72, .72, .012), 'glass', { tint: [.05, .06, .07] }); for (const [w, d, x, z] of [[1.5, .12, 0, -.78], [1.5, .12, 0, .78], [.12, 1.44, -.69, 0], [.12, 1.44, .69, 0]]) s.add(box(w, .05, d, .008), 'iron', { at: [x, 0, z], tint: IRON });
    for (const e of [-1, 1]) { const l = new Shape(); l.add(box(.62, .05, 1.42, .005), 'planks', { at: [.31, 0, 0], tint: [.42, .37, .31] }); if (q < 2) for (const z of [-.5, .5]) l.add(box(.6, .012, .07), 'iron', { at: [.31, .05, z], tint: IRON }); if (q < 2) for (const z of [-.5, .5]) l.add(box(.6, .012, .07), 'iron', { at: [.31, -.012, z], tint: IRON }); s.join(l, { at: [e * .76, .05, 0], rot: [0, e > 0 ? 0 : PI, 1.25] }); }
    if (q < 2) { for (const e of [-1, 1]) s.add(tube([[e * .2, 0, -.55, .024], [e * .2, .62, -.66, .024]], 5), 'planks', { tint: wood }); for (const y of [.16, .42]) s.add(tube([[-.2, y, -.58 - y * .13, .016], [.2, y, -.58 - y * .13, .016]], 4), 'planks', { tint: wood }); s.add(cylinder(.22, .62, q ? 8 : 14, { top: .22 }), 'iron', { at: [.5, 0, 1.02], tint: [.7, .7, .68] }); for (const y of [.1, .3, .5]) s.add(lathe([[.22, 0], [.235, .015], [.22, .03]], q ? 8 : 14), 'iron', { at: [.5, y, 1.02], tint: [.8, .8, .78] }); } lamp(s, q, -.52, 0, -.98); return s;
  });
  // A steel lid on a concrete curb, propped open: the engineers' way in.
  parts.tun_hatch_trap = soft(q => {
    const s = new Shape(); for (const [w, d, x, z] of [[1.7, .22, 0, -.74], [1.7, .22, 0, .74], [.22, 1.26, -.74, 0], [.22, 1.26, .74, 0]]) s.add(box(w, .08, d, .015), 'concrete', { at: [x, 0, z], tint: mul(CONCRETE, .9) }); s.add(flat(-.64, .64, -.64, .64, .014), 'glass', { tint: [.05, .06, .07] });
    const l = new Shape(); l.add(box(1.3, 1.3, .03, .004), 'paint', { tint: speck([.17, .25, .21], 4, .5) }); if (q < 2) { for (const x of [-.6, 0, .6]) l.add(box(.05, 1.28, .05), 'iron', { at: [x, .01, -.03], tint: IRON }); for (const e of [-1, 1]) l.add(tube([[.42, .9, e * .06, .01], [.58, .9, e * .06, .01]], 4), 'iron', { tint: IRON }); } s.join(l, { at: [0, .08, -.66], rot: [-.2, 0, 0] });
    if (q < 2) { s.add(tube([[.6, .1, -.1, .014], [.6, .95, -.8, .014]], 5), 'iron', { tint: IRON }); for (const e of [-1, 1]) s.add(tube([[e * .19, 0, -.5, .017], [e * .19, .5, -.52, .017], [e * .19, .56, -.46, .017]], 5), 'iron', { tint: IRON }); for (const y of [.14, .4]) s.add(tube([[-.19, y, -.51, .012], [.19, y, -.51, .012]], 4), 'iron', { tint: IRON }); } lamp(s, q, .74, .08, .74); return s;
  });
}

const parts = {}; bores(parts); doors(parts); halls(parts); things(parts); hatches(parts);
await build(parts);
