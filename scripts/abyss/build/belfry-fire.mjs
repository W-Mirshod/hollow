// The Hollow: the Belfry of Ash with its hall of vents, the Belfry of Chains with its winches, and the great bell all four
// belfries share. Put down by public/abyss/belfry-fire.js.
//   node scripts/abyss/build/belfry-fire.mjs [part ...]
// Every maker takes a level of detail (0 fine, 1, 2 coarse): thinning by machine tears masonry, chains and lattices apart.
// Red is only in ash_vein and chains_vein: the ends of two arteries and the clots they hold in the lamp rooms. They are
// `live`, so they beat with the Heart and go dark with their artery. Cinders are orange, never red.
import { Shape, box, lathe, cylinder, tube, extrude, sheet as kitSheet, face, carve, S, rng, noise, fbm, warp, normals, put, clamp, lerp, smooth, thin, flame, build } from '../kit.mjs';

const TAU = Math.PI * 2, { sin, cos, abs, max, min, hypot, atan2, sqrt, PI } = Math;
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[min(l, v.length - 1)];
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, k) => typeof k === 'number' ? [a[0] * k, a[1] * k, a[2] * k] : [a[0] * k[0], a[1] * k[1], a[2] * k[2]];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const merge = (...list) => { const m = blank(); for (const q of list) { const b = m.p.length / 3; for (const v of q.p) m.p.push(v); for (const v of q.n) m.n.push(v); for (const v of q.uv) m.uv.push(v); for (const v of q.i) m.i.push(v + b); } return m; };
const flip = m => ({ ...m, n: m.n.map(v => -v), i: m.i.map((v, j, a) => j % 3 === 1 ? a[j + 1] : j % 3 === 2 ? a[j - 1] : v) });
// kit's sheet with normals of its own form (the kit's look to +z everywhere).
const sheet = (fn, nu, nv, o = {}) => { const m = normals(kitSheet(fn, nu, nv, { ...o, double: false }), 180); return o.double === false ? m : merge(m, flip(m)); };
const curve = (pts, y) => { if (y <= pts[0][0]) return pts[0][1]; for (let k = 1; k < pts.length; k++) if (y <= pts[k][0]) return lerp(pts[k - 1][1], pts[k][1], (y - pts[k - 1][0]) / (pts[k][0] - pts[k - 1][0])); return pts[pts.length - 1][1]; };
const rod = (pts, r, seg = 4, cap = false) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap });
// Moves everything a shape has so far (a tower's lean).
const shift = (s, fn) => { for (const g of s.groups.values()) for (let k = 0; k < g.p.length; k += 3) { const v = fn(g.p[k], g.p[k + 1], g.p[k + 2]); g.p[k] = v[0]; g.p[k + 1] = v[1]; g.p[k + 2] = v[2]; } return s; };

/* ---------------------------------------------------------------- colours */
const CINDER = [2, .84, .21], ASHEN = [1.32, 1.28, 1.2], SOOT = [.13, .128, .14], RED = [2, .035, .02], CHAR = [.34, .32, .32], RUST = [.62, .55, .5], BRONZE = [.36, .33, .2];

/* ---------------------------------------------------------------- the keep */
// A chamfered square, its four wide sides to the points of the compass: side k faces k * 45 degrees from +z toward +x.
const SIDE = Array.from({ length: 8 }, (_, k) => ({ a: k * PI / 4, n: [sin(k * PI / 4), cos(k * PI / 4)], t: [cos(k * PI / 4), -sin(k * PI / 4)], far: k % 2 ? 1.117 : 1, half: k % 2 ? .297 : .58 }));
const KEEP = [[0, 8.3], [1.1, 8.1], [1.2, 7.8], [4, 7.5], [12, 6.9], [26, 5.95], [38, 5.3], [44, 5.2]], FLUE = [[0, 5.7], [15, 5.5], [19, 4.4], [44, 4]], ROOM = 44.4;
const apo = y => curve(KEEP, y), leans = (x, y, z) => [x + .0007 * y * y + .5 * noise(y / 13, 1, 2, 9) * smooth(6, 16, y), y, z + .00025 * y * y + .5 * noise(y / 11, 5, 2, 9) * smooth(6, 16, y)];
// A point of a side: u -1..1 across it, y up, `out` metres before its face.
const onSide = (k, u, y, out = 0, prof = KEEP) => { const q = SIDE[k], a = curve(prof, y), d = a * q.far + out, w = u * a * q.half; return [q.n[0] * d + q.t[0] * w, y, q.n[1] * d + q.t[1] * w]; };
// The same by angle.
const around = (th, y, out = 0, prof = KEEP) => { const a = curve(prof, y); let r = 1e9; for (const q of SIDE) { const c = cos(th - q.a); if (c > .2) r = min(r, a * q.far / c); } return [sin(th) * (r + out), y, cos(th) * (r + out)]; };
const angle = (a, b) => abs(((a - b + PI) % TAU + TAU) % TAU - PI);
// Where the heat split it: lines that climb it. How near one is, 0..1.
const SPLITS = [[.62, 6, 44, 1], [.2, 20, 33, .8], [2.1, 3, 36, .9], [-.9, 9, 44, 1], [-1.45, 14, 27, .7], [3.3, 12, 44, 1], [-2.5, 2, 24, .7], [1.45, 24, 44, .8]];
const splitAt = (i, y) => SPLITS[i][0] + .42 * noise(y / 7, i * 3.7, 0, 5) + .13 * noise(y / 2.1, i * 3.7, 4, 6);
const heat = (th, y) => { let h = 0; SPLITS.forEach(([, a, b, w], i) => { if (y < a || y > b) return; const d = angle(th, splitAt(i, y)) * 6.4; if (d < 1.3) h = max(h, w * smooth(1.3, .15, d) * smooth(a, a + 3, y) * smooth(b + 1, b - 3, y)); }); return h; };
// Its windows: side, across, sill, height. Fire came out of each and drew its tongue of soot up the wall.
const SLITS = [[0, .1, 13.4, 3], [0, -.35, 25, 2.4], [2, -.2, 9.5, 2.8], [2, .3, 21.5, 3], [2, 0, 33.6, 2.4], [4, .25, 12, 3], [4, -.3, 28, 2.6], [6, -.25, 10.4, 2.8], [6, .2, 23, 3], [6, -.1, 35, 2.4], [0, .2, 36, 2.4], [1, 0, 29, 2.2], [3, 0, 17, 2.4], [7, 0, 19, 2.4]];
const TONGUES = [...SLITS.map(([k, u, y, h]) => [atan2(...[0, 2].map(j => onSide(k, u, y)[j])), y + h * .6, .55]), [0, 5, 1.7]];
const sooted = (th, y) => { let s = 0; for (const [a, y0, w] of TONGUES) { const up = y - y0; if (up < 0 || up > 13) continue; const d = angle(th, a) * apo(y) + noise(y * .9, a * 9, 0, 3) * .4; s = max(s, smooth(w * (1.5 + up * .09), w * .25, d) * smooth(13, 2, up)); } return max(s, smooth(35, 43.5, y + noise(th * 4, y / 5, 0, 8) * 5) * .85); };
const keepTint = (x, y, z, nx, ny, nz) => {
  const th = atan2(x, z), h = heat(th, y), soot = clamp(sooted(th, y) + smooth(-.02, .4, fbm(x / 5, y / 9, z / 5, 21)) * .75 + smooth(9, 0, y + noise(x, 0, z, 3) * 4) * .7);
  const c = mix3(mul3(ASHEN, .86 + fbm(x / 2.4, y / 1.4, z / 2.4, 11) * .8), SOOT, soot * .9); return mix3(c, [1.25, .62, .26], h * h * .42);
};
// One laid block: its outline on the face, drawn in by l, r, b, t metres; front corners drawn in further, sides run back to the core.
function laid(m, at, wide, l, r, b, t, out, back, bevel) {
  const y0 = b[0] + b[1], y1 = t[0] - t[1], u0 = l[0] + l[1] / wide, u1 = r[0] - r[1] / wide; if (y1 - y0 < .15 || (u1 - u0) * wide < .15) return;
  const e = bevel / wide, A = [at(u0, y0, back), at(u1, y0, back), at(u1, y1, back), at(u0, y1, back)], F = [at(u0 + e, y0 + bevel, out), at(u1 - e, y0 + bevel, out), at(u1 - e, y1 - bevel, out), at(u0 + e, y1 - bevel, out)];
  face(m, F); for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; face(m, [A[k], A[j], F[j], F[k]]); }
}
// A pointed opening, foot to foot over its head: half width w, springing at h.
const pointed = (w, h, n, k = 2) => Array.from({ length: n + 1 }, (_, i) => { const u = w * cos(i / n * PI), R = w * k, d = abs(u) + R - w; return [u, h + sqrt(max(0, R * R - d * d))]; });
const holed = (outline, w, h, n, sill = 0) => sill > 0 ? { outline, holes: [[[-w, sill], ...pointed(w, h, n).reverse(), [w, sill]]] } : { outline: [[outline[0][0], 0], [-w, 0], ...pointed(w, h, n).reverse(), [w, 0], ...outline.slice(1)], holes: [] };

const parts = {};

parts.ash_keep = levels(l => {
  const s = new Shape(), r = rng(41), m = blank(), core = blank(), DOOR = 3.1, HEAD = 6.6, Y = [0, 1.2];
  for (const [to, n] of [[HEAD, by(l, 4, 2, 1)], [ROOM, by(l, 24, 13, 6)]]) { const from = Y[Y.length - 1], w = Array.from({ length: n }, () => r.range(.72, 1.28)), all = w.reduce((a, b) => a + b); let y = from; for (const v of w) Y.push(y += v / all * (to - from)); }
  // the plinth, the blocks, and behind them the core where the fire still sits
  for (let j = 0; j + 1 < Y.length; j++) {
    const y0 = Y[j], y1 = Y[j + 1], ym = (y0 + y1) / 2;
    for (let k = 0; k < 8; k++) {
      const wide = apo(ym) * SIDE[k].half, door = k === 0 && y0 < HEAD - .1, n = by(l, k % 2 ? 2 : 4, k % 2 ? 1 : 3, 1), cuts = [-1]; for (let i = 1; i < n; i++) cuts.push(-1 + 2 * (i + (j & 1 ? .22 : -.22) + r.range(-.14, .14)) / n); cuts.push(1);
      const at = (u, y, out) => onSide(k, u, y, out), th = u => { const p = onSide(k, u, ym); return atan2(p[0], p[2]); }, runs = door ? [[-1, -DOOR / wide], [DOOR / wide, 1]] : cuts.slice(1).map((c, i) => [cuts[i], c]);
      for (const [a, b] of runs) {
        const h = heat(th((a + b) / 2), ym), gap = u => .015 + .3 * heat(th(u), ym) * r.range(.5, 1.1), up = .02 + .16 * h * r();
        if (!l && j > 4 && h > .7 && r() < .34) continue;                                          // fallen out: one looks into the embers
        laid(m, at, wide, [a, gap(a)], [b, gap(b)], [y0, up], [y1, up * r()], j ? r.range(-.06, .1) + h * r.range(-.05, .2) : .12, -.34, by(l, .07, .09, 0));
      }
      if (l > 1) continue;
      for (const [a, b] of door ? runs : l ? [[-1, 1]] : k % 2 ? [[-1, 0], [0, 1]] : [[-1, -.33], [-.33, .33], [.33, 1]]) face(core, [at(a, y0, -.3), at(b, y0, -.3), at(b, y1, -.3), at(a, y1, -.3)]);
    }
  }
  s.add(m, 'stone', { tint: keepTint, glow: (x, y, z, nx, ny, nz) => { const t = atan2(x, z), h = heat(t, y), front = abs(nx * sin(t) + nz * cos(t)); return h * h * (front > .8 ? .05 : .3); } });
  if (l < 2) s.add(core, 'wall', { tint: (x, y, z) => mix3([.1, .09, .09], CINDER, smooth(.25, .8, heat(atan2(x, z), y))), glow: (x, y, z) => smooth(.25, .95, heat(atan2(x, z), y)) * (.5 + .4 * noise(x * .8, y * .8, z * .8, 4)) });
  else for (const i of [0, 2, 3, 5]) { const rib = blank(), at = k => { const y = lerp(SPLITS[i][1] + 2, SPLITS[i][2], k / 7), a = splitAt(i, y), w = .06 * sin(PI * (.1 + .8 * k / 7)); return [around(a - w, y, .1), around(a + w, y, .1)]; }; for (let k = 0; k < 7; k++) { const [a, b] = at(k), [c, d] = at(k + 1); face(rib, [a, b, d, c]); } s.add(rib, 'bone', { tint: CINDER, glow: .5 }); }
  // the way in
  const gate = holed([[-DOOR - .1, 0], [DOOR + .1, 0], [DOOR + .1, HEAD + .05], [0, HEAD + 1.7], [-DOOR - .1, HEAD + .05]], 1.95, 3.1, by(l, 10, 6, 4));
  s.add(extrude(gate.outline, 2.45, { bevel: l ? 0 : .06 }), 'stone', { at: [0, 0, 6.9], tint: (x, y, z, nx, ny, nz) => mix3(mul3(ASHEN, .8 + fbm(x, y, z, 5) * .5), SOOT, clamp(smooth(3.4, 1.2, abs(x) + max(0, 2 - y) * .5) * .8 + .15 + smooth(5.9, 5.7, z) * .5)) });
  for (const [w, z, k] of l ? [[2.35, 8.2, .9]] : [[2.05, 8.2, .6], [2.5, 8.32, .9]]) s.add(rod(pointed(w, 3.1, by(l, 12, 6, 4)).flatMap((p, i, a) => i ? i === a.length - 1 ? [[p[0], p[1], z], [p[0], 0, z]] : [[p[0], p[1], z]] : [[p[0], 0, z], [p[0], p[1], z]]), .15, by(l, 6, 4, 3)), 'stone', { tint: mul3(ASHEN, k) });
  // the flue: one looks up it from under the bell
  const flue = blank(), FY = by(l, [0, 3, 6.6, 10, 15, 19, 25, 31, 37, ROOM], [0, 6.6, 15, 19, 31, ROOM], [0, 6.6, 19, ROOM]);
  for (let j = 0; j + 1 < FY.length; j++) for (let k = 0; k < 8; k++) for (const [a, b] of l || k % 2 ? [[-1, 1]] : [[-1, 0], [0, 1]]) { if (k === 0 && FY[j] < 6.5) { const w = 2.1 / (5.7 * .58); for (const [c, d] of [[-1, -w], [w, 1]]) if (a <= 0 && c < 0 && b <= (l ? 1 : 0) || b > 0 && c > 0) face(flue, [onSide(0, d, FY[j], 0, FLUE), onSide(0, c, FY[j], 0, FLUE), onSide(0, c, FY[j + 1], 0, FLUE), onSide(0, d, FY[j + 1], 0, FLUE)]); continue; } face(flue, [onSide(k, b, FY[j], 0, FLUE), onSide(k, a, FY[j], 0, FLUE), onSide(k, a, FY[j + 1], 0, FLUE), onSide(k, b, FY[j + 1], 0, FLUE)]); }
  s.add(flue, 'brick', { tint: (x, y, z) => { const v = .7 + fbm(x, y / 2, z, 31) * .9; return mix3([.62 * v, .54 * v, .48 * v], [.95, .5, .24], smooth(12, 40, y) * .5 + .2 * smooth(2, .2, y)); }, glow: (x, y, z) => .1 * smooth(14, 42, y) + .06 * smooth(1.6, 0, y) });
  if (l < 2) for (let i = 0; i < 6; i++) {                                                                  // splits in it, thin and bright
    const a0 = [1.1, 2.5, -1, -2.3, 3.4, 1.9][i], n = by(l, 26, 8), rib = blank(), at = k => { const y = lerp(1.4 + i * .8, i === 5 ? 12 : 26 + i * 3, k / n), a = a0 + noise(y / 4, i * 5, 0, 9) * .34 + noise(y * 1.3, i, 0, 9) * .1 + noise(y * 3.1, i, 6, 9) * .045, w = (.02 + .13 * abs(noise(y * 1.9, i, 3, 2)) ** 1.4) * sin(PI * clamp(k / n * .96 + .02)) / 5; return [around(a - w, y, -.05, FLUE), around(a + w, y, -.05, FLUE)]; };
    for (let k = 0; k < n; k++) { const [a, b] = at(k), [c, d] = at(k + 1); face(rib, [b, a, c, d]); } s.add(rib, 'bone', { tint: (x, y, z) => mul3(CINDER, clamp(.6 + noise(x, y * 1.7, z, 6), .25, 1)), glow: (x, y, z) => .34 * clamp(.6 + noise(x, y * 1.7, z, 6), .25, 1) });
  }
  // what is left of its floors: burnt joists inside and out, their ends still glowing; the stair that wound up
  if (l < 2) {
    const joist = (k, u, y, from, to, w) => { const a = onSide(k, u, y, from, from < 0 ? FLUE : KEEP), q = SIDE[k], len = to - from, mid = [a[0] + q.n[0] * len / 2, y, a[2] + q.n[1] * len / 2]; s.add(box(w, w * 1.2, len, 0), 'planks', { at: mid, rot: [r.range(-.06, .06), q.a, 0], tint: (x, yy, z) => { const e = smooth(.35, 0, abs((x - a[0]) * q.n[0] + (z - a[2]) * q.n[1] - (from < 0 ? 0 : len))); return mix3([.2, .19, .19], CINDER, e * .8); }, glow: (x, yy, z) => .7 * smooth(.3, 0, abs((x - a[0]) * q.n[0] + (z - a[2]) * q.n[1] - (from < 0 ? 0 : len))) }); };
    for (const y of [11.2, 24, 37]) for (const k of [0, 2, 4, 6]) for (const u of l ? [-.5, .5] : [-.72, -.25, .22, .7]) if (r() > .25) joist(k, u, y, -.2, r.range(.5, 1.7), .34);
    for (const y of [9.4, 21]) for (const k of [1, 2, 3, 5, 6, 7]) for (const u of k % 2 ? [0] : [-.6, 0, .6]) if (r() > (l ? .6 : .3)) joist(k, u, y, -r.range(.7, 1.9), .2, .32);
    const steps = by(l, 44, 14); for (let i = 0; i < steps; i++) { const k = i / steps, a = 1.05 + k * TAU * 1.55, y = .3 + k * 19, p = around(a, y, -.62, FLUE); if (!l && (i > 9 && i < 13 || i > 27 && r() < .35)) continue; s.add(box(by(l, .85, 1.9), .22, 1.5, 0), 'stone', { at: p, rot: [0, a, r.range(-.05, .05)], tint: mul3(ASHEN, r.range(.35, .6)) }); }
  }
  // the beams the bell hangs from
  for (const z of [-.62, .62]) s.add(box(12.4, .62, .55, l ? 0 : .05), 'planks', { at: [0, 6.3, z], rot: [PI / 2 * 0, 0, 0], tint: (x, y, zz, nx, ny) => mix3([.3, .28, .27], [.12, .11, .11], smooth(-.2, .5, noise(x * 1.4, y * 3, zz, 3))) });
  s.add(box(.5, .5, 2, 0), 'iron', { at: [0, 6.95, 0], tint: RUST }); if (l < 2) for (const z of [-.16, .16]) s.add(box(.09, 2.2, .09, 0), 'iron', { at: [0, 4.86, z], tint: mul3(RUST, .8) });
  // a stair turret on its north-west flank, torn off at two thirds
  const tc = [SIDE[5].n[0] * 9.1, SIDE[5].n[1] * 9.1], seg = by(l, 12, 8, 5), turret = lathe(by(l, [[2.5, 0], [2.45, 1.2], [2.2, 1.4], [2.15, 7], [2.05, 13], [2, 19], [1.95, 25], [1.9, 29]], [[2.5, 0], [2.2, 1.4], [2.05, 14], [1.9, 29]], [[2.5, 0], [1.9, 29]]), seg);
  s.add(warp(turret, (x, y, z) => { const a = atan2(x, z), e = noise(cos(a) * 1.7, sin(a) * 1.7, 0, 5), k = smooth(24, 29, y); return [x * (1 + .03 * noise(a * 2, y / 3, 0, 4)) + SIDE[5].n[0] * -y * .052, y - k * (2.4 + e * 3.4), z * (1 + .03 * noise(a * 2, y / 3, 1, 4)) + SIDE[5].n[1] * -y * .052]; }, 50), 'stone', { at: [tc[0], 0, tc[1]], tint: (x, y, z) => mix3(mul3(ASHEN, .72 + fbm(x, y / 2, z, 9) * .6), SOOT, smooth(16, 27, y) * .8 + smooth(.1, .5, noise(x, y / 5, z, 6)) * .4) });
  if (l < 2) for (let i = 0; i < by(l, 11, 5); i++) { const a = i * .5 + 1, y = 24.6 + i * by(l, .3, .66); s.add(box(1.7, .24, .8, 0), 'stone', { at: [tc[0] * .84 + sin(a) * .8, y, tc[1] * .84 + cos(a) * .8], rot: [0, a + PI / 2, 0], tint: mul3(ASHEN, .55) }); }
  // slits, their fire seen through them
  for (const [k, u, y, h] of SLITS) {
    const q = SIDE[k], p = onSide(k, u, y + h / 2, .1), g = (w, hh, d, x, yy, o, layer, more) => s.add(box(w, hh, d, 0), layer, { at: [p[0] + q.t[0] * x + q.n[0] * o, y + yy, p[2] + q.t[1] * x + q.n[1] * o], rot: [0, q.a, 0], ...more });
    g(.62, h, .1, 0, 0, .02, 'bone', { tint: (x, yy) => mul3(CINDER, lerp(1, .5, (yy - y) / h)), glow: (x, yy) => lerp(.75, .25, clamp((yy - y) / h)) }); if (l > 1) continue;
    for (const f of [-1, 1]) g(.4, h + .3, .5, f * .5, -.1, .02, 'stone', { tint: mul3(ASHEN, .5) }); g(1.7, .42, .62, 0, h, .06, 'stone', { tint: mul3(ASHEN, .32) }); g(1.5, .26, .6, 0, -.26, .06, 'stone', { tint: mul3(ASHEN, .75) });
  }
  // the head: corbels, the lamp room open to all sides, and over it a rim like a broken chimney's
  const HEADS = [[ROOM - 2.4, 5.3], [ROOM - .5, 6.5], [ROOM, 6.7], [ROOM + 9, 6.45]], ring = (y, h, out, d, tint) => { for (let k = 0; k < 8; k++) { const q = SIDE[k], a = curve(HEADS, y), w = 2 * (a * q.half + out * .5); s.add(box(w, h, d, l ? 0 : .06), 'stone', { at: [q.n[0] * (a * q.far + out - d / 2), y, q.n[1] * (a * q.far + out - d / 2)], rot: [0, q.a, 0], tint }); } };
  for (let k = 0; k < 8 && l < 2; k++) for (let i = 0, n = k % 2 ? 2 : l ? 3 : 5; i < n; i++) { const q = SIDE[k], w = apo(42) * q.half * 1.8 * ((i + .5) / n - .5), d = 5.2 * q.far; s.add(extrude([[0, 0], [1.35, 1.5], [1.35, 2.2], [-.1, 2.2]], .6), 'stone', { at: [q.n[0] * d + q.t[0] * w, ROOM - 2.5, q.n[1] * d + q.t[1] * w], rot: [0, q.a - PI / 2, 0], tint: mul3(ASHEN, .34) }); }
  ring(ROOM - .4, .8, .35, by(l, 2.6, 2.6, 6), (x, y, z, nx, ny) => mix3(mul3(ASHEN, .7), SOOT, .35 + .4 * noise(x, y, z, 7)));
  for (let k = 0; k < 8; k++) {
    if (k === 1) continue;                                                                        // (torn open toward the Heart)
    const q = SIDE[k], a = 6.5, w = a * q.half + .12, hw = w * .72, hd = ROOM + (k % 2 ? 4.7 : 4.2), o = holed([[-w, ROOM + .4], [w, ROOM + .4], [w, ROOM + 7], [-w, ROOM + 7]], hw, hd, by(l, 8, 5, 2), ROOM + 1.1);
    s.add(extrude(o.outline, 1.05, { holes: o.holes, bevel: 0 }), 'stone', { at: [q.n[0] * (a * q.far - .5), 0, q.n[1] * (a * q.far - .5)], rot: [0, q.a, 0], tint: (x, y, z, nx, ny, nz) => { const inn = nx * x + nz * z < .3; return mix3(mix3(mul3(ASHEN, .8), SOOT, clamp(.3 + smooth(ROOM + 5, ROOM + 7.5, y) * .6 + noise(x, y, z, 12) * .5)), [.5, .42, .36], inn ? .6 : 0); } });
  }
  for (let k = 0; k < 8; k++) for (let i = 0, n = by(l, k % 2 ? 2 : 4, k % 2 ? 1 : 2, 1); i < n; i++) {
    if (k === 1) continue;
    const q = SIDE[k], u = 2 * (i + .5) / n - 1, w = 6.45 * q.half * 2 / n, from = angle(q.a + u * .3, SPLITS[0][0]), h = 1.1 + smooth(.5, 2.6, from) * 5.4 + noise(k * 2.31 + i * .9, 2, 0, 14) * 2.6 * smooth(.4, 1.4, from), d = 6.4 * q.far - .45, x = u * 6.45 * q.half;
    for (let y = ROOM + 7, j = 0; y < ROOM + 7 + h - .3; j++) { const hh = min(by(l, r.range(1, 1.5), 2.6, 9), ROOM + 7 + h - y), last = y + hh > ROOM + 6.7 + h; s.add(box(w * (last && !l ? r.range(.6, .95) : 1), hh, 1, 0), 'stone', { at: [q.n[0] * d + q.t[0] * x, y, q.n[1] * d + q.t[1] * x], rot: [0, q.a + (last ? r.range(-.08, .08) : r.range(-.015, .015)), last ? r.range(-.05, .05) : 0], tint: mix3(mul3(ASHEN, .7), SOOT, r.range(.3, .8)) }); y += hh; }
  }
  // its floor, open in the middle; eight bowls stand in the openings, a little ember in each
  const deck = blank(); for (let k = 0; k < 8; k++) { const a = onSide(k, -1, ROOM, 0, [[0, 3.1]]), b = onSide(k, 1, ROOM, 0, [[0, 3.1]]), c = onSide(k, 1, ROOM, 0, [[0, 6]]), d = onSide(k, -1, ROOM, 0, [[0, 6]]); face(deck, [a, d, c, b].map(p => [p[0], ROOM + .1, p[2]])); face(deck, [a, b, c, d].map(p => [p[0], ROOM - .35, p[2]])); face(deck, [b, a, [a[0], ROOM - .35, a[2]], [b[0], ROOM - .35, b[2]]].map((p, i) => i < 2 ? [p[0], ROOM + .1, p[2]] : p)); }
  s.add(deck, 'stone', { tint: mul3(ASHEN, .5) }); for (let k = 0; k < 8 && l < 2; k++) { const a = SIDE[k].a; s.add(lathe(l ? [[.2, 0], [.75, 1.3], [0, 1.2]] : [[.42, 0], [.16, .2], [.16, .7], [.72, 1.15], [.75, 1.3], [.6, 1.26], [0, 1.1]], by(l, 8, 5)), 'iron', { at: [sin(a) * 4.6, ROOM, cos(a) * 4.6], tint: (x, y, z, nx, ny) => ny > .5 ? CINDER : RUST, glow: (x, y, z, nx, ny) => ny > .5 && y > ROOM + 1 ? .3 : 0 }); }
  shift(s, leans); return s.shade({ reach: 3.2, dark: .3, rays: by(l, 28, 20, 16) });
});

/* ---------------------------------------------------------------- the ends of the arteries */
// Living stuff on a tower: a tube along points, dark and wet outside, lit from within where `lit` says so.
const FLESH = [.95, .62, .6];
const fleshy = (seed, lit) => ({ tint: (x, y, z) => mix3(mul3(FLESH, .7 + fbm(x * 1.3, y * 1.3, z * 1.3, seed) * .8), RED, lit(x, y, z)), glow: (x, y, z) => lit(x, y, z) * .8 });
// A vein from a to b on a surface: on(k) -> point, fat where it starts.
const vein = (on, n, r0, r1, seg, seed) => tube(Array.from({ length: n + 1 }, (_, i) => { const k = i / n, p = on(k); return [p[0], p[1], p[2], lerp(r0, r1, k ** .7) * (1 + .28 * noise(k * n * .9, seed, 0, 3))]; }), seg, { cap: true });
// What hangs in a lamp room and burns red: a knot of vessels like a small heart, about 2.4 m each way from the middle.
const clot = (l, seed) => {
  if (l > 1) return lathe([[0, -2.5], [1.5, -1.6], [2.3, .2], [1.7, 1.8], [0, 2.4]], 7, { hard: 180 });
  const r = rng(seed), lobes = Array.from({ length: 7 }, (_, i) => { const a = i * 2.4, y = -1.3 + i * .46; return S.ellipsoid([1.15 + r() * .35, 1 + r() * .4, 1.1 + r() * .3], [sin(a) * (1.15 - abs(y) * .2), y, cos(a) * (1.15 - abs(y) * .2)]); });
  const f = S.rough(S.blend(.3, S.ellipsoid([1.5, 2.3, 1.5]), ...lobes, S.limb([.4, 1.6, 0], [1.3, 3.1, .5], .62, .4), S.limb([-.5, 1.6, .2], [-.9, 3.3, -.6], .7, .42)), .16, .7, seed, 2);
  return carve(f, [-3, -2.9, -3], [3, 3.6, 3], by(l, .22, .34), by(l, 1300, 340), { error: .03 });
};
const clotLook = (y0, x0 = 0, z0 = 0) => { const lit = (x, y, z) => clamp(.78 + .9 * noise((x - x0) * .9, (y - y0) * .9, (z - z0) * .9, 6)); return { tint: (x, y, z) => mix3([.9, .02, .015], RED, lit(x, y, z)), glow: (x, y, z) => .5 + .5 * lit(x, y, z) }; };

// The artery of Ash bursts into the keep's south-east corner (P.ARTERIES[0] ends 7 m from the middle there), its lips grown over
// the stones, and what it holds up there it feeds through the great split.
parts.ash_vein = levels(l => {
  const s = new Shape(), from = [11.4, .7, 9.5], at = [6.9, 1, 5.3], a0 = atan2(6.9, 5.3), r = rng(8);
  const lips = [[7.7, 2.9, 4.4, 1.15], [6.2, 3.3, 6.9, 1.1], [8.6, 1.2, 3.6, 1], [5.4, 1.1, 8, 1.05], [7.2, 3.7, 5.8, .95]], mouth = S.rough(S.blend(.7, S.limb(from, at, 1.86, 2.35), S.ellipsoid([2.2, 2.7, 2.2], [7, 1.3, 5.5]), ...lips.map(([x, y, z, q]) => S.sphere(q, [x, y, z])), S.limb(at, [4.7, 1.5, 3.6], 1.5, 1)), .22, 1, 5, 3);
  const folds = (x, y, z) => { const along = (x * .8 + z * .6), d = mouth(x, y, z); return d > .6 || d < -.6 ? d : d + .09 * sin(along * 3.4 + noise(x, y, z, 2) * 3); };
  const lit = (x, y, z) => { const d = hypot(x - 7, y - 1.6, z - 5.4); return smooth(3.6, 1.4, d) * clamp(.1 + 1.2 * noise(x * 1.1, y * 1.1, z * 1.1, 3)) * .8; };
  s.add(carve(folds, [3.4, -.2, 2.2], [11.6, 5.2, 10.4], by(l, .24, .34, .6), by(l, 1500, 420, 90), { error: .04 }), 'flesh', fleshy(4, lit));
  // up the wall
  const seg = by(l, 6, 4, 3), n = by(l, 22, 11, 6), up = (a, top, sway, i) => k => { const y = lerp(2.4, top, k); const round = smooth(3, 13, y); return around(max(a0 + (a - a0) * round, lerp(.42, -9, smooth(8.6, 9.6, y))) + sway * noise(y / 6, i * 4.1, 0, 7) * round + .05 * noise(y, i, 0, 7), y, .1 * (1 - k)); };
  const climb = [[.62, 43, .42, .5], [1.32, 43, .25, .42], [.2, 31, .34, .36], [1.5, 26, .3, .34], [1.95, 15, .3, .26], [-.12, 16, .2, .24], [.8, 24, .5, .3]].slice(0, by(l, 7, 5, 2)), glow = (x, y, z) => clamp(.1 + .7 * noise(x * .6, y * .5, z * .6, 9)) * .55 * (.5 + .5 * smooth(20, 42, y));
  climb.forEach(([a, top, sway, q], i) => { const on = up(a, top, i ? sway : 0, i); s.add(vein(i ? on : k => { const y = lerp(2.4, top, k); return around(lerp(a0, splitAt(0, y), smooth(0, .15, k)), y, .1); }, n, q * 1.25, i < 2 ? q * .8 : .07, seg, i), 'flesh', fleshy(i, glow)); });
  // over the sill of the lamp room and into the clot
  for (const [a, q] of [[.62, .42], [1.32, .34]]) s.add(vein(k => { const p = around(a, ROOM - 1.6 + k * 4.6, 1.4 * smooth(0, .3, k) - 5.4 * smooth(.45, 1, k)); return p; }, by(l, 9, 6, 3), q, q * .9, seg, a), 'flesh', fleshy(2, () => .3));
  const y0 = ROOM + 3.6; s.add(clot(l, 5), 'wax', { at: [0, y0, 0], scale: 1.5, ...clotLook(y0) });
  if (l < 2) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8, y1 = ROOM + (i % 3 ? 6.6 : .6) + r(); s.add(vein(k => { const d = lerp(1.6, 6, k), y = lerp(y0 + (i % 3 ? 1 : -1), y1, k) - sin(k * PI) * .5; return [sin(a + noise(k * 2, i, 0, 4) * .2) * d, y, cos(a + noise(k * 2, i, 0, 4) * .2) * d]; }, by(l, 6, 4), .3, .16, by(l, 5, 3), i), 'flesh', fleshy(i, (x, y, z) => smooth(5.5, 1.5, hypot(x, z)) * .8)); }
  return shift(s, leans).shade({ reach: 2, dark: .35, rays: 20 });
});

// The good fire: eight great flames in a ring, one for each bowl of a lamp room, lit when its bell has rung.
parts.belfry_fire = levels(l => {
  const s = new Shape(), r = rng(3);
  for (let k = 0; k < 8; k++) { const a = k * PI / 4, x = sin(a) * 4.6, z = cos(a) * 4.6; flame(s, x, 0, z, 2.9 + r() * .7, { lod: l, wide: .2, sway: .12 }); if (l < 2) for (const f of [-1, 1]) flame(s, x + cos(a) * .32 * f, 0, z - sin(a) * .32 * f, 1.5 + r() * .8, { lod: l, wide: .22, sway: .2 }); }
  return s;
});

/* ---------------------------------------------------------------- the hall of vents */
// A pointed opening as a field: half width w, sill, springing at h.
const gap = (w, sill, h, cx = 0) => (x, y) => { x = abs(x - cx); const d = y < h ? x - w : hypot(x + w, y - h) - 2 * w; return max(d, sill - y); };
const burnt = (seed, low = 3) => (x, y, z, nx, ny) => { const soot = clamp(smooth(-.1, .35, fbm(x / 2.6, y / 3.4, z, seed)) * .8 + smooth(low, 0, y) * .55); return mix3(mix3(mul3(ASHEN, .8 + fbm(x * .8, y, z * .8, seed + 3) * .7), SOOT, soot * .93), [1.2, 1.17, 1.1], smooth(.6, .95, ny) * .6); };
const fired = (x, y, z) => { const v = .8 + fbm(x, y, z, 3) * .6; return mix3([.8 * v, .66 * v, .58 * v], SOOT, smooth(-.2, .5, noise(x / 2, y / 3, z, 8)) * .75); };
// A wall of brick in a coat of stone that the fire has blown off in sheets, about 6 m of it along x, its top as `top(x)` in
// whole courses. Returns the shape for one level.
function ruin(l, { wide = 6, thick = .5, top, holes = [], seed = 1, count = 900, course = .62, cell = .17, bare = .12, low }) {
  const s = new Shape(), h = wide / 2 + .03, stone = .9, crest = x => { const i = Math.floor(x / stone + 50); return Math.round((top((i - 50 + .5) * stone) + noise(i * 1.7, seed, 0, 2) * 1.1) / course) * course; };
  const gone = (x, y, z) => smooth(bare, bare + .2, noise(x / 1.7, y / 1.9, z > 0 ? 3 : 8, seed + 6));
  const tall = max(...Array.from({ length: 24 }, (_, i) => crest(-h + (i + .5) / 24 * 2 * h))), open = holes.length ? (x, y) => min(...holes.map(o => o(x, y))) : () => 1e3;
  const f = (x, y, z) => { const j = Math.floor(y / course), chip = .07 * noise(Math.floor(x / stone + (j & 1) * .5) * 3.1, j * 2.3, z > 0 ? 5 : 1, seed), blown = gone(x, y, z) * .22; let d = max(abs(x) - h, abs(z) - thick - chip + blown, y - crest(x) + .1 * noise(x * 2, y, z * 3, seed)); return max(d, -open(x, y) + .06 * noise(x * 3, y * 3, z * 3, seed)); };
  if (l < 2) s.add(carve(f, [-h - .2, -.2, -thick - .3], [h + .2, tall + .3, thick + .3], by(l, cell, cell * 1.7), by(l, count, count * .28 | 0), { error: .025, hard: 38, floor: true }), 'stone', { tint: burnt(seed, low) });
  // (the brick: strips, so that its broken top and its openings follow the coat's; far off they are the whole wall, and `bare` ones among them stand for the brick)
  const m = blank(), red = blank(), t = thick - (l > 1 ? 0 : .13), n = Math.round(wide / by(l, .3, .5, low > 4 ? 1 : .86)), w = 2 * h / n;
  for (let i = 0; i < n; i++) {
    const x0 = -h + i * w, x = x0 + w / 2, y1 = crest(x) - .12, runs = []; let from = null; for (let y = .1; y <= y1 + .19; y += .2) { const solid = y <= y1 && open(x, y) > .04; if (solid && from === null) from = y < .15 ? 0 : y; if (!solid && from !== null) { runs.push([from, min(y, y1)]); from = null; } }
    for (const [a, b] of runs) {
      for (const f of [1, -1]) for (let y = a, q = l > 1 ? max(1, Math.round((b - a) / 1.6)) : 1, k = 0; k < q; k++) { const e = a + (b - a) * (k + 1) / q, p = x0 + (f < 0 ? w : 0), o = x0 + (f < 0 ? 0 : w); face(l > 1 && gone(x, (y + e) / 2, f) > .5 ? red : m, [[p, y, f * t], [o, y, f * t], [o, e, f * t], [p, e, f * t]]); y = e; }
      face(m, [[x0, b, t], [x0 + w, b, t], [x0 + w, b, -t], [x0, b, -t]]); if (a) face(m, [[x0, a, -t], [x0 + w, a, -t], [x0 + w, a, t], [x0, a, t]]);
    }
  }
  s.add(m, l > 1 ? 'stone' : 'brick', { tint: l > 1 ? burnt(seed, low) : fired }); if (l > 1) s.add(red, 'stone', { tint: (...p) => mul3(fired(...p), [.5, .42, .36]) }); return s;
}
const lit = (s, reach = 1.6) => s.shade({ reach, dark: .3, rays: 24 });
parts.ash_wall_a = levels(l => lit(ruin(l, { seed: 3, top: x => 9.4 - abs(x - .6) * .5, holes: [gap(1.15, 2.6, 5.6)], count: 1250 })));
parts.ash_wall_b = levels(l => lit(ruin(l, { seed: 11, top: x => 5.6 + x * 1.1, holes: [gap(1.15, 2.6, 5.6)], count: 1000 })));
parts.ash_wall_c = levels(l => lit(ruin(l, { seed: 17, top: x => 7 + 3 * smooth(-1.5, -2.9, x) - 3.4 * smooth(.2, 2.4, x), count: 900, bare: 0 })));
parts.ash_wall_low = levels(l => lit(ruin(l, { seed: 23, top: x => 1.7 + 1.5 * smooth(1, 3, x) + smooth(-1.8, -3, x), count: 460 })));

// Heat lines on a wall's face, thin and bright: list of [x0, y0, x1, y1, w], lying at z.
const cinders = (s, l, list, z) => { if (l > 1) return; const m = blank(); list.forEach(([x0, y0, x1, y1, w], i) => { const n = by(l, 7, 3), at = k => { const x = lerp(x0, x1, k) + .35 * noise(k * 4, i * 3, 0, 5) * sin(k * PI), y = lerp(y0, y1, k), q = w * sin(PI * clamp(k * .94 + .03)); return [[x - q, y, z], [x + q, y, z]]; }; for (let k = 0; k < n; k++) { const [a, b] = at(k / n), [c, d] = at((k + 1) / n); face(m, z > 0 ? [a, b, d, c] : [b, a, c, d]); } }); s.add(m, 'bone', { tint: CINDER, glow: .7 }); };

// The front: a gable with a door 5 m wide and over it an eye that looks out, its iris still hot.
parts.ash_portal = levels(l => {
  const eye = (x, y) => { x = abs(x); y -= 11.2; return max(hypot(x, y + 1.65) - 2.6, hypot(x, y - 1.65) - 2.6); }, s = ruin(l, { wide: 16, thick: .75, seed: 31, cell: .24, count: 2300, bare: .2, low: 5, course: .7, top: x => x < 0 ? 15.6 + x * .95 : 15.2 - x * 1.5 - 1.5 * smooth(2, 3, x), holes: [gap(2.5, -1, 4.6), eye] });
  if (l < 2) {
    for (const [w, z, q] of l ? [[2.75, .8, .24]] : [[2.62, .78, .16], [3, .92, .2], [2.62, -.78, .16]]) { const p = pointed(w, 4.6, by(l, 14, 8)); s.add(rod([[w, 0, z], ...p, [-w, 0, z]].map(v => [v[0], v[1], v[2] ?? z].slice(0, 2).concat(z)), q, by(l, 6, 4)), 'stone', { tint: burnt(5) }); }
    s.add(sheet((u, v) => { const x = (u - .5) * 4, y = (v - .5) * 2, k = sqrt(max(0, 1 - (x / 2) ** 2)); return [x, 11.2 + y * k * .92, .05]; }, 10, 3), 'iron', { tint: (x, y) => mix3([.12, .1, .1], CINDER, smooth(.95, .75, hypot(x, y - 11.2)) * smooth(.3, .42, hypot(x, y - 11.2))), glow: 0 });
    for (const z of [.12, -.02]) s.add(lathe([[.34, 0], [.92, 0]], by(l, 16, 8), {}), 'bone', { at: [0, 11.2, z], rot: [z > 0 ? PI / 2 : -PI / 2, 0, 0], tint: (x, y) => mul3(CINDER, .7 + .3 * noise(x * 4, y * 4, 0, 3)), glow: .65 });
  }
  return lit(s, 2.4);
});

// One arch of the hall's vault still stands over it, carrying burnt rafters; another gave way on one side.
const vaulting = (l, broken) => {
  const s = new Shape(), n = by(l, 20, 10, 6), w = 6.25, line = pointed(w, 6.6, n, 1.35).reverse(), p = broken ? line.slice(0, Math.ceil(n * .62)) : line, r = rng(5);
  for (const f of broken ? [-1, 1] : [-1, 1]) { const h = broken && f > 0 ? 3.4 : 6.7; s.add(box(1.15, h, 1.3, l ? 0 : .1), 'stone', { at: [f * 6.5, 0, 0], tint: burnt(41 + f) }); if (l < 2) { for (const z of [-.45, 0, .45]) s.add(cylinder(.2, h - .2, by(l, 7, 4), { caps: false }), 'stone', { at: [f * 5.9, .2, z], tint: burnt(43) }); s.add(box(1.5, .55, 1.7, l ? 0 : .08), 'stone', { at: [f * 6.4, 0, 0], tint: burnt(44) }); if (h > 6) s.add(box(1.5, .4, 1.6, l ? 0 : .06), 'stone', { at: [f * 6.3, 6.4, 0], tint: burnt(44) }); } }
  // stones of the arch, each its own wedge, some slipped
  for (let i = 0; i + 1 < p.length; i++) { const [x0, y0] = p[i], [x1, y1] = p[i + 1], a = atan2(y1 - y0, x1 - x0), len = hypot(x1 - x0, y1 - y0), slip = l ? 0 : r.range(-.07, .07); s.add(box(len * (l ? 1.02 : .985), .95, by(l, r.range(.8, .98), .9), l ? 0 : .05), 'stone', { at: [(x0 + x1) / 2 + sin(a) * -(slip - .1), (y0 + y1) / 2 + cos(a) * (slip - .1), 0], rot: [0, 0, a], tint: burnt(50 + (i % 3)) }); }
  // rafters over it
  const beam = (a, b, q) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], len = hypot(...d), pts = l ? [0, 1] : [0, .33, .66, 1]; s.add(tube(pts.map(k => [a[0] + d[0] * k + (k % 1 ? r.range(-.1, .1) : 0), a[1] + d[1] * k - sin(k * PI) * .18, a[2] + d[2] * k, q * (k === 1 ? .55 : 1)]), 4, { cap: true, twist: 0 }), 'planks', { tint: (x, y, z) => mix3(CHAR, CINDER, smooth(.5, 0, hypot(x - b[0], y - b[1], z - b[2])) * .9), glow: (x, y, z) => .7 * smooth(.45, 0, hypot(x - b[0], y - b[1], z - b[2])) }); };
  if (!broken) for (const [x, y, z, x1, y1, z1] of [[-6.4, 8.4, .2, -1.2, 14.9, .3], [6.4, 8.4, -.2, 1.9, 14.1, -.2], [-4.6, 11.2, -.4, -4.2, 11, 3.1], [-2, 14, -.4, -2.1, 13.6, -2.7], [3.6, 12.4, -.4, 3.9, 12, 2.1]]) beam([x, y, z], [x1, y1, z1], .24);
  else beam([-6.3, 8.2, .1], [-2.6, 13, .4], .24);
  return lit(s);
};
parts.ash_arch = levels(l => vaulting(l, false)); parts.ash_arch_broken = levels(l => vaulting(l, true));

// A round of iron over the fire below: a kerb of cracked wedges, bars bent by the heat, the bed glowing under them.
parts.vent_grate = levels(l => {
  const s = new Shape(), r = rng(12), n = by(l, 13, 8);
  if (l < 2) for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU / n * 1.62 * r.range(.86, .97); s.add(box(w, r.range(.13, .2), .46, l ? 0 : .035), 'stone', { at: [sin(a) * 1.6, 0, cos(a) * 1.6], rot: [r.range(-.05, .05), a, r.range(-.04, .04)], tint: mix3(mul3(ASHEN, .5), SOOT, r.range(.2, .8)) }); }
  else s.add(lathe([[1.84, 0], [1.8, .16], [1.4, .16], [1.36, .06]], 9), 'stone', { tint: mul3(ASHEN, .3) });
  s.add(lathe([[1.42, .035], [.8, .045], [0, .05]], by(l, 14, 9, 7)), 'bone', { tint: (x, y, z) => mul3(CINDER, clamp(.42 + 1.1 * noise(x * 2.4, 0, z * 2.4, 4), .1, 1)), glow: (x, y, z) => .5 * clamp(.45 + 1.2 * noise(x * 2.4, 0, z * 2.4, 4)) });
  const bars = by(l, 9, 5, 0); for (let i = 0; i < bars; i++) { const x = ((i + .5) / bars - .5) * 2.7, d = sqrt(1.5 ** 2 - x * x), sag = .05 * noise(i * 2.1, 0, 0, 3); s.add(rod([[x, .15, -d], [x + sag, .13 + sag, 0], [x, .15, d]], .045, by(l, 4, 3)), 'rock', { tint: [.62, .52, .42] }); }
  const hoop = by(l, 13, 8, 0); if (hoop) s.add(rod(Array.from({ length: hoop + 1 }, (_, i) => [sin(i / hoop * TAU) * .75, .19, cos(i / hoop * TAU) * .75]), .05, by(l, 4, 3)), 'rock', { tint: [.5, .44, .38] });
  return lit(s, .5);
});

/* ---------- those who stayed ---------- */
// A burnt body as a field: joints given as points, the flesh gone to cinder and dusted with ash.
const body = ({ hip, neck, head, arms, legs, q = 1 }) => S.blend(.07 * q,
  S.limb(hip, [lerp(hip[0], neck[0], .55), lerp(hip[1], neck[1], .55), lerp(hip[2], neck[2], .55)], .155 * q, .15 * q), S.limb([lerp(hip[0], neck[0], .5), lerp(hip[1], neck[1], .5), lerp(hip[2], neck[2], .5)], neck, .17 * q, .1 * q),
  S.limb(neck, head, .06 * q, .07 * q), S.ellipsoid([.095 * q, .125 * q, .115 * q], head), ...arms.flatMap(([a, b, c]) => [S.sphere(.075 * q, a), S.limb(a, b, .06 * q, .046 * q), S.limb(b, c, .046 * q, .034 * q), S.sphere(.05 * q, c)]), ...legs.flatMap(([a, b, c]) => [S.limb(a, b, .1 * q, .066 * q), S.limb(b, c, .066 * q, .045 * q), S.ellipsoid([.05 * q, .045 * q, .11 * q], [c[0], max(.045, c[1]), c[2] + .06])]));
const coal = seed => ({ tint: (x, y, z, nx, ny) => { const crack = smooth(.09, .02, abs(noise(x * 5.2, y * 5.2, z * 5.2, seed))) * smooth(.3, .5, noise(x * 1.7, y * 1.7, z * 1.7, seed + 2) + .28); return mix3(mix3(mul3([.2, .19, .195], .7 + fbm(x * 6, y * 6, z * 6, seed) * .8), [1.25, 1.22, 1.15], smooth(.35, .85, ny) * .85), CINDER, crack * .9); }, glow: (x, y, z) => .55 * smooth(.09, .02, abs(noise(x * 5.2, y * 5.2, z * 5.2, seed))) * smooth(.3, .5, noise(x * 1.7, y * 1.7, z * 1.7, seed + 2) + .28) });
const seated = (x, how) => { const at = p => [p[0] + x, p[1], p[2]]; const B = {
  bowed: { hip: [0, .58, -.12], neck: [.02, 1.02, .14], head: [.03, 1.08, .31], arms: [[[-.17, .96, .12], [-.24, .72, .28], [-.09, .74, .44]], [[.19, .96, .12], [.24, .72, .3], [.08, .76, .46]]], legs: [[[-.1, .54, 0], [-.12, .56, .42], [-.12, .06, .4]], [[.1, .54, 0], [.12, .56, .42], [.13, .06, .44]]] },
  hands: { hip: [0, .58, -.14], neck: [0, 1.05, .06], head: [0, 1.12, .2], arms: [[[-.17, .98, .05], [-.21, .76, .3], [-.05, 1.1, .31]], [[.17, .98, .05], [.2, .76, .3], [.05, 1.1, .32]]], legs: [[[-.1, .54, 0], [-.13, .56, .42], [-.14, .06, .36]], [[.1, .54, 0], [.12, .56, .42], [.12, .06, .4]]] },
  back: { hip: [0, .58, -.02], neck: [-.05, 1.12, -.2], head: [-.1, 1.27, -.24], arms: [[[-.23, 1.04, -.18], [-.38, .82, .02], [-.3, .62, .22]], [[.14, 1.06, -.2], [.44, 1.02, -.3], [.62, .94, -.3]]], legs: [[[-.1, .54, 0], [-.15, .54, .44], [-.2, .06, .52]], [[.1, .54, 0], [.14, .56, .42], [.16, .06, .3]]] }
}[how]; return body({ hip: at(B.hip), neck: at(B.neck), head: at(B.head), arms: B.arms.map(a => a.map(at)), legs: B.legs.map(a => a.map(at)) }); };
const pewBoards = (s, l, seed) => { const char = (x, y, z) => mix3(CHAR, CINDER, smooth(1.12, 1.3, abs(x) + .25 * noise(y * 4, z * 4, seed, 3)) * .8); const o = { tint: char, glow: (x, y, z) => .5 * smooth(1.16, 1.3, abs(x) + .25 * noise(y * 4, z * 4, seed, 3)) };
  for (const f of [-1, 1]) s.add(box(.09, f < 0 ? 1.08 : .9, .56, 0), 'planks', { at: [f * 1.2, 0, -.06], ...o }); for (const [y, h, z, d] of [[.44, .07, .02, .46], [.62, .2, -.29, .05], [.88, .2, -.32, .05]]) { for (const [x, w] of l > 1 ? [[0, 2.5]] : [[-1.12, .26], [0, 1.98], [1.12, .26]]) s.add(box(w, h, d, 0), 'planks', { at: [x, y, z], ...(l > 1 ? { tint: CHAR } : o) }); } };
parts.burnt_pew = levels(l => {
  const s = new Shape(); pewBoards(s, l, 3); const three = S.rough(S.union(seated(-.78, 'bowed'), seated(-.12, 'hands'), seated(.62, 'back')), .02, .12, 4, 2);
  s.add(carve(three, [-1.3, -.03, -.62], [1.36, 1.46, .74], by(l, .044, .066, .13), by(l, 2100, 560, 130), { error: .03, floor: true }), 'rock', coal(3)); return lit(s, .7);
});
parts.burnt_pew_b = levels(l => {
  const s = new Shape(); pewBoards(s, l, 9); s.add(carve(S.rough(S.union(seated(.7, 'bowed'), seated(-.5, 'back')), .02, .12, 8, 2), [-1.3, -.03, -.62], [1.4, 1.46, .74], by(l, .044, .066, .13), by(l, 1500, 400, 100), { error: .03, floor: true }), 'rock', coal(9)); return lit(s, .7);
});
// Those who got as far as the yard: one on her knees, one still crawling to the tower.
parts.burnt_kneel = levels(l => { const s = new Shape(), f = body({ hip: [0, .42, -.2], neck: [.02, .92, -.02], head: [.03, 1.02, .13], arms: [[[-.18, .86, -.02], [-.3, .66, .22], [-.07, .98, .24]], [[.18, .86, -.02], [.29, .64, .2], [.08, .96, .25]]], legs: [[[-.1, .36, -.14], [-.15, .08, .2], [-.13, .06, -.34]], [[.1, .36, -.14], [.16, .08, .16], [.14, .06, -.36]]] }); s.add(carve(S.rough(f, .02, .12, 3, 2), [-.5, -.03, -.6], [.5, 1.26, .5], by(l, .04, .06, .11), by(l, 860, 300, 80), { error: .03, floor: true }), 'rock', coal(14)); return lit(s, .6); });
parts.burnt_crawl = levels(l => { const s = new Shape(), f = body({ hip: [0, .2, -.35], neck: [.04, .4, .18], head: [.08, .5, .36], arms: [[[-.16, .38, .14], [-.32, .3, .42], [-.2, .06, .62]], [[.22, .36, .16], [.3, .34, .56], [.26, .3, .98]]], legs: [[[-.1, .18, -.4], [-.22, .1, -.82], [-.16, .06, -1.26]], [[.1, .18, -.4], [.3, .14, -.62], [.24, .06, -1.02]]] }); s.add(carve(S.rough(f, .02, .12, 5, 2), [-.55, -.03, -1.45], [.55, .72, 1.12], by(l, .042, .06, .12), by(l, 1000, 300, 80), { error: .03, floor: true }), 'rock', coal(21)); return lit(s, .6); });

/* ---------- ash and fallen things ---------- */
const ashy = (seed, hot = 0) => ({ tint: (x, y, z, nx, ny) => mix3(mul3([.62, .61, .6], .75 + fbm(x * .9, y, z * .9, seed) * .8 + .3 * smooth(.7, 1, ny)), SOOT, smooth(.1, .5, noise(x * .7, 2, z * .7, seed)) * .7) });
// A dune of ash: steep on the lee side; lip of finer stuff along its crest.
const dune = (l, w, h, d, seed) => { const nu = by(l, 14, 8, 5), nv = by(l, 9, 6, 4); return sheet((u, v) => { const a = (u - .5) * 2, b = (v - .5) * 2, k = max(0, 1 - a * a - b * b * .98), crest = .25 * sin(a * 2.2 + seed), up = b < crest ? smooth(-1.05, crest, b) : smooth(1.02, crest, b) ** 1.6; return [a * w / 2 * (1 - .12 * b * b), min(1, k * 1.9) ** .8 * up * h * (1 + .3 * noise(a * 2, b * 2, seed, 3)) - .05, -b * d / 2 * (1 - .1 * a * a)]; }, nu, nv, { width: w, height: d, double: false }); };
parts.ash_dune = levels(l => { const s = new Shape(); s.add(dune(l, 7, 1.15, 4.6, 1), 'earth', ashy(3)); return s.shade({ reach: 1.2, dark: .6, rays: 16 }); });
parts.ash_drift = levels(l => { const s = new Shape(); s.add(sheet((u, v) => { const a = (u - .5) * 2, k = max(0, 1 - a * a); return [a * 2.9, k ** .7 * (1 - v) ** 1.9 * 1.5 * (1 + .35 * noise(a * 2.2, v * 2, 5, 3)) - .04, v * 2.3 * (.5 + .5 * k) + .1 * noise(a * 3, v, 1, 4)]; }, by(l, 12, 7, 4), by(l, 6, 4, 3), { width: 5.8, height: 2.4, double: false }), 'earth', ashy(6)); return s.shade({ reach: 1.2, dark: .6, rays: 16 }); });
parts.charred_beam = levels(l => { const s = new Shape(), r = rng(6), n = by(l, 7, 3, 1); for (const [z, len, q, y, a] of by(l, [[0, 7, .24, .22, 0], [.7, 4.6, .19, .18, .14]], [[0, 7, .24, .22, 0], [.7, 4.6, .19, .18, .14]], [[0, 7, .24, .22, 0]])) s.add(tube(Array.from({ length: n + 1 }, (_, i) => { const x = (i / n - .5) * len; return [x * cos(a), y + (l ? 0 : r.range(-.03, .03)), z + x * sin(a), q * (i === n ? .5 : r.range(.86, 1.05))]; }), 4, { cap: true }), 'planks', { tint: (x, y, zz) => mix3(mix3(CHAR, [1, .98, .92], smooth(.05, .3, y - .2) * .5), CINDER, smooth(len / 2 - .7, len / 2, x) + .8 * smooth(.42, .55, noise(x * 2.2, y * 4, zz * 4, 7))), glow: (x, y, zz) => .6 * max(smooth(len / 2 - .6, len / 2, x), smooth(.45, .6, noise(x * 2.2, y * 4, zz * 4, 7))) }); return lit(s, .8); });
// What came down: blocks and brick with the embers still between them.
parts.ember_heap = levels(l => { const s = new Shape(), r = rng(9), n = by(l, 22, 22, 7); s.add(lathe([[1.5, .02], [1, .36], [0, .62]], by(l, 10, 7, 5)), 'earth', { tint: (x, y, z) => mix3([.22, .21, .21], CINDER, smooth(.05, .5, noise(x * 2.3, y * 2, z * 2.3, 4))), glow: (x, y, z) => .6 * smooth(.1, .55, noise(x * 2.3, y * 2, z * 2.3, 4)) });
  for (let i = 0; i < n; i++) { const a = i * 2.4, q = 1.5 * sqrt((i + .5) / n), k = by(l, 1, 1, 1.7) * r.range(.34, .72); s.add(box(k * 1.3, k * .8, k, l || k < .5 ? 0 : .05), i % 4 ? 'stone' : 'brick', { at: [sin(a) * q, (1 - q / 1.6) * .62 - .08, cos(a) * q * .85], rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], tint: mix3(mul3(ASHEN, r.range(.5, 1)), SOOT, r.range(0, .7)) }); } return lit(s, .9); });

/* ---------------------------------------------------------------- chains */
// A link standing along y, `p` metres from its neighbours', of a bar of radius q; turned a quarter when `turn`.
const link = (p, q, wide, n, seg, turn) => {
  const m = blank(), h = p / 2 + q - wide / 2, mid = Array.from({ length: n }, (_, i) => { const a = (i + .5) / n * TAU; return [cos(a) * wide / 2, sin(a) * wide / 2 + Math.sign(sin(a)) * h]; }); let run = 0;
  for (let i = 0; i <= n; i++) {
    const [x, y] = mid[i % n], [ax, ay] = mid[(i + n - 1) % n], [bx, by] = mid[(i + 1) % n], d = hypot(bx - ax, by - ay), ox = (by - ay) / d, oy = -(bx - ax) / d; if (i) run += hypot(x - ax, y - ay);
    for (let k = 0; k <= seg; k++) { const t = k / seg * TAU, c = cos(t), e = sin(t); m.p.push(x + ox * c * q, y + oy * c * q, e * q); m.n.push(ox * c, oy * c, e); m.uv.push(k / seg, run); if (i < n && k < seg) { const o = i * (seg + 1) + k, j = o + seg + 1; m.i.push(o, j, o + 1, o + 1, j, j + 1); } }
  }
  return turn ? put(m, { rot: [0, PI / 2, 0] }) : m;
};
const rusty = (x, y, z, nx, ny) => mul3(mix3([.72, .66, .62], [.42, .5, .5], smooth(.1, .5, noise(x * 1.4, y * 1.4, z * 1.4, 4))), .75 + .35 * noise(x * 3, y * 3, z * 3, 7));

// The chain of the great bell, as thick as a man: eight metres of it, links a metre apart, its foot at the origin.
parts.bell_chain = levels(l => { const s = new Shape(); for (let i = 0; i < 8; i++) s.add(link(1, .15, .64, by(l, 10, 8, 4), by(l, 6, 4, 3), i & 1), 'iron', { at: [0, i + .5, 0], tint: rusty }); return s.shade({ reach: .6, dark: .4, ground: false, rays: 20 }); });
// A few of its links that broke off long ago.
parts.great_links = levels(l => { const s = new Shape(), r = rng(14); let x = -3; for (let i = 0; i < 7; i++) { const lie = i % 2; s.add(link(1, .15, .64, by(l, 10, 6, 4), by(l, 6, 4, 3), 0), 'iron', { at: [x, lie ? .3 : .17, .5 * sin(i * .9)], rot: [lie ? .35 : PI / 2 - .06, 0, PI / 2 + cos(i * .9) * .4], tint: rusty }); x += .97; } return lit(s, .7); });
// From a winch's mast to the tower, high over the yards: 43 m along z, the far end (-z) 21 m the higher.
const SPAN = 43.2, RISE = 20.8, cable = k => [0, 1.1 + RISE * k - 4.4 * k * (1 - k) * 1.35, SPAN / 2 - SPAN * k];
parts.guide_chain = levels(l => {
  const s = new Shape(); if (l) { const n = by(l, 0, 22, 9); s.add(tube(Array.from({ length: n + 1 }, (_, i) => [...cable(i / n), l > 1 ? .09 : .075]), 3, { cap: false }), 'iron', { tint: rusty }); return s; }
  const n = 82; for (let i = 0; i < n; i++) { const a = cable(i / n), b = cable((i + 1) / n), p = hypot(b[1] - a[1], b[2] - a[2]); s.add(link(p, .05, .26, 6, 3, i & 1), 'iron', { at: [0, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], rot: [-atan2(a[2] - b[2], b[1] - a[1]), 0, 0], tint: rusty }); } return s;
});

/* ---------------------------------------------------------------- the great bell */
// One for all four belfries. Hangs: its origin is the top of its loops, its lip 2.6 m lower, 2.6 m wide. Round its waist hands
// reach up, an eye in each palm; round its shoulder eyes, most of them worn shut.
const BELL = [[1.3, -2.6], [1.29, -2.48], [1.2, -2.34], [1.06, -2.1], [.93, -1.78], [.85, -1.4], [.8, -1.05], [.76, -.86], [.66, -.7], [.42, -.58], [0, -.54]], bellAt = y => { for (let k = 1; k < BELL.length; k++) if (y <= BELL[k][1]) return lerp(BELL[k - 1][0], BELL[k][0], clamp((y - BELL[k - 1][1]) / (BELL[k][1] - BELL[k - 1][1]))); return 0; };
const bronze = (x, y, z, nx, ny, nz) => { const th = atan2(x, z), run = smooth(.05, .5, noise(th * 5, y * .5, 0, 3)), worn = smooth(-.1, .5, noise(x * 3, y * 3, z * 3, 9)); return mix3(mix3(mul3(BRONZE, .9 + .3 * worn), [.22, .42, .36], run * .8 * (1 - .5 * worn)), [.8, .68, .36], smooth(-2.35, -2.55, y) * .4); };
const HAND = [[-.13, .1, -.27, .36, .044], [-.075, .17, -.1, .52, .042], [0, .19, 0, .57, .044], [.072, .17, .095, .5, .042], [.125, .13, .185, .39, .036]];
const hand = (count, cell) => { const palm = S.ellipsoid([.15, .19, .075], [0, 0, 0]), eye = S.both(S.sphere(.16, [0, -.105, .015]), S.sphere(.16, [0, .125, .015])); return carve(S.cut(S.union(S.blend(.035, palm, S.limb([0, -.1, 0], [0, -.42, -.02], .085, .1), ...HAND.map(([x, y, x1, y1, q]) => S.limb([x, y, 0], [x1, y1, 0], q * 1.15, q * .8))), S.both(S.torus(.0001, .1, [0, 0, .06]), S.limb([-.09, .01, .085], [.09, .01, .085], .042))), S.sphere(.022, [0, .01, .128])), [-.36, -.46, -.02], [.3, .66, .16], cell, count, { error: .04 }); };
parts.bell_great = levels(l => {
  const s = new Shape(), seg = by(l, 28, 18, 10), out = l > 1 ? [BELL[0], BELL[2], BELL[4], BELL[7], BELL[9], BELL[10]] : BELL, into = [[0, -.72], [.4, -.8], [.62, -1], [.74, -1.6], [.9, -2.1], [1.12, -2.45], [1.24, -2.6]].filter((p, i) => !l || i % 2 === 0);
  s.add(warp(lathe(out, seg, { hard: 50 }), (x, y, z) => { const a = atan2(x, z), n = max(0, noise(a * 3, 1, 0, 8) - .45); return y < -2.4 ? [x * (1 - n * .08), y + n * .12, z * (1 - n * .08)] : [x, y, z]; }, 50), 'bone', { tint: bronze });
  s.add(lathe(into, by(l, 16, 12, 8), { hard: 180 }), 'bone', { tint: (x, y, z) => mul3([.3, .33, .26], .6 + smooth(-1.6, -2.6, y) * .5) });
  if (l < 2) for (const [y, q] of l ? [[-2.16, .045], [-.93, .04]] : [[-2.3, .03], [-2.2, .045], [-2.1, .025], [-1, .025], [-.92, .04]]) s.add(tube(Array.from({ length: seg + 1 }, (_, i) => { const a = i / seg * TAU, r = bellAt(y) + .01; return [sin(a) * r, y, cos(a) * r, q]; }), 3, { cap: false }), 'bone', { tint: bronze });
  // the hands, wrapped on its waist, each a little otherwise; one struck smooth
  const h = l > 1 ? null : hand(by(l, 180, 80), by(l, .022, .036)), r = rng(5);
  for (let i = 0; i < 7 && h; i++) { const a0 = i / 7 * TAU, tilt = r.range(-.12, .12), f = i % 2 ? -1 : 1, k = i === 4 ? .35 : r.range(.85, 1.05), m = warp(i % 2 ? put(h, { scale: [-1, 1, 1] }) : h, (x, y, z) => { const X = x * cos(tilt) - y * sin(tilt), y1 = -1.6 + (x * sin(tilt) + y * cos(tilt)) * 1.04, rr = bellAt(y1) + max(-.02, z * k), a = a0 + X * 1.42 / bellAt(y1); return [sin(a) * rr, y1, cos(a) * rr]; }, 60); s.add(m, 'bone', { tint: (x, y, z, ...n) => { const c = bronze(x, y, z, ...n), up = hypot(x, z) - bellAt(y); return mix3(mul3(c, .6), mix3(mul3(c, 1.5), [.74, .62, .34], .45), smooth(.01, .08, up)); } }); }
  if (!l) for (let i = 0; i < 14; i++) { const a = (i + .5) / 14 * TAU, y = -.78, q = bellAt(y) + .012, open = i % 5 === 2 ? 1 : .45; s.add(lathe([[.075, 0], [0, .04]], 6), 'bone', { at: [sin(a) * q, y, cos(a) * q], rot: [PI / 2 - .5, a, 0], scale: [1.15, 1, .62 * open + .3], tint: mul3(BRONZE, 1.3) }); }
  // the loops it hangs by, and for a tongue somebody's thigh
  for (const [a, w] of by(l, [[0, 1], [PI / 3, .8], [-PI / 3, .8]], [[0, 1], [PI / 2, .8]], [[0, 1]])) s.add(rod(Array.from({ length: by(l, 8, 5, 4) }, (_, i, v) => { const k = i / (by(l, 8, 5, 4) - 1) * PI; return [cos(a) * cos(k) * .3 * w, -.62 + sin(k) * .52, -sin(a) * cos(k) * .3 * w]; }), .085, by(l, 5, 4, 3)), 'bone', { tint: mul3(BRONZE, .8) });
  s.add(tube([[0, -.75, 0, .05], [0, -1.05, 0, .085], [.01, -1.2, 0, .06], [.02, -1.9, .01, .058], [.02, -2.2, .02, .09], [.02, -2.45, .02, .15], [.02, -2.62, .02, .13], [.02, -2.72, .02, .03]].filter((p, i) => !l || i !== 2 && i !== 4), by(l, 7, 5, 4)), 'bone', { tint: [.95, .9, .8] });
  return s.shade({ reach: .8, dark: .34, ground: false, rays: 28 });
});

/* ---------------------------------------------------------------- the tower of Chains */
// Four legs of giants' bones lean together, part again and close as a crown of ribs round the light. The first stands where the
// artery comes in (P.ARTERIES[1]); the others a quarter turn on. Hoops of iron hold them; the bell hangs in the middle.
const A0 = -1.0175, SPREAD = [[-2, 8.8], [0, 8.6], [6, 7.2], [14, 5.6], [24, 4.5], [33, 4], [40, 4.4], [46, 5.8], [51, 6.7], [55, 6.2], [58, 4.6], [61, 2]], out = y => (curve(SPREAD, y - 1.6) + curve(SPREAD, y) + curve(SPREAD, y + 1.6)) / 3;
const polar = (a, r, y) => [sin(a) * r, y, cos(a) * r], oldBone = (x, y, z, nx, ny) => { const v = .82 + fbm(x * .7, y * .25, z * .7, 6) * .7, drip = smooth(.05, .5, noise(x * 1.4, y * .14, z * 1.4, 9)); return mix3(mix3([1.12 * v, 1.06 * v, .94 * v], [.4, .33, .26], drip * .75), [.3, .26, .22], smooth(3, 0, y) * .6); };
const femur = (l, len, q, seed) => { const h = len / 2; const f = S.rough(S.blend(.55 * q, S.limb([0, -h + 1.2, 0], [.1 * q, 0, .22 * q], .8 * q, .6 * q), S.limb([.1 * q, 0, .22 * q], [0, h - 1.2, 0], .6 * q, .78 * q), S.ellipsoid([.95 * q, .85 * q, .9 * q], [-.62 * q, -h + .75, -.1]), S.ellipsoid([.95 * q, .85 * q, .95 * q], [.62 * q, -h + .75, -.1]), S.sphere(.98 * q, [-.45 * q, h - .85, .1]), S.ellipsoid([.8 * q, 1.05 * q, .75 * q], [.75 * q, h - 1.3, -.05])), .1, 1.1, seed, 2); return carve(f, [-2 * q, -h - .2, -1.5 * q], [2 * q, h + .3, 1.5 * q], by(l, .3, .42, .8), by(l, 520, 170, 46), { error: .04 }); };
const HOOPS = [10.6, 20.9, 30.6, 41, 49.4];
const horn = (j, k) => { const y = lerp(40.4, [60.4, 57.2, 59.2, 50.6][j], k); return [...polar(A0 + j * PI / 2 + .1 * sin(k * 4 + j), out(y) + .25, y), lerp(.72, j === 3 ? .5 : .07, k ** 1.4)]; };
parts.chains_tower = levels(l => {
  const s = new Shape(), r = rng(77), iron = { tint: rusty }, low = femur(l, 21.6, 1.12, 3), high = femur(l, 20.6, .9, 8);
  for (let j = 0; j < 4; j++) {
    const a = A0 + j * PI / 2, stand = (m, y0, turn) => { const M = put(m, { rot: [0, turn, 0] }); return warp(M, (x, y, z) => { const Y = y0 + y, d = out(Y), X = x * cos(a) + (z + d) * sin(a), Z = -x * sin(a) + (z + d) * cos(a); return [X, Y, Z]; }, 60); };
    s.add(stand(low, 10.4, j * 2.1), 'bone', { tint: oldBone }); s.add(stand(high, 30.8, j * 1.7 + .5), 'bone', { tint: oldBone });
    const n = by(l, 16, 9, 5); s.add(tube(Array.from({ length: n + 1 }, (_, i) => horn(j, i / n)), by(l, 8, 5, 3)), 'bone', { tint: oldBone });
    for (const y of [20.9, 41]) { const p = polar(a, out(y), y - .9); s.add(lathe([[1.3, 0], [1.42, .1], [1.34, .3], [1.34, 1.5], [1.42, 1.7], [1.25, 1.8]].filter((q, i) => l < 1 || i % 2 === 0 || i === 5), by(l, 12, 8, 5), { hard: 30 }), 'iron', { at: p, scale: y > 30 ? [.82, 1, .82] : 1, ...iron }); }
    if (l < 2) { const f = polar(a, 8.55, 0); s.add(lathe([[2.1, 0], [2, .5], [1.7, .75], [0, .8]], by(l, 9, 6), { hard: 20 }), 'stone', { at: f, tint: (x, y, z) => mul3([.8, .82, .82], .7 + fbm(x, y, z, 5) * .7) }); }
  }
  // the smaller ribs of the crown
  for (let i = 0; i < 8; i++) { if (i % 2 === 0 && l > 1) continue; const a = A0 + PI / 4 + (i >> 1) * PI / 2 + (i & 1 ? .26 : -.26), top = 54 + r() * 3.4, n = by(l, 8, 5, 3); s.add(tube(Array.from({ length: n + 1 }, (_, k) => { const y = lerp(48.8, top, k / n); return [...polar(a + .05 * sin(k), out(y) + .1 - smooth(.5, 1, k / n) * .9, y), lerp(.3, .05, k / n)]; }), by(l, 5, 4, 3)), 'bone', { tint: oldBone }); }
  // hoops, and between them ribs that lean together in pointed arches
  HOOPS.forEach((y, h) => {
    const n = by(l, 24, 16, 8), d = out(y) + (h === 4 ? .2 : .75); s.add(tube(Array.from({ length: n + 1 }, (_, i) => [...polar(i / n * TAU, d, y + .06 * sin(i * 1.7)), by(l, .26, .26, .3)]), by(l, 4, 4, 3), { cap: false }), 'iron', iron);
    if (l || h > 3) return; s.add(tube(Array.from({ length: n + 1 }, (_, i) => [...polar(i / n * TAU, d + .02, y + .52), .11]), 3, { cap: false }), 'iron', iron); for (let i = 0; i < 24; i++) { const a = (i + .5) / 24 * TAU; s.add(box(.14, .5, .1, 0), 'iron', { at: polar(a, d, y), rot: [0, a, 0], ...iron }); }
  });
  for (let h = 0; h < 4 - (l > 1); h++) for (let j = 0; j < 4; j++) { const y0 = HOOPS[h], y1 = HOOPS[h + 1], a = A0 + j * PI / 2, mid = polar(a + PI / 4, out(y1) + .5, y1); if (h === 1 && j === 2 || h === 2 && j === 0) continue; for (const f of [0, 1]) { if (h === 0 && j === 3 && f) continue; const n = by(l, 6, 4, 2); s.add(tube(Array.from({ length: n + 1 }, (_, i) => { const k = i / n, u = PI / 4 * (1 - sqrt(max(0, 1 - k * k * .98))) / .86, y = lerp(y0 + .3, y1 + .3, k); return [...polar(a + PI / 4 + (f ? 1 : -1) * (PI / 4 - min(u, PI / 4)), out(y) + .5, y), lerp(.3, .13, k) * by(l, 1, 1, 1.3)]; }), by(l, 5, 4, 3), { cap: false }), 'bone', { tint: oldBone }); } }
  // the deck under the wheel: planks laid round a well for the chain, some fallen
  for (let i = 0, n = by(l, 26, 12, 0); i < n; i++) { const a = i / n * TAU; if (!l && (i === 7 || i === 8 || i === 19)) continue; s.add(box(TAU * 3.2 / n * .93, .1, 2.9, 0), 'planks', { at: polar(a, 3.15, 41.3 + r.range(-.05, .05)), rot: [r.range(-.03, .03), a, 0], tint: mul3([.7, .66, .62], r.range(.6, 1.1)) }); }
  // the wheel the chain runs over, on two trestles; what comes off it goes down to the drum
  const W = A0 + PI / 4, at = (x, y, z) => { const p = polar(W, x, y), q = polar(W + PI / 2, z, 0); return [p[0] + q[0], y, p[2] + q[2]]; }, turned = W - PI / 2, seg = by(l, 20, 12, 7), WY = 47.1;
  s.add(put(lathe([[1.28, -.32], [1.62, -.3], [1.62, -.2], [1.42, -.12], [1.42, .12], [1.62, .2], [1.62, .3], [1.28, .32], [1.28, -.32]].filter((q, i) => !l || [0, 1, 6, 7, 8].includes(i)), seg, { hard: 30 }), { rot: [PI / 2, 0, 0] }), 'iron', { at: at(1.62, WY, 0), rot: [0, turned, 0], ...iron });
  if (l < 2) { for (let i = 0; i < 7; i++) { const b = i / 7 * TAU; s.add(rod([at(1.62, WY, 0), at(1.62 + cos(b) * 1.3, WY + sin(b) * 1.3, 0)], .1, 4), 'iron', iron); } s.add(put(cylinder(.26, 1.8, by(l, 8, 6)), { at: [0, -.9, 0] }), 'iron', { at: at(1.62, WY, 0), rot: [PI / 2, turned, 0], ...iron }); }
  for (const f of [-1, 1]) for (const e of [-1, 1]) s.add(rod([at(1.62 + e * 1.7, 41.3, f * 1.1), at(1.62, WY + .2, f * .75)], .16, by(l, 4, 3, 3)), 'iron', iron);
  if (l < 2) for (let i = 0; i < 5; i++) s.add(link(1, .15, .64, by(l, 8, 5), by(l, 5, 3), i & 1), 'iron', { at: at(3.05, 46.4 - i, 0), rot: [0, turned, 0], ...iron });
  // eight bowls on the crown's hoop, a little ember in each
  for (let k = 0; k < 8 && l < 2; k++) { const a = k * PI / 4, p = polar(a, 4.6, 49.7); s.add(lathe(l ? [[.2, 0], [.75, 1.3], [0, 1.2]] : [[.3, 0], [.16, .15], [.16, .6], [.72, 1.1], [.75, 1.3], [.6, 1.26], [0, 1.1]], by(l, 8, 5)), 'iron', { at: p, tint: (x, y, z, nx, ny) => ny > .5 ? CINDER : rusty(x, y, z), glow: (x, y, z, nx, ny) => ny > .5 && y > 50.6 ? .3 : 0 }); if (!l) s.add(rod([p, polar(a, out(49.4) + .2, 49.4)], .1, 3), 'iron', iron); }
  return s.shade({ reach: 3, dark: .36, rays: by(l, 28, 20, 16) });
});

// The artery of Chains takes the first leg by the foot and winds up it (P.ARTERIES[1] ends 7 m from the middle).
parts.chains_vein = levels(l => {
  const s = new Shape(), foot = polar(A0, 8.5, 1.4), leg = y => polar(A0, out(y), y);
  const mouth = S.rough(S.blend(.75, S.limb([-12.3, .7, 8.4], [-6.3, .9, 3.9], 1.85, 2.3), S.ellipsoid([2.4, 2.9, 2.4], foot), S.limb(leg(3), leg(6.8), 1.9, 1.35), S.sphere(1.1, [-9.4, 1, 6.9]), S.sphere(1.15, [-5.4, .9, 5.6]), S.sphere(1.1, [-8, .8, 2.5]), S.sphere(.8, [-7.4, 5, 5.4])), .22, 1, 8, 3);
  const folds = (x, y, z) => { const d = mouth(x, y, z); return d > .6 || d < -.6 ? d : d + .09 * sin((x * .85 - z * .52 + y * .8) * 3.2 + noise(x, y, z, 2) * 3); }, lit = (x, y, z) => smooth(4.4, 1.6, hypot(x - foot[0], y - 2.4, z - foot[2])) * clamp(.1 + 1.2 * noise(x * 1.1, y * 1.1, z * 1.1, 3)) * .8;
  s.add(carve(folds, [-12.8, -.2, .4], [-3.4, 8.8, 9.2], by(l, .26, .36, .66), by(l, 1500, 420, 90), { error: .04 }), 'flesh', fleshy(4, lit));
  const glow = (x, y, z) => clamp(.1 + .7 * noise(x * .6, y * .5, z * .6, 9)) * .55 * (.5 + .5 * smooth(20, 42, y)), seg = by(l, 6, 4, 3);
  // round the leg, over its joints, along the horn to the light
  const coil = (turns, ph, top, q, i) => { const n = by(l, 26, 13, 7); s.add(vein(k => { const y = lerp(5, top, k), c = y > 41 ? horn(0, (y - 40.4) / 20) : leg(y), a = ph + k * turns * TAU + noise(y / 5, i, 0, 3) * .8, d = (y > 41 ? .7 : .95 + .35 * max(smooth(3, 0, abs(y - 20.9)), smooth(2.4, 0, abs(y - 41)))) * (l > 1 ? .5 : 1); return [c[0] + sin(a) * d, y, c[2] + cos(a) * d]; }, n, q, i < 2 ? q * .72 : .06, seg, i), 'flesh', fleshy(i, glow)); };
  coil(1.6, A0, 51, .55, 0); if (l < 2) { coil(-1.3, A0 + 2, 50, .42, 1); coil(1.1, A0 + 4, 27, .34, 2); }
  // and by the hoops to the other legs
  if (l < 2) for (const [y, from, to, q] of [[10.7, 0, 1.7, .3], [10.9, 0, -1.2, .26], [20.9, 0, -2, .24], [30.8, 0, 1.4, .2]]) s.add(vein(k => polar(A0 + lerp(from, to, k), out(y) + 1.02 + .1 * noise(k * 9, y, 0, 2), y + .5 * noise(k * 6, y, 0, 5)), by(l, 14, 7), q, .05, by(l, 5, 3), y), 'flesh', fleshy(2, glow));
  const y0 = 53.4; s.add(clot(l, 9), 'wax', { at: [0, y0, 0], scale: 1.35, rot: [0, 1.3, 0], ...clotLook(y0) });
  if (l < 2) for (let i = 0; i < 8; i++) { const a = A0 + i * PI / 4 + (i & 1 ? .3 : 0), y1 = i % 3 ? 55.6 + (i % 2) : 49.6; s.add(vein(k => { const d = lerp(1.6, out(y1), k), y = lerp(y0 + (i % 3 ? 1 : -1), y1, k) - sin(k * PI) * .5; return polar(a + noise(k * 2, i, 0, 4) * .2, d, y); }, by(l, 6, 4), .3, .14, by(l, 5, 3), i), 'flesh', fleshy(i, (x, y, z) => smooth(5.5, 1.5, hypot(x, z)) * .8)); }
  return s.shade({ reach: 2, dark: .35, rays: 20 });
});

/* ---------------------------------------------------------------- the winches and their yards */
const bronzeish = [.7, .6, .42], timber = (x, y, z) => mul3([.78, .7, .62], .8 + .5 * noise(x * 3, y * 1.2, z * 3, 4));
// A strut between two points, square, its ends worn.
const spar = (a, b, q, seg = 4) => tube([[...a, q * .92], [lerp(a[0], b[0], .5), lerp(a[1], b[1], .5), lerp(a[2], b[2], .5), q], [...b, q * .9]], seg, { cap: true });
// One stands at +z, the drum lies behind the wheel (winch_wheel, whose hub is at [0, 1.32, .62]); the chain goes up behind it.
parts.winch = levels(l => {
  const s = new Shape(), iron = { tint: rusty }, bone = { tint: oldBone }, sg = by(l, 6, 4, 3), Y = 1.32;
  for (const f of [-1, 1]) s.add(box(.26, .24, 2.3, l ? 0 : .03), 'planks', { at: [f * .84, 0, -.2], tint: timber }); for (const z of [.55, -1.1]) s.add(box(1.7, .2, .24, 0), 'planks', { at: [0, .06, z], tint: timber });
  // its trestles are thigh bones, bound with iron at the hub
  for (const z of [.3, -.95]) for (const f of [-1, 1]) { const a = [f * .8, .2, z], b = [f * .1, Y + .06, z], at = k => [0, 1, 2].map(i => lerp(a[i], b[i], k)); s.add(tube(by(l, [[0, .13], [.09, .15], [.2, .085], [.75, .075], [.9, .12], [1, .1]], [[0, .14], [.2, .085], [1, .1]], [[0, .11], [1, .1]]).map(([k, q]) => [...at(k), q]), sg), 'bone', bone); }
  for (const z of [.3, -.95]) s.add(box(.42, .4, .2, l ? 0 : .04), 'iron', { at: [0, Y - .2, z], ...iron });
  // the drum with chain wound on it, and the toothed wheel with its pawl
  const wound = []; for (let i = 0; i <= by(l, 12, 0); i++) wound.push([.34 + (i & 1 ? .09 : 0), -.62 + i / 12 * .72]); s.add(put(lathe([[0, -.72], [.55, -.72], [.55, -.64], ...(l ? [[.4, -.6], [.4, .08]] : wound), [.55, .12], [.55, .19], [0, .19]], by(l, 14, 8, 6), { hard: 30 }), { rot: [PI / 2, 0, 0] }), 'iron', { at: [0, Y, -.1], ...iron });
  if (l < 2) { const n = 13, teeth = Array.from({ length: n }, (_, i) => { const a = i / n * TAU; return [[sin(a) * .5, cos(a) * .5], [sin(a - .1) * .38, cos(a - .1) * .38]]; }).flat().reverse(); s.add(extrude(teeth, .09), 'iron', { at: [0, Y, -1.13], tint: mul3([.8, .74, .66], .9) }); s.add(spar([.62, .95, -1.13], [.36, Y + .28, -1.13], .06, 4), 'iron', iron); s.add(put(cylinder(.08, 1.9, sg), { at: [0, -.95, 0] }), 'iron', { at: [0, Y, -.3], rot: [PI / 2, 0, 0], ...iron }); }
  return lit(s, .8);
});
// The wheel: seven spokes for seven hands, thigh bones thrust through an iron rim. Turns round its z.
parts.winch_wheel = levels(l => {
  const s = new Shape(), n = by(l, 21, 14, 7), rim = blank();
  for (let i = 0; i < n; i++) { const a = i / n * TAU, b = (i + 1) / n * TAU, p = (t, r, z) => [sin(t) * r, cos(t) * r, z], R = .8, w = .07, d = .055; for (const [r0, z0, r1, z1] of [[R + w, d, R + w, -d], [R - w, -d, R - w, d], [R - w, d, R + w, d], [R + w, -d, R - w, -d]]) face(rim, [p(b, r0, z0), p(a, r0, z0), p(a, r1, z1), p(b, r1, z1)].reverse()); }
  s.add(rim, 'iron', { tint: (x, y, z) => mix3(rusty(x, y, z), bronzeish, .35) });
  for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, q = [[.08, .06], [.2, .05], [.62, .04], [.9, .052], [1, .075], [1.05, .05]].filter((v, k) => !l || (l > 1 ? k === 0 || k === 4 : k % 2 === 0 || k === 5)); s.add(tube(q.map(([r, w]) => [sin(a) * r, cos(a) * r, .01 * cos(i * 3), w]), by(l, 6, 4, 3)), 'bone', { tint: (x, y, z) => mix3(oldBone(x, y, z), [.62, .48, .34], smooth(.8, .95, hypot(x, y)) * .6) }); }
  s.add(put(lathe([[0, -.14], [.17, -.14], [.2, 0], [.16, .14], [.07, .2], [0, .2]], by(l, 10, 7, 5), { hard: 40 }), { rot: [PI / 2, 0, 0] }), 'iron', { tint: rusty }); return lit(s, .5);
});
// The mast behind a winch: two bones leaning together, a pulley at their head; the winch's drum lies 1.9 m before its foot (+z).
parts.winch_mast = levels(l => {
  const s = new Shape(), iron = { tint: rusty }, sg = by(l, 7, 5, 3), TOP = 9.7;
  for (const f of [-1, 1]) { s.add(tube(by(l, [[0, .3], [.05, .36], [.13, .2], [.5, .16], [.86, .19], [.95, .3], [1, .22]], [[0, .32], [.13, .2], [.9, .2], [1, .24]], [[0, .26], [1, .2]]).map(([k, q]) => [f * lerp(1.7, .16, k) + .12 * sin(k * PI) * f, k * TOP, .1 * sin(k * 5 + f), q]), sg), 'bone', { tint: oldBone }); s.add(box(1, .4, 1, l ? 0 : .07), 'stone', { at: [f * 1.75, 0, 0], rot: [0, f * .3, 0], tint: [.6, .62, .62] }); }
  for (const y of by(l, [3.1, 6.2], [4.6], [])) { const w = lerp(1.7, .2, y / TOP); s.add(spar([-w - .2, y, .05], [w + .2, y + .1, .05], .1, 4), 'planks', { tint: timber }); }
  s.add(box(.9, .5, .7, l ? 0 : .06), 'iron', { at: [0, TOP - .2, 0], ...iron }); s.add(put(lathe([[.3, -.12], [.46, -.12], [.36, 0], [.46, .12], [.3, .12], [.3, -.12]], by(l, 12, 7, 5), { hard: 30 }), { rot: [0, 0, PI / 2] }), 'iron', { at: [0, TOP - .55, .36], ...iron });
  const a = [0, 1.75, 1.75], b = [0, TOP - .55, .84], n = by(l, 19, 0); if (l) s.add(rod([a, b], .07, 3), 'iron', iron); for (let i = 0; i < n; i++) { const k = (i + .5) / n, p = hypot(b[1] - a[1], b[2] - a[2]) / n; s.add(link(p, .05, .24, 6, 3, i & 1), 'iron', { at: [0, lerp(a[1], b[1], k), lerp(a[2], b[2], k)], rot: [-atan2(a[2] - b[2], b[1] - a[1]), 0, 0], ...iron }); }
  return lit(s, 1.4);
});
// A hill like a crescent, its lap open to -z: earth and the bones of those who hung there. Its crest is 3.2 m high, 8.6 m out.
parts.gibbet_hill = levels(l => {
  const s = new Shape(), r = rng(31), nu = by(l, 26, 14, 8), nv = by(l, 9, 6, 4), high = (a, v) => { const e = max(0, 1 - (abs(a) / 1.75) ** 3), rise = v < .5 ? smooth(0, .5, v) : smooth(1, .48, v); return e * rise * (3.2 + .5 * noise(a * 2.2, v * 2, 0, 3)) + .24 * noise(a * 5, v * 5, 1, 3) * e; }, spot = (a, v) => { const w = lerp(5.2, 13.4, v) + .5 * noise(a * 3, v, 4, 3), k = 1 - .16 * (abs(a) / 1.75) ** 2; return [sin(a) * w * k, high(a, v) - .12, cos(a) * w * k]; };
  s.add(sheet((u, v) => spot((.5 - u) * 3.5, v), nu, nv, { width: 28, height: 9, double: false }), 'earth', { tint: (x, y, z, nx, ny) => mix3(mul3([.9, .86, .8], .7 + fbm(x * .6, y, z * .6, 4) * .9), [1.5, 1.42, 1.25], smooth(.12, .5, noise(x * 1.9, y * 2, z * 1.9, 9)) * .5) });
  if (l < 2) for (let i = 0; i < by(l, 34, 12); i++) { const a = r.range(-1.5, 1.5), v = r.range(.06, .95), p = spot(a, v), t = r() * 6, len = r.range(.3, .95), dx = cos(t) * len / 2, dz = sin(t) * len / 2, q = r.range(.05, .1); s.add(tube(l ? [[p[0] - dx, p[1] + .02, p[2] - dz, q], [p[0] + dx, p[1] + .12, p[2] + dz, q]] : [[p[0] - dx, p[1] + .02, p[2] - dz, q * 1.6], [p[0], p[1] + .1, p[2], q * .8], [p[0] + dx, p[1] + .14 + r() * .2, p[2] + dz, q * 1.5]], by(l, 5, 3)), 'bone', { tint: oldBone }); }
  return s.shade({ reach: 1.4, dark: .5, rays: 16 });
});
// A pit with a kerb a metre high, full to the brim: chain, and those it held. Cold light comes up between them.
parts.chain_pit = levels(l => {
  const s = new Shape(), r = rng(51), n = by(l, 12, 12, 8), COLD = [.3, 1, .9];
  for (let i = 0; i < n; i++) { const a = i / n * TAU, h = by(l, r.range(.86, 1.04), .96); if (l < 2 && i === 4) { s.add(box(1.3, .42, .62, 0), 'stone', { at: polar(a, 2.75, 0), rot: [0, a, 0], tint: [.62, .66, .66] }); continue; } s.add(box(TAU * 2.75 / n * .99, h, .66, l ? 0 : .06), 'stone', { at: polar(a, 2.75, 0), rot: [r.range(-.03, .03), a, 0], tint: (x, y, z, nx, ny) => mix3(mul3([.86, .88, .88], r.range(.8, 1)), [.4, .46, .4], smooth(.6, 0, y) * .7) }); }
  s.add(lathe([[2.5, .3], [1.6, .5], [.7, .74], [0, .7]], by(l, 12, 8, 6)), 'bone', { tint: (x, y, z) => mix3([.12, .13, .13], COLD, smooth(.0, .5, noise(x * 1.7, 0, z * 1.7, 5))), glow: (x, y, z) => .32 * smooth(.05, .55, noise(x * 1.7, 0, z * 1.7, 5)) });
  for (let i = 0; i < by(l, 15, 9, 4); i++) { const a = i * 2.4, q = 2 * sqrt((i + .5) / 15); s.add(link(.62, .085, .4, by(l, 8, 6, 4), by(l, 5, 3), 0), 'iron', { at: polar(a, q, .72 - q * .12), rot: [PI / 2 + r.range(-.5, .5), r() * 6, r.range(-.5, .5)], scale: 1.25, tint: rusty }); }
  for (let i = 0; i < by(l, 9, 5, 0); i++) { const a = i * 2.2 + 1, q = r.range(.3, 1.9), p = polar(a, q, .5), t = r.range(-.5, .5); s.add(tube([[...p, .085], [p[0] + t * .4, 1, p[2] + .1, .05], [p[0] + t * .8, 1.35 + r() * .4, p[2] + .2 * t, .045], [p[0] + t * .8 + .06, 1.5 + r() * .4, p[2] + .2 * t, .06]], by(l, 5, 3)), 'bone', { tint: oldBone }); }
  return lit(s, .9);
});
// A row to hang cages from: a beam 17 m long on three trestles, 11.6 m up. Hooks at x -5.6, 0 ... (see the yard in belfry-fire.js).
parts.cage_gantry = levels(l => {
  const s = new Shape(), r = rng(61), iron = { tint: rusty }; for (const [y, z] of [[11.2, -.24], [11.26, .24]]) s.add(tube([[-8.6, y + .06, z, .2], [-3, y - .06, z, .24], [3, y - .1, z, .24], [8.6, y + .05, z, .2]], 4), 'planks', { tint: timber });
  for (const x of [-8, .02, 8]) for (const f of [-1, 1]) { s.add(tube(by(l, [[0, .26], [.05, .3], [.13, .19], [.55, .15], [.9, .18], [1, .24]], [[0, .28], [.13, .18], [1, .2]], [[0, .22], [1, .2]]).map(([k, q]) => [x + (x ? Math.sign(x) * .5 * (1 - k) : .2 * f * (1 - k)), k * 11.6, f * lerp(2.2, .1, k), q]), by(l, 7, 5, 3)), 'bone', { tint: oldBone }); if (l < 2) s.add(box(.8, .34, .8, 0), 'stone', { at: [x + (x ? Math.sign(x) * .5 : .2 * f), 0, f * 2.2], rot: [0, r() * 2, 0], tint: [.6, .62, .62] }); }
  if (l < 2) for (const x of [-8, 8]) s.add(spar([x * 1.03, 4.2, -1.55], [x * 1.03, 4.3, 1.55], .11, 4), 'planks', { tint: timber });
  if (l < 2) for (const x of [-5.4, -2.7, 2.7, 5.4]) s.add(lathe([[.33, -.16], [.4, -.16], [.4, .16], [.33, .16]], by(l, 8, 5), { hard: 20 }), 'iron', { at: [x, 11.1, 0], rot: [0, 0, PI / 2], scale: [1, 1, 1.3], ...iron });
  return lit(s, 1.6);
});

// The round of stones over which the great bell comes down: an eye laid in the floor, bones for its white, iron for its iris.
parts.bell_bed = levels(l => {
  const s = new Shape(), r = rng(19), n = by(l, 18, 14, 0); for (let i = 0; i < n; i++) { const a = i / n * TAU, w = TAU / n * 2.85; s.add(box(w * r.range(.93, .99), r.range(.1, .19), .8, l ? 0 : .04), 'stone', { at: polar(a, 2.75, 0), rot: [r.range(-.03, .03), a, r.range(-.02, .02)], tint: mul3([.92, .92, .9], r.range(.6, 1)) }); }
  s.add(lathe(l > 1 ? [[3.15, 0], [3.1, .14], [0, .12]] : [[2.4, .09], [0, .1]], by(l, 18, 14, 10)), 'bone', { tint: (x, y, z) => { const d = hypot(x, z); return mix3([.92, .88, .8], [.16, .15, .15], max(smooth(1.02, .9, d), smooth(2.2, 2.4, d) * .7)); } });
  for (let i = 0; i < by(l, 30, 14, 0); i++) { const a = i / by(l, 30, 14) * TAU; s.add(tube(l ? [[...polar(a, 1.12, .12), .07], [...polar(a, 2.24, .13), .06]] : [[...polar(a, 1.1, .12), .085], [...polar(a + .02, 1.3, .13), .05], [...polar(a + .03, 2.05, .13), .045], [...polar(a + .04, 2.26, .12), .09]], by(l, 5, 3)), 'bone', { tint: mul3([1.1, 1.04, .92], r.range(.7, 1.05)) }); }
  if (l < 2) for (const q of [1.02, 2.33]) s.add(rod(Array.from({ length: by(l, 25, 15) }, (_, i, v) => polar(i / by(l, 24, 14) * TAU, q, .14)), .06, 4), 'iron', { tint: rusty }); return lit(s, .4);
});

await build(parts);
