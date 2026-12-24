// The Hollow: the shapes of the Chain Yards (public/abyss/chains.js puts them down): the chains with which the living once
// tried to hold the great body down, what still hangs from them, and the machines round them, of which nobody can say
// any more what they did.
//   node scripts/abyss/build/chains.mjs [name ...]
// Every maker takes a level of detail (0 fine, 1, 2 coarse): chains, cages and trusses are thin, and a machine that thins
// them tears them. Nothing here may read as a cross: wheels have seven spokes, bracing zigzags, posts have one arm.
// A chain that hangs grows slimmer toward its top, so that from below it seems to go on up to the vault.
import { Shape, box, lathe, cylinder, tube, extrude, sheet, carve, S, rng, noise, fbm, warp, split, normals, put, clamp, lerp, smooth, build, flame } from '../kit.mjs';

const TAU = Math.PI * 2, PI = Math.PI;
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], mul3 = (a, b) => typeof b === 'number' ? [a[0] * b, a[1] * b, a[2] * b] : [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const add3 = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const levels = fn => () => [fn(0), fn(1), fn(2)], by = (l, ...v) => v[Math.min(l, v.length - 1)];
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));

/* ---------------------------------------------------------------- bars, beams, links */
// A mesh laid into a frame of its own: o its origin, X, Y, Z where its sides point (as long as they are, it is scaled).
const lay = (m, o, X, Y, Z) => {
  const q = { ...m, p: new Array(m.p.length), n: new Array(m.n.length) };
  for (let k = 0; k < m.p.length; k += 3) {
    const [a, b, c] = [m.p[k], m.p[k + 1], m.p[k + 2]], [d, e, f] = [m.n[k], m.n[k + 1], m.n[k + 2]], n = unit([X[0] * d + Y[0] * e + Z[0] * f, X[1] * d + Y[1] * e + Z[1] * f, X[2] * d + Y[2] * e + Z[2] * f]);
    for (let j = 0; j < 3; j++) { q.p[k + j] = o[j] + X[j] * a + Y[j] * b + Z[j] * c; q.n[k + j] = n[j]; }
  }
  return q;
};
// The two directions across a direction, turned about it by `roll`.
const across = (Y, roll = 0) => { const X0 = unit(cross(Y, Math.abs(Y[1]) < .95 ? [0, 1, 0] : [0, 0, 1])), Z0 = cross(X0, Y), c = Math.cos(roll), s = Math.sin(roll), X = [0, 1, 2].map(j => X0[j] * c + Z0[j] * s); return [X, cross(X, Y)]; };
// A squared beam from a to b, w wide and h deep; a round bar from a to b; a bar along points.
const beam = (a, b, w, h = w, { bevel = 0, roll = 0 } = {}) => { const d = sub3(b, a), n = Math.hypot(...d), Y = unit(d), [X, Z] = across(Y, roll); return lay(box(w, n, h, bevel), a, X, Y, Z); };
const strut = (a, b, r, seg = 3, cap = false) => tube([[...a, r], [...b, r]], seg, { cap });
const rod = (pts, r, seg = 4, cap = false) => tube(pts.map(p => [p[0], p[1], p[2], p[3] ?? r]), seg, { cap });
// A bar bent into a closed ring through points that lie in one plane (N: the way that plane looks).
function hoop(pts, r, seg = 4, N = [0, 0, 1]) {
  const m = { p: [], n: [], uv: [], i: [] }, n = pts.length; let run = 0;
  for (let k = 0; k <= n; k++) {
    const p = pts[k % n], T = unit(sub3(pts[(k + 1) % n], pts[(k + n - 1) % n])), up = cross(T, N); if (k) run += Math.hypot(...sub3(p, pts[k - 1]));
    for (let s = 0; s <= seg; s++) { const t = s / seg * TAU, c = Math.cos(t), e = Math.sin(t), o = [0, 1, 2].map(j => N[j] * c + up[j] * e); m.p.push(p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r); m.n.push(...o); m.uv.push(s / seg * Math.max(.3, r * 6.28), run); }
  }
  for (let k = 0; k < n; k++) for (let s = 0; s < seg; s++) { const o = k * (seg + 1) + s, q = o + seg + 1; m.i.push(o, o + 1, q, o + 1, q + 1, q); }
  return m;
}
const circle = (R, n, at = [0, 0, 0], plane = 'y', from = 0) => range(n, i => { const a = from + i / n * TAU, s = Math.sin(a) * R, c = Math.cos(a) * R; return plane === 'y' ? [at[0] + s, at[1], at[2] + c] : plane === 'z' ? [at[0] + s, at[1] + c, at[2]] : [at[0], at[1] + c, at[2] + s]; });
const ringY = (R, y, r, n, seg = 3) => hoop(circle(R, n, [0, y, 0]), r, seg, [0, 1, 0]);
// A link of an anchor chain, upright round the origin: six bars long and 3.6 wide (as they are still forged), W its width.
const LONG = 1 / .6, BAR = 1 / 3.6, PITCH = LONG - BAR * 2;
const line = (n, inset = BAR / 2) => { if (n < 2) { const x = .5 - inset, y = LONG / 2 - inset; return [[x, y, 0], [-x, y, 0], [-x, -y, 0], [x, -y, 0]]; } const R = .5 - inset, h = LONG / 2 - .5, o = []; for (const f of [1, -1]) for (let i = 0; i <= n; i++) { const a = i / n * PI; o.push([Math.cos(a) * R * f, (h + Math.sin(a) * R) * f, 0]); } return o; };
const plate = n => { const m = { p: [], n: [], uv: [], i: [] }, A = line(n, 0), B = line(n, BAR * 1.1), k = A.length; for (const f of [1, -1]) { const o = m.p.length / 3; for (let i = 0; i < k; i++) for (const q of [A[i], B[i]]) { m.p.push(...q); m.n.push(0, 0, f); m.uv.push(q[0], q[1]); } for (let i = 0; i < k; i++) { const a = o + i * 2, b = o + (i + 1) % k * 2; m.i.push(...(f > 0 ? [a, b, b + 1, a, b + 1, a + 1] : [a, b + 1, b, a, a + 1, b + 1])); } } return m; };
const LINKS = {                                    // from near to far; stud: the bar across, which keeps a ship's links from closing
  stud: (() => { const a = hoop(line(4), BAR / 2, 5), b = strut([-.24, 0, 0], [.24, 0, 0], .1, 4), k = a.p.length / 3; return { p: [...a.p, ...b.p], n: [...a.n, ...b.n], uv: [...a.uv, ...b.uv], i: [...a.i, ...b.i.map(v => v + k)] }; })(),
  fine: hoop(line(3), BAR / 2, 5), plain: hoop(line(2), BAR / 2, 4), lean: hoop(line(2), BAR / 2, 3), thin: plate(2), flat: plate(1)
};
// Hangs or lays a chain along points. kind(t): which link at t (0..1), W: its width, slim(t): how much slimmer it is there,
// lie: it lies on something, its links tipped to either side instead of standing square.
function chain(s, pts, { W = .4, kind = () => 'plain', slim = null, tint = [1, 1, 1], sway = 0, seed = 1, lie = false, roll = 0, slack = .97 } = {}) {
  const r = rng(seed * 77 + 5), at = [0]; for (let k = 1; k < pts.length; k++) at.push(at[k - 1] + Math.hypot(...sub3(pts[k], pts[k - 1])));
  const len = at[at.length - 1], step = W * PITCH * slack, n = Math.max(1, Math.round(len / step)); let j = 0;
  const point = d => { d = clamp(d, 0, len); while (j < pts.length - 2 && at[j + 1] < d) j++; while (j && at[j] > d) j--; const k = (d - at[j]) / (at[j + 1] - at[j] || 1); return [0, 1, 2].map(q => lerp(pts[j][q], pts[j + 1][q], k)); };
  for (let i = 0; i < n; i++) {
    const d = (i + .5) / n * len, t = d / len, a = point(d - step / 2), b = point(d + step / 2), Y = unit(sub3(b, a)), [X, Z] = across(Y, roll + (lie ? (i & 1 ? PI / 4 : -PI / 4) : i & 1 ? PI / 2 : 0) + (r() - .5) * .3), w = W * (slim ? slim(t) : 1), g = .82 + r() * .36, long = Math.max(1, len / n / (W * PITCH));
    s.add(lay(LINKS[kind(t)], [0, 1, 2].map(q => (a[q] + b[q]) / 2), X.map(v => v * w), Y.map(v => v * W * long), Z.map(v => v * w)), 'iron', { sway, tint: typeof tint === 'function' ? (...q) => mul3(tint(...q), g) : mul3(tint, g) });
  }
  return s;
}
// How a loose rope of iron hangs between two points: `sag` metres below the straight line in its middle.
const hang = (a, b, sag, n = 12) => range(n + 1, i => { const t = i / n, p = [0, 1, 2].map(q => lerp(a[q], b[q], t)); p[1] -= sag * 4 * t * (1 - t); return p; });
// A long bone from a to b, as thick as r in its shaft, with its knuckles.
const bone = (a, b, r, seg = 5) => { const Y = unit(sub3(b, a)), [X, Z] = across(Y), n = Math.hypot(...sub3(b, a)), P = (seg > 3 ? [[0, .7], [.05, 1.7], [.13, 1.25], [.27, .85], [.55, .78], [.8, 1], [.92, 1.8], [1, .8]] : [[0, 1.2], [.5, .8], [1, 1.3]]); return lay(tube(P.map(([t, k]) => [Math.sin(t * 9 + n * 5) * r * .3, t * n, Math.sin(t * PI) * r * .5, r * k]), seg), a, X, Y, Z); };

/* ---------------------------------------------------------------- weather */
// Iron: blue-black scale, eaten through by rust in clouds and streaks, dusted pale on top, wet and brown at the foot.
const SCALE = [.72, .84, .92], RUST = [1.34, .84, .56], DUST = [1.3, 1.42, 1.4];
const iron = ({ base = SCALE, rust = .75, dust = .5, foot = 0, seed = 1, size = 1 } = {}) => (x, y, z, nx, ny, nz) => {
  const k = fbm(x * .9 / size + seed, y * .45 / size, z * .9 / size, 61), g = 1 + noise(x * 5, y * 3, z * 5, 62) * .22; let c = mix3(base, RUST, smooth(-.18, .3, k) * rust);
  const run = smooth(.1, .6, noise(x * 3.1, y * .25, z * 3.1, 63)) * (1 - Math.abs(ny)); c = mix3(c, mul3(RUST, .62), run * .55 * rust);
  c = mix3(c, DUST, smooth(.55, .95, ny) * dust * (.6 + .4 * noise(x * 2, y, z * 2, 64)));
  if (foot) c = mix3(c, [.5, .36, .27], smooth(foot, 0, y) * .75);
  return mul3(c, g);
};
const BLACK = iron({ base: [.5, .58, .64], rust: .55 }), OLD = iron(), RED = iron({ base: [.8, .8, .8], rust: 1 }), WORN = iron({ base: [1.05, 1.2, 1.28], rust: .5 });
const WOOD = (x, y, z, nx, ny) => { const c = mix3([.66, .7, .72], [1.15, 1.02, .84], smooth(-.4, .5, fbm(x * .8, y * .5, z * .8, 71))); return mul3(mix3(c, [.36, .33, .31], smooth(.9, 0, y) * .7), 1 + noise(x * 7, y * 2, z * 7, 72) * .2 + (ny > .6 ? .18 : 0)); };
const OLDBONE = (x, y, z, nx, ny) => { const k = fbm(x * 1.6, y * 1.6, z * 1.6, 81); return mix3(mul3([.82, .78, .7], 1 + k * .5), [.4, .33, .26], smooth(.1, -.7, ny) * .55 + smooth(.1, .5, k) * .3); };
const ROCK = (x, y, z, nx, ny) => mul3(mix3([1.05, 1.15, 1.2], [1.7, 1.8, 1.75], smooth(.3, .95, ny)), 1 + fbm(x * .9, y * .9, z * .9, 83) * .5);

const parts = {};

/* ---------------------------------------------------------------- chains */
// Far off a chain is two strips across each other, broad where a link shows its face and narrow where its edge.
const strips = (s, pts, n, w, slim, o) => { const at = t => { const k = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1))), f = t * (pts.length - 1) - k; return [0, 1, 2].map(q => lerp(pts[k][q], pts[k + 1][q], f)); }, [X, Z] = across(unit(sub3(pts[pts.length - 1], pts[0]))); for (const [D, odd] of [[X, 1], [Z, 0]]) s.add(sheet((u, v) => { const k = Math.round(v * n); return add3(at(k / n), D, (u * 2 - 1) * w * ((k & 1) === odd ? .48 : .2) * slim(k / n)); }, 1, n), 'iron', o); return s; };
parts.chain_long = levels(l => {
  const s = new Shape(), H = 40, W = .37, slim = t => lerp(1, .3, smooth(.38, 1, t)), pts = range(21, i => { const t = i / 20; return [Math.sin(t * 5.1) * .018 * Math.min(4, i / 3), .06 + t * (H - .06), Math.cos(t * 4.3 + 1) * .015 * Math.min(4, i / 3)]; });
  const sway = (x, y) => Math.sin(clamp(y / H) * PI) * .9, low = by(l, 14, 5, 0), rest = t => slim((low + t * (20 - low)) / 20);
  if (low) chain(s, pts.slice(0, low + 1), { W, kind: t => !l && t < .33 ? 'plain' : 'flat', slim: t => slim(t * low / 20), tint: BLACK, sway, seed: 3 });
  strips(s, pts.slice(low), by(l, 26, 30, 20), W, rest, { tint: [.46, .52, .57], sway });
  return l ? s : s.shade({ reach: .5, rays: 20, dark: .5 });
});
parts.chain_great = levels(l => {
  const s = new Shape(), H = 60, slim = t => lerp(1, .26, smooth(.42, 1, t)), pts = range(21, i => [Math.sin(i * .3) * .05, .3 + i / 20 * (H - .3), Math.cos(i * .4) * .05]), low = by(l, 20, 9, 0);
  if (low) chain(s, pts.slice(0, low + 1), { W: .96, kind: t => l ? 'thin' : t < .36 ? 'stud' : t < .6 ? 'plain' : 'flat', slim: t => slim(t * low / 20), tint: iron({ base: [.52, .6, .66], rust: .7, foot: 3 }), seed: 8 }).shade({ reach: 1.2, rays: 24, dark: .42 });
  if (l) strips(s, pts.slice(low), by(l, 0, 32, 44), .96, t => slim((low + t * (20 - low)) / 20), { tint: [.42, .45, .47] });
  return s;
});
// Comes down from the vault at a slant to an iron eye in a rock, foot at the origin, away to +x.
parts.chain_slant = levels(l => {
  const s = new Shape(), a = [.35, 1.35, 0], b = [13, 30, 0], pts = hang(a, b, 2.2, 18), slim = t => lerp(1, .3, smooth(.45, 1, t));
  s.add(carve(S.rough(S.blend(.35, S.box([.95, .75, .9], [-.25, .35, .05], .3), S.box([.6, .4, .75], [.55, .15, -.35], .2), S.sphere(.5, [-.95, .1, -.4])), .13, .6, 5), [-1.7, -.1, -1.4], [1.7, 1.5, 1.4], by(l, .11, .17, .28), by(l, 420, 160, 60), { hard: 35, floor: true }), 'rock', { tint: ROCK });
  s.add(put(box(.85, .1, .8, .03), { at: [0, 1.06, 0], rot: [.05, .3, -.12] }), 'iron', { tint: RED });
  if (l < 2) { for (const [x, z] of [[-.3, .28], [.3, .3], [.28, -.28], [-.32, -.26]]) s.add(lathe([[.075, 0], [.075, .07], [.04, .1], [0, .1]], by(l, 6, 4), { hard: 30 }), 'iron', { at: [x, 1.12 - x * .1, z], tint: WORN }); }
  s.add(hoop(circle(.24, by(l, 10, 6, 4), [.12, 1.32, 0], 'z'), .075, by(l, 5, 4, 3), [0, 0, 1]), 'iron', { tint: OLD });
  const sway = x => Math.sin(clamp((x - .4) / 12.6) * PI) * .8, low = by(l, 18, 6, 0);
  if (low) chain(s, pts.slice(0, low + 1), { W: .5, kind: t => l ? 'thin' : t < .16 ? 'fine' : t < .45 ? 'plain' : 'flat', slim: t => slim(t * low / 18), tint: iron({ base: [.55, .62, .68] }), seed: 12, sway });
  if (l) strips(s, pts.slice(low), by(l, 0, 24, 28), .5, t => slim((low + t * (18 - low)) / 18), { tint: [.45, .48, .5], sway });
  return l < 2 ? s.shade({ reach: .9, rays: 24, dark: .4 }) : s;
});
parts.chain_loose = levels(l => {
  const s = new Shape(), W = .3, pts = range(22, i => { const t = i / 21; return [lerp(-1.9, 1.9, t) + Math.sin(t * 7) * .12, W * .34 + (t > .42 && t < .5 ? .05 : 0), Math.sin(t * 8.2 + .4) * .72 * (1 - t * .3)]; });
  chain(s, pts, { W, kind: () => by(l, 'fine', 'lean', 'flat'), lie: true, tint: RED, seed: 5 });
  return l < 2 ? s.shade({ reach: .4, rays: 24, dark: .4 }) : s;
});

/* ---------------------------------------------------------------- cages */
// One who stayed in a cage: a spine leaned against the bars, ribs, hips, the legs drawn up or let down through the floor.
function remains(s, l, { arm = true } = {}) {
  const T = OLDBONE, seg = by(l, 4, 3), B = (a, b, r) => s.add(bone(a, b, r, seg), 'bone', { tint: T });
  const back = range(by(l, 7, 4), i => { const t = i / by(l, 6, 3); return [-.32 + Math.sin(t * 2.4) * .06, .2 + t * .82, -.12 + Math.sin(t * 3) * .05, .038]; }); s.add(rod(back, .038, by(l, 5, 3), true), 'bone', { tint: T });
  const n = by(l, 6, 4); for (let i = 0; i < n; i++) for (const f of [-1, 1]) { const y = .42 + i / n * .52, R = .15 + Math.sin((i + 1.2) / n * 2.2) * .04; if (i === 2 && f > 0) continue; s.add(rod(range(by(l, 6, 4), j => { const a = j / by(l, 5, 3) * 2.5; return [-.3 + (1 - Math.cos(a)) * R * .95, y - a * .05, -.12 + f * Math.sin(a) * R, .017 - j * .001]; }), .017, 3), 'bone', { tint: T }); }
  s.add(lathe([[.05, .06], [.17, .12], [.19, .22], [.1, .27]], by(l, 8, 5), { hard: 50, squash: 1.2 }), 'bone', { at: [-.28, 0, -.1], tint: T });
  B([-.2, .17, .02], [.2, .42, .22], .032); B([.2, .42, .22], [.28, .03, .1], .026); B([-.2, .17, -.2], [.26, .12, -.3], .032); B([.26, .12, -.3], [.34, -.4, -.36], .026);
  if (arm) { B([-.26, .98, .1], [.12, .82, .42], .024); B([.12, .82, .42], [.42, .5, .72], .02); if (!l) for (let i = 0; i < 4; i++) s.add(rod([[.42, .5, .72], [.47 + i * .02, .43 - i * .012, .75 - i * .025], [.48 + i * .024, .34 + i * .01, .76 - i * .03]], .009, 3), 'bone', { tint: T }); }
}
const belly = y => y < .9 ? lerp(.54, .68, smooth(0, .9, y)) : y < 1.7 ? lerp(.68, .62, smooth(.9, 1.7, y)) : lerp(.62, .1, smooth(1.7, 2.72, y));
// The cage alone, its floor at y = 0, its eye at 3.05. dent(p): how a fall has bent it.
function cage(l, { dent = p => p, door = .5, seed = 1, bones = true } = {}) {
  const s = new Shape(), r = rng(seed), n = by(l, 11, 9, 6), k = by(l, 1, 1.25, 2.1), T = iron({ base: [.85, .95, 1], rust: .85, seed }), ys = by(l, [0, .35, .9, 1.4, 1.75, 2.1, 2.45, 2.72], [0, .9, 1.7, 2.3, 2.72], [0, 1, 1.9, 2.72]);
  const P = (a, y, R = belly(y)) => dent([Math.sin(a) * R, y, Math.cos(a) * R]);
  for (let i = 0; i < n; i++) { if (l < 2 && (i === 0 || i === 1)) { s.add(rod(ys.filter(y => y >= 1.7).map(y => P(i / n * TAU, y)), .021 * k, by(l, 4, 3)), 'iron', { tint: T }); continue; } const w = l ? 0 : (r() - .5) * .07; s.add(rod(ys.map(y => P(i / n * TAU + w * Math.sin(y * 1.2), y)), .022 * k, 3), 'iron', { tint: T }); }
  for (const y of by(l, [.02, .55, 1.12, 1.7, 2.24], [.02, .9, 1.7], [.02, 1.6])) s.add(hoop(range(by(l, 13, 9, 6), i => P(i / by(l, 13, 9, 6) * TAU, y)), .028 * k, 3, [0, 1, 0]), 'iron', { tint: T });
  // its floor, of iron slats, and a thorn under it
  if (l < 2) { for (let i = -2; i <= 2; i++) { const x = i * .22, z = Math.sqrt(Math.max(0, .29 - x * x)); s.add(beam(dent([x, .02, -z]), dent([x, .02, z]), .15, .02), 'iron', { tint: RED }); } } else s.add(lathe([[.5, 0], [0, .02]], 6), 'iron', { tint: [.5, .4, .35] });
  if (l < 2) s.add(lathe([[0, -.32], [.035, -.12], [.09, 0]], by(l, 6, 4)), 'iron', { tint: T });
  // the door hangs open on the two bars that are gone
  if (l < 2) { const g = new Shape(); for (const x of [0, .2, .4]) g.add(strut([x, .5, 0], [x, 1.7, 0], .02 * k, by(l, 4, 3)), 'iron', { tint: T }); for (const y of [.52, 1.1, 1.68]) g.add(strut([0, y, 0], [.42, y, 0], .022 * k, by(l, 4, 3)), 'iron', { tint: T }); s.join(g, { at: dent([-.08, 0, .66]), rot: [0, -door * 2, 0] }); }
  const cap = sub3(dent([0, 2.72, 0]), [0, 2.72, 0]); s.add(lathe([[.1, 2.7], [.16, 2.74], [.12, 2.84], [.03, 2.88]], by(l, 7, 6, 4)), 'iron', { at: cap, tint: OLD }); if (l < 2) s.add(hoop(circle(.1, by(l, 8, 6), [0, 2.95, 0], 'z'), .028, by(l, 4, 3)), 'iron', { at: cap, tint: OLD });
  if (bones && l < 2) remains(s, l);
  return s;
}
parts.cage_hung = levels(l => {
  const s = new Shape(), H = 9, y0 = -H + .32, sway = (x, y) => clamp(-y / H) ** 1.5 * .9;
  s.join(cage(l, { seed: 4, door: 1.44 }), { at: [0, y0, 0] });
  if (l < 2) { chain(s, [[0, y0 + 3, 0], [.01, -2.6, .01], [0, -.42, 0]], { W: .3, kind: () => by(l, 'lean', 'flat'), tint: OLD, seed: 6 }); s.add(hoop(circle(.17, by(l, 10, 6), [0, -.25, 0], 'z'), .05, by(l, 5, 3)), 'iron', { tint: OLD }); }
  else s.add(strut([0, y0 + 2.7, 0], [0, 0, 0], .07), 'iron', { tint: [.45, .48, .5] });
  if (l < 2) s.shade({ ground: false, reach: .8, rays: 28, dark: .42 });
  for (const g of s.groups.values()) for (let v = 0; v < g.w.length; v++) g.w[v] = sway(0, g.p[v * 3 + 1]);
  return s;
});
parts.cage_fallen = levels(l => {
  const s = new Shape(), dent = ([x, y, z]) => { const q = smooth(.2, -.6, z), k = 1 - .2 * Math.exp(-((y - .8) ** 2) * 3) * q; return [x * (1 + .1 * q) + Math.sin(y * 2) * .05, y * .9, z * k]; };
  const c = cage(l, { dent, door: -.9, seed: 9, bones: false }); s.join(c, { rot: [-PI / 2 + .07, 0, 0], at: [0, .62, 1.5] });
  if (l < 2) { chain(s, [[0, .5, -1.3], [.12, .1, -1.1], [.5, .1, -.9], [.72, .1, -.4], [.66, .1, .2]], { W: .2, kind: () => by(l, 'plain', 'flat'), lie: true, tint: RED, seed: 3 }); const B = (a, b, r) => s.add(bone(a, b, r, by(l, 5, 3)), 'bone', { tint: OLDBONE }); B([-.3, .06, .1], [.1, .08, .5], .032); B([.2, .1, -.3], [-.2, .06, -.1], .028); B([-.1, .09, .9], [.34, .05, 1.15], .03); }
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length; v += 3) g.p[v + 1] = Math.max(0, g.p[v + 1]);
  return l < 2 ? s.shade({ reach: .8, rays: 28, dark: .4 }) : s;
});

/* ---------------------------------------------------------------- the gibbet, the railing */
// Irons made to a man's measure: hoops and straps from the crown to the ankles, their eye at y = 0, two metres long.
function irons(l, k = by(l, 1, 1.4, 2.4)) {
  const s = new Shape(), T = iron({ rust: .9, seed: 6 }), body = [[-.34, .1, .09], [-.42, .27, .17], [-.75, .25, .17], [-1.05, .19, .14], [-1.2, .22, .15], [-1.6, .16, .12], [-1.98, .11, .1]], P = (a, [y, w, d]) => [Math.sin(a) * w, y, Math.cos(a) * d];
  const n = by(l, 8, 5, 4), oval = (q, m) => hoop(range(m, i => P(i / m * TAU, q)), .016 * k, by(l, 4, 3), [0, 1, 0]);
  for (let i = 0; i < n; i++) s.add(rod(body.filter((q, j) => l < 2 || j % 2 === 0).map(q => P((i + .5) / n * TAU, q)), .014 * k, by(l, 4, 3)), 'iron', { tint: T });
  if (l < 2) for (const q of l ? [body[1], body[3], body[6]] : body) s.add(oval(q, by(l, 12, 7)), 'iron', { tint: T });
  const head = [[-.05, .02, .02], [-.1, .1, .1], [-.22, .12, .13], [-.34, .09, .09]]; if (l < 2) { for (let i = 0; i < by(l, 6, 4); i++) s.add(rod(head.map(q => P(i / by(l, 6, 4) * TAU, q)), .013 * k, 3), 'iron', { tint: T }); if (!l) s.add(oval(head[2], 9), 'iron', { tint: T }); }
  if (l < 2) {
    const B = (a, b, r) => s.add(bone(a, b, r, by(l, 5, 3)), 'bone', { tint: OLDBONE });
    s.add(rod([[0, -.36, -.05], [.02, -.7, -.08], [-.01, -1.08, -.04]], .03, by(l, 5, 3)), 'bone', { tint: OLDBONE });
    for (let i = 0; i < by(l, 5, 3); i++) for (const f of [-1, 1]) if (i !== 3 || f > 0) s.add(rod(range(by(l, 5, 3), j => { const a = j / by(l, 4, 2) * 2.4; return [f * Math.sin(a) * .19, -.48 - i * .085 - a * .04, -.07 + (1 - Math.cos(a)) * .09]; }), .014, 3), 'bone', { tint: OLDBONE });
    s.add(lathe([[.05, -.09], [.15, -.02], [.17, .06], [.1, .1]], by(l, 7, 5), { hard: 50, squash: .7 }), 'bone', { at: [0, -1.12, -.02], tint: OLDBONE });
    B([-.1, -1.12, 0], [-.08, -1.54, .03], .028); B([.1, -1.12, 0], [.06, -1.54, .05], .028); B([-.08, -1.56, .02], [-.04, -1.95, 0], .02); if (!l) B([.06, -1.56, .04], [.1, -1.93, .02], .02);
  }
  return s;
}
parts.gibbet = levels(l => {
  const s = new Shape(), X = -.98, post = warp(split(put(box(.34, 6, .3, l ? 0 : .04), { at: [X, 0, 0] }), by(l, .9, 2.4, 9)), (x, y, z) => { const k = 1.14 - y * .045; return [X + (x - X) * k + Math.sin(y * .9) * .035 + noise(x * 3, y * 1.3, z * 3, 21) * .02, y, z * k * .9 + Math.sin(y * .7 + 1) * .03]; }, 40);
  s.add(post, 'planks', { tint: WOOD }); s.add(beam([X - .16, 5.62, 0], [1.2, 5.7, .02], .24, .24, { bevel: l ? 0 : .03 }), 'planks', { tint: WOOD }); s.add(beam([X + .1, 4.55, 0], [-.02, 5.6, 0], .17, .15), 'planks', { tint: WOOD });
  if (l < 2) {
    for (const y of [.5, 3.1, 5.3]) s.add(box(.42, .1, .37), 'iron', { at: [X + Math.sin(y * .9) * .035, y, Math.sin(y * .7 + 1) * .03], tint: RED });
    s.add(beam([X, .02, 0], [X + .62, .02, 0], .3, .16), 'planks', { tint: WOOD }); s.add(beam([X + .6, .1, 0], [X + .1, .95, 0], .15, .13), 'planks', { tint: WOOD });
    // spikes, against those who would have cut him down
    if (!l) { const r = rng(5); for (let i = 0; i < 16; i++) { const y = 1.7 + i * .07 + r() * .1, a = i * 2.4; s.add(tube([[X + Math.sin(a) * .14, y, Math.cos(a) * .12, .016], [X + Math.sin(a) * .31, y + .05, Math.cos(a) * .28, .001]], 3, { cap: false }), 'iron', { tint: OLD }); } }
    chain(s, [[1.06, 5.62, .01], [1.06, 5.18, .01]], { W: .13, kind: () => by(l, 'plain', 'flat'), tint: OLD, seed: 4 });
  } else s.add(strut([1.06, 5.65, 0], [1.06, 4.9, 0], .04), 'iron', { tint: [.45, .45, .45] });
  s.join(irons(l), { at: [1.06, 5.2, .01], rot: [0, .5, .03] });
  return s.shade({ reach: .7, rays: 28, dark: .42 });
});
parts.iron_rail = levels(l => {
  const s = new Shape(), T = iron({ base: [.62, .72, .8], rust: .8, foot: .3, seed: 2 }), sag = x => -Math.max(0, 1 - Math.abs(x - .5) / .8) * .05, k = by(l, 1, 1.4, 2.2);
  for (const x of l < 2 ? [-1.45, 0, 1.45] : [-1.45, 1.45]) { s.add(beam([x, 0, 0], [x, 1.0, 0], .055 * k), 'iron', { tint: T }); if (l < 2) s.add(lathe([[.03, .98], [.05, 1.03], [.012, 1.09], [0, 1.1]], by(l, 6, 4)), 'iron', { at: [x, 0, 0], tint: T }); }
  for (const y of [.18, .86]) s.add(rod(l < 2 ? [[-1.5, y, 0], [-.1, y, 0], [.5, y + sag(.5), .02], [1.5, y, 0]] : [[-1.5, y, 0], [1.5, y, 0]], .02 * k, by(l, 4, 3)), 'iron', { tint: T });
  const n = by(l, 13, 8, 5); for (let i = 0; i < n; i++) { const x = -1.3 + i * 2.6 / (n - 1), odd = i % 6 === 4; if (l < 2 && i === 7 || !l && i === 2) continue; s.add(tube([[x, .1, 0, .012 * k], [x + (odd ? .06 : 0), .6, odd ? .035 : 0, .012 * k], [x + (odd ? .01 : 0), .96 + sag(x), 0, .012 * k], ...(l < 2 ? [[x, 1.06 + sag(x), 0, .002]] : [])], 3, { cap: false }), 'iron', { tint: T }); }
  return l < 2 ? s.shade({ reach: .5, rays: 24, dark: .5 }) : s;
});

/* ---------------------------------------------------------------- what held it down */
// The arm of something: a long bone as thick as a man is high, half out of the ground, and the manacle that never let go.
parts.shackle_bone = levels(l => {
  const s = new Shape(), a = [-5.9, -.7, 0], b = [4.9, 5.7, .15], Y = unit(sub3(b, a)), len = Math.hypot(...sub3(b, a)), at = (t, o = [0, 0, 0]) => add3(add3(a, Y, t * len), o), [X, Z] = across(Y);
  const shaft = S.blend(.7, S.limb(at(0), at(.5), 1.12, .84), S.limb(at(.5), at(.9), .84, 1.0), S.ellipsoid([1.15, 1.3, .8], at(.95, [.1, -.25, 1.02])), S.ellipsoid([1.25, 1.45, .86], at(.93, [0, -.1, -1.0])), S.sphere(.6, at(.86, [0, .5, 1.05])), S.sphere(.75, at(.1, [0, .8, .35])));
  const f = S.rough(S.carve(.3, shaft, S.limb(at(1.03, [.2, -.9, 0]), at(1.0, [.1, .9, 0]), .5, .46), S.limb(at(1.0, [.1, .9, 0]), at(.8, [0, .95, 0]), .46, .16), S.limb(at(.22, [.1, .75, .55]), at(.42, [0, .75, .5]), .1, .16)), .05, .8, 31, 2);
  s.add(carve(f, [-7.2, -.1, -2.1], [6.5, 7.6, 2.2], by(l, .16, .24, .4), by(l, 1700, 560, 170), { hard: 60, floor: true }), 'bone', { tint: (x, y, z, nx, ny) => {
    const t = ((x - a[0]) * Y[0] + (y - a[1]) * Y[1] + z * Y[2]) / len, k = fbm(x * .9, y * .9, z * .9, 32), crack = Math.abs(noise(x * .5 + y * .4, y * .5 - x * .4, z * 3.4, 33)); let c = mul3([.92, .9, .84], 1 + k * .5);
    c = mix3(c, [.36, .32, .27], (1 - smooth(0, .07, crack)) * .6); c = mix3(c, [.62, .4, .26], smooth(.14, .05, Math.abs(t - .5)) * .75); c = mix3(c, [.42, .46, .4], smooth(1.3, 0, y) * .7); return mul3(c, .78 + .3 * smooth(-.6, .8, ny)); } });
  // the manacle: two halves, a hinge, a lock without a keyhole; drops of rust below it
  const n = by(l, 20, 12, 8), M = at(.5), put1 = m => lay(m, M, X, Y, Z), T = iron({ base: [.62, .72, .78], rust: .85, seed: 7 });
  s.add(put1(lathe([[1.0, -.58], [1.3, -.62], [1.36, -.52], [1.27, -.44], [1.27, .44], [1.36, .52], [1.3, .62], [1.0, .58]], n, { hard: 25 })), 'iron', { tint: T });
  for (const f of [-1, 1]) {
    s.add(put1(put(box(.36, 1.15, .5, l ? 0 : .06), { at: [1.38 * f, -.575, 0] })), 'iron', { tint: T });
    if (!l) for (let i = 0; i < 9; i++) { const q = (i + .5) / 9 * PI * f, d = [Math.sin(q), 0, Math.cos(q)]; if (Math.abs(d[0]) < .96) for (const y of [-.28, .28]) s.add(put1(lay(lathe([[.08, 0], [.06, .05], [0, .07]], 5), [d[0] * 1.26, y, d[2] * 1.26], [0, 1, 0], d, cross([0, 1, 0], d))), 'iron', { tint: WORN }); }
  }
  // chains from its eyes to rocks on either side, taut to this day
  for (const f of [-1, 1]) {
    const e = [0, 1, 2].map(j => M[j] + X[j] * 1.62 * f), g = [f > 0 ? 1.6 : 1.3, .72, 2.2 * f * (X[2] > 0 ? 1 : -1)];
    s.add(hoop(circle(.3, by(l, 9, 6, 4), e, 'z'), .1, by(l, 5, 4, 3)), 'iron', { tint: OLD });
    chain(s, [e, g], { W: .62, kind: () => by(l, 'fine', 'lean', 'flat'), tint: OLD, seed: 5 + f, slack: 1 });
    s.add(carve(S.rough(S.box([.62, .5, .52], [g[0], .12, g[2]], .2), .12, .5, 6 + f, 2), [g[0] - 1, -.1, g[2] - .9], [g[0] + 1, 1, g[2] + .9], by(l, .13, .2, .3), by(l, 150, 70, 26), { hard: 35, floor: true }), 'rock', { tint: ROCK });
  }
  return s.shade({ reach: 2.2, rays: by(l, 40, 30, 20), dark: .34 });
});
parts.link_heap = levels(l => {
  const s = new Shape(), r = rng(14), W = 1, mesh = LINKS[by(l, 'fine', 'lean', 'lean')], T = iron({ base: [.62, .7, .76], rust: .9, foot: .5, seed: 11 });
  s.add(warp(lathe([[1.75, 0], [1.4, .14], [.8, .34], [0, .42]], by(l, 16, 10, 7), { hard: 80, squash: .86 }), (x, y, z) => [x * (1 + noise(x * 1.7, 0, z * 1.7, 15) * .3), y * (1 + noise(x * 2, 1, z * 2, 16) * .5), z * (1 + noise(z, 3, x, 17) * .2)]), 'iron', { tint: (x, y, z) => mul3([.4, .33, .29], 1 + noise(x * 4, 0, z * 4, 18) * .4) });
  // laid round the foot, leaning up the heap, a few thrown on top
  const put1 = (x, y, z, yaw, lean, roll, k = 1) => { const c = Math.cos(yaw), n = Math.sin(yaw), Y = unit([c * Math.cos(lean), Math.sin(lean), n * Math.cos(lean)]), [X, Z] = across(Y, roll), g = .75 + r() * .5; s.add(lay(mesh, [x, y, z], X.map(v => v * W * k), Y.map(v => v * W * k), Z.map(v => v * W * k)), 'iron', { tint: (...q) => mul3(T(...q), g) }); };
  const n = by(l, 9, 9, 6); for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * .4, R = 1.24 + r() * .2; put1(Math.sin(a) * R, .24 + r() * .1, Math.cos(a) * R * .84, a * 1.7 + r() * 2, r.range(-.1, .16), .1 + r() * .3, .82 + r() * .22); }
  for (let i = 0; i < by(l, 6, 6, 3); i++) { const a = i / by(l, 6, 6, 3) * TAU + .5, R = .72; put1(Math.sin(a) * R, .62 + r() * .1, Math.cos(a) * R * .8, PI / 2 - a + r() * .7 + PI, r.range(.35, .75), r.range(-.3, .9), .9); }
  put1(.1, 1.02, -.1, .4, .95, .8, .95); if (l < 2) put1(-.45, .95, .2, 2.4, .2, .35); if (l < 2) put1(.42, .98, .3, 1.2, .1, 1.2, .85);
  for (const g of s.groups.values()) for (let v = 1; v < g.p.length; v += 3) g.p[v] = Math.max(0, g.p[v]);
  return s.shade({ reach: 1, rays: by(l, 36, 24, 16), dark: .3 });
});
// A grapnel: five arms, no stock. Its foot at the origin; it hangs from a chain_long or lies where it fell.
parts.anchor_great = levels(l => {
  const s = new Shape(), T = iron({ base: [.6, .7, .76], rust: .85, seed: 21 }), n = by(l, 6, 4, 4);
  s.add(tube([[0, 0, 0, .17], [0, .5, 0, .3], [.02, .95, 0, .19], [0, 2.4, .02, .14], [0, 3.6, 0, .17], [0, 3.75, 0, .2]], by(l, 8, 5, 4)), 'iron', { tint: T });
  s.add(hoop(circle(.34, by(l, 12, 7, 5), [0, 4.02, 0], 'z'), .075, by(l, 5, 4, 3)), 'iron', { tint: OLD });
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * TAU + .3, d = [Math.sin(a), 0, Math.cos(a)], e = [d[2], 0, -d[0]], P = (r, y) => [d[0] * r, y, d[2] * r], k = i === 3 ? .72 : 1;
    s.add(tube([[...P(0, .38), .2], [...P(.62, .3), .15], [...P(1.08 * k, .72 * k), .12], [...P(1.24 * k, 1.25 * k), .085]], n, { cap: l < 2 }), 'iron', { tint: T });
    if (i !== 3) { const tip = P(1.2, 1.72), m = P(1.1, 1.06), q = [add3(m, e, .27), add3(m, e, -.27)]; const f = { p: [], n: [], uv: [], i: [] }; const v = [tip, q[0], q[1], P(1.34, 1.12)]; for (const p of v) { f.p.push(...p); f.n.push(0, 0, 1); f.uv.push(p[0] + p[2], p[1]); } f.i.push(0, 1, 2, 0, 3, 1, 0, 2, 3, 1, 3, 2); s.add(normals(f, 20), 'iron', { tint: T }); }
  }
  if (l < 2) for (const y of [.86, 3.3]) s.add(lathe([[.2, -.05], [.27, -.03], [.27, .03], [.2, .05]], by(l, 8, 5)), 'iron', { at: [0, y, 0], tint: RED });
  return s.shade({ reach: 1, rays: by(l, 36, 24, 16), dark: .38 });
});
// A bell that has no tongue. One sees up into it when it hangs, so its inside is made too.
parts.bell_dumb = levels(l => {
  const s = new Shape(), n = by(l, 22, 12, 7), out = [[.86, 0], [.9, .06], [.8, .22], [.66, .55], [.57, 1.0], [.52, 1.36], [.42, 1.56], [0, 1.64]], inn = [[0, 1.5], [.36, 1.42], [.46, 1.2], [.56, .5], [.7, .2], [.86, 0]];
  const T = (x, y, z, nx, ny) => { const k = fbm(x * 1.4, y * .8, z * 1.4, 41), run = smooth(.0, .5, noise(x * 4, y * .3, z * 4, 42)); let c = mix3([.72, .82, .78], [.62, 1.32, 1.14], smooth(-.1, .4, k)); c = mix3(c, [.9, 1.6, 1.4], run * .4); const b = Math.abs(((y * 7) % 1) - .5); return mul3(c, y > .3 && y < 1.4 && b < .12 ? .7 : 1); };
  const dent = (x, y, z) => { const a = Math.atan2(x, z), q = smooth(.35, 0, Math.abs(a - .7)) * smooth(.7, 0, y) * .1, r = 1 - q; return [x * r, y, z * r]; };
  s.add(warp(lathe(by(l, out, out, out.filter((q, i) => i % 2 === 0 || i === 7)), n, { hard: 40 }), dent, 45), 'iron', { tint: T }); s.add(warp(lathe(by(l, inn, inn.filter((q, i) => i !== 1), [[0, 1.4], [.5, .9], [.86, 0]]), n, { hard: 40 }), dent, 45), 'iron', { tint: mul3([.5, .72, .68], 1) });
  if (l < 2) { for (const [R, y] of [[.835, .17], [.6, .92], [.535, 1.32]]) s.add(ringY(R, y, .028, n, 3), 'iron', { tint: T }); for (let i = 0; i < 3; i++) s.add(rod([[Math.sin(i / 3 * TAU) * .2, 1.58, Math.cos(i / 3 * TAU) * .2], [Math.sin(i / 3 * TAU) * .22, 1.82, Math.cos(i / 3 * TAU) * .22], [0, 1.98, 0]], .055, by(l, 5, 3)), 'iron', { tint: T }); s.add(hoop(circle(.1, by(l, 8, 5), [0, 1.36, 0], 'x'), .025, 3, [1, 0, 0]), 'iron', { tint: RED }); }
  s.add(hoop(circle(.17, by(l, 9, 6, 4), [0, 2.16, 0], 'z'), .05, by(l, 5, 3)), 'iron', { tint: OLD }); if (l === 2) s.add(strut([0, 1.6, 0], [0, 2.05, 0], .12), 'iron', { tint: OLD });
  // the crack that silenced it
  if (l < 2) for (const [y0, y1, a0, a1] of [[0, .3, .02, .09], [.3, .55, .09, .01], [.55, .82, .01, .07]]) { const R = y => lerp(.86, .6, smooth(0, .75, y)) + .012, P = (y, a) => [Math.sin(a - .9) * R(y), y, Math.cos(a - .9) * R(y)], w = .03 * (1 - y0); const m = sheet((u, v) => P(lerp(y0, y1, v), lerp(a0, a1, v) + (u - .5) * w * 2), 1, 1, { double: false }); s.add({ ...normals(m, 180) }, 'iron', { tint: [.16, .2, .2] }); }
  return s.shade({ ground: false, reach: 1, rays: by(l, 36, 24, 16), dark: .45 });
});
// A hook to lift a house by, in its block; foot (its lowest curve) at the origin, it hangs from a chain_long.
parts.hook_great = levels(l => {
  const s = new Shape(), T = iron({ base: [.62, .72, .78], rust: .8, seed: 23 }), n = by(l, 13, 8, 5), arc = range(n, i => { const t = i / (n - 1), a = -2.05 + t * 4.35; return [Math.sin(a) * -.42, .52 - Math.cos(a) * .42, 0, lerp(.03, .13, Math.sin(clamp(t * 1.15) * PI) ** .7)]; });
  s.add(tube([...arc, [.03, 1.28, 0, .085], [0, 1.4, 0, .1]], by(l, 7, 5, 3)), 'iron', { tint: T });
  s.add(put(box(.5, .72, .24, l ? 0 : .04), { at: [0, 1.36, 0] }), 'iron', { tint: T }); if (l < 2) { for (const f of [-1, 1]) s.add(put(lathe([[.24, 0], [.24, .05], [.09, .06], [.09, .1], [0, .1]], by(l, 12, 7), { hard: 30 }), { rot: [f * PI / 2, 0, 0], at: [0, 1.74, f * .12] }), 'iron', { tint: WORN }); s.add(box(.58, .07, .3), 'iron', { at: [0, 1.36, 0], tint: RED }); }
  s.add(hoop(circle(.17, by(l, 9, 6, 4), [0, 2.24, 0], 'z'), .055, by(l, 5, 3)), 'iron', { tint: OLD });
  return s.shade({ ground: false, reach: .7, rays: by(l, 32, 24, 16), dark: .45 });
});

/* ---------------------------------------------------------------- the yards' machines */
// A wheel in the plane x, y round `at`: a rim of n plates, spokes that bend, a hub no thicker than the rim (an axle standing
// out of it would make a cross of the wheel seen from its edge). Seven spokes, always.
function wheel(s, l, { at = [0, 0, 0], R = 1, rim = .1, deep = .1, spokes = 7, bend = .12, T = OLD, gone = [], seg = by(l, 22, 14, 9) } = {}) {
  s.add(put(lathe([[R - rim, -deep / 2], [R, -deep / 2], [R, deep / 2], [R - rim, deep / 2], [R - rim, -deep / 2]], seg, { hard: 30 }), { rot: [PI / 2, 0, 0], at }), 'iron', { tint: T });
  for (let i = 0; i < spokes; i++) { if (gone.includes(i)) continue; const a = i / spokes * TAU + .2, P = (r, w = 0) => [at[0] + Math.sin(a + w) * r, at[1] + Math.cos(a + w) * r, at[2]]; s.add(rod(l === 2 ? [P(0), P(R - rim)] : [P(R * .1), P(R * .5, bend), P(R - rim * .8)], R * by(l, .045, .05, .07), by(l, 4, 3)), 'iron', { tint: T }); }
  if (l < 2) s.add(put(lathe([[0, -deep * .56], [R * .12, -deep * .5], [R * .17, 0], [R * .12, deep * .5], [0, deep * .56]], by(l, 9, 6), { hard: 40 }), { rot: [PI / 2, 0, 0], at }), 'iron', { tint: RED });
}
parts.capstan = levels(l => {
  const s = new Shape(), T = iron({ base: [.66, .76, .82], rust: .75, foot: .4, seed: 31 }), n = by(l, 18, 11, 7);
  if (l < 2) for (let i = -3; i <= 3; i++) { const w = Math.sqrt(3.1 - (i * .46) ** 2); s.add(put(box(.42, .1, w * 2, l ? 0 : .015), { at: [i * .46, Math.sin(i * 2.7) * .012, Math.sin(i * 5) * .06], rot: [0, Math.sin(i * 3.3) * .02, 0] }), 'planks', { tint: (...q) => mul3(WOOD(q[0], q[1] + .6, q[2], q[3], q[4]), .8 + (i & 1) * .2) }); } else s.add(lathe([[1.7, 0], [1.65, .1], [0, .1]], 7), 'planks', { tint: [.6, .6, .58] });
  s.add(lathe([[1.02, .1], [1.0, .2], [.74, .24], [.62, .3], [.5, .62], [.6, .98], [.84, 1.0], [.9, 1.06], [.9, 1.36], [.82, 1.42], [.3, 1.46], [.2, 1.56], [.13, 1.98], [.2, 2.02], [.16, 2.12], [0, 2.18]], n, { hard: 34 }), 'iron', { tint: T });
  if (l < 2) for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, P = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r]; s.add(rod([P(.72, .24), P(.6, .6), P(.7, 1.0)], .075, by(l, 4, 3)), 'iron', { tint: WORN }); }
  // the ring of teeth at its foot and the pawl that let it turn one way only
  if (!l) { for (let i = 0; i < 13; i++) { const a = i / 13 * TAU; s.add(put(box(.1, .08, .18), { at: [Math.sin(a) * 1.04, .11, Math.cos(a) * 1.04], rot: [0, a + .5, 0] }), 'iron', { tint: WORN }); } for (const a of [1.1, 3.6]) s.add(beam([Math.sin(a) * 1.55, .18, Math.cos(a) * 1.55], [Math.sin(a + .42) * 1.1, .17, Math.cos(a + .42) * 1.1], .13, .07), 'iron', { tint: RED }); }
  // bars, worn pale where hands were; one broken off, one gone
  for (let i = 0; i < 7; i++) { if (i === 4) continue; const a = i / 7 * TAU + .22, P = (r, y) => [Math.sin(a) * r, y, Math.cos(a) * r], r = i === 2 ? 1.45 : 2.66; s.add(normals(tube([[...P(.8, 1.21), .075], [...P(r, 1.2 - (r > 2 ? .03 * (i % 3) : 0)), .055]], by(l, 6, 4, 3)), 50), 'planks', { tint: (x, y, z) => mix3([.72, .72, .7], [1.5, 1.35, 1.12], smooth(1.5, 2.3, Math.hypot(x, z))) }); if (!l) s.add(lay(lathe([[.13, 0], [.13, .1], [.08, .12]], 5, { hard: 30 }), P(.86, 1.21), ...(() => { const Y = P(1, 0), [X, Z] = across(Y); return [X, Y, Z]; })()), 'iron', { tint: RED }); }
  // the chain, wound twice and a half and led away over the boards
  const turns = 2.2, pts = range(40, i => { const t = i / 39, a = t * turns * TAU + 1.0; return [Math.sin(a) * .78, .36 + t * .5, Math.cos(a) * .78]; }), e = pts[0]; pts.unshift([2.6, .1, e[2] - .5], [1.7, .2, e[2] - .2], [1.05, .3, e[2]]);
  chain(s, pts, { W: by(l, .32, .32, .5), kind: () => by(l, 'lean', 'flat'), tint: OLD, seed: 9, roll: .4 });
  return s.shade({ reach: 1.2, rays: by(l, 32, 24, 16), dark: .34 });
});
parts.wheel_rust = levels(l => {
  const s = new Shape(), T = iron({ base: [.6, .68, .74], rust: .95, foot: .9, seed: 41 }), R = 2.36, y = R - .52, g = new Shape();
  wheel(g, l, { R, rim: .34, deep: .42, T, gone: [2], seg: by(l, 30, 18, 11), bend: .16 }); if (l < 2) g.add(rod([[Math.sin(2 / 7 * TAU + .2) * .3, Math.cos(2 / 7 * TAU + .2) * .3, 0], [Math.sin(2 / 7 * TAU + .1) * 1.1, Math.cos(2 / 7 * TAU + .1) * 1.1, .22]], .1, 4, true), 'iron', { tint: T });
  const n = 26; for (let i = 0; i < n; i++) { if (i === 5 || i === 6 || i === 17) continue; const a = i / n * TAU; g.add(put(l < 2 ? extrude([[-.17, 0], [.17, 0], [.1, .24], [-.1, .24]], .4) : box(.24, .22, .36), { rot: [0, 0, -a], at: [Math.sin(a) * (R - .02), Math.cos(a) * (R - .02), 0] }), 'iron', { tint: T }); }
  if (l < 2) { for (const q of [-1, 1]) g.add(ringZ(R - .42, q * .12, .035, by(l, 26, 14)), 'iron', { tint: WORN }); }
  s.join(g, { at: [0, y, 0], rot: [-.1, 0, .03] });
  // the ground it has sunk into
  s.add(warp(lathe([[1.75, 0], [1.3, .14], [.5, .26], [0, .28]], by(l, 12, 8, 6), { squash: .32, hard: 80 }), (x, yy, z) => [x, yy * (1 + noise(x * 2, 0, z * 3, 43) * .8), z]), 'rock', { tint: [.6, .56, .52] });
  for (const m of s.groups.values()) for (let v = 1; v < m.p.length; v += 3) m.p[v] = Math.max(-.05, m.p[v]);
  return s.shade({ reach: 1.2, rays: by(l, 36, 24, 16), dark: .34 });
});
function ringZ(R, z, r, n) { return hoop(circle(R, n, [0, 0, z], 'z'), r, 3); }
// A tower of struts, eighteen metres, and a lamp somebody still fills.
parts.iron_tower = levels(l => {
  const s = new Shape(), k = by(l, 1, 1.25, 2), T = iron({ base: [.6, .72, .8], rust: .8, foot: 2, seed: 51 }), top = 14.6, half = y => lerp(2.28, .72, Math.pow(clamp(y / top), .8)), tw = y => Math.sin(y * .16) * .1, C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const at = (c, y) => [C[c & 3][0] * half(y) + tw(y), y, C[c & 3][1] * half(y) - tw(y) * .6], add = (a, b, r, seg = by(l, 4, 3)) => s.add(strut(a, b, r * k, seg), 'iron', { tint: T });
  const ys = by(l, [0, 2.9, 5.5, 7.8, 9.8, 11.6, 13.2, top], [0, 2.9, 5.5, 7.8, 9.8, 11.6, 13.2, top], [0, 2.9, 7.8, 11.6, top]);
  for (let c = 0; c < 4; c++) {
    s.add(rod(ys.map(y => at(c, y)), .12 * k, by(l, 4, 4, 3)), 'iron', { tint: T }); if (l < 2) s.add(box(.72, .22, .72, l ? 0 : .04), 'rock', { at: [at(c, 0)[0], 0, at(c, 0)[2]], tint: ROCK });
    for (let i = 1; i < ys.length; i++) {
      if (l < 2 || i % 2) add(at(c, ys[i]), at(c + 1, ys[i]), .06, 3);
      // zigzags, up one way and the next bay the other; two hang by one end
      if (i > 1 || l === 2 && i > 1) { const [p, q] = (i + c) & 1 ? [at(c, ys[i - 1]), at(c + 1, ys[i])] : [at(c + 1, ys[i - 1]), at(c, ys[i])]; if (l < 2 && i === 3 && c === 1) add(q, [q[0] - .3, q[1] - 2.3, q[2] + .35], .045, 3); else add(p, q, .045, 3); }
    }
  }
  // the ladder
  if (l < 2) { const L = (y, f) => { const p = [0, y, half(y) - tw(y) * .6 + .12]; return [p[0] + tw(y) + f * .19, y, p[2]]; }; for (const f of [-1, 1]) s.add(rod(ys.map(y => L(y, f)), .024 * k, 3), 'iron', { tint: T }); const n = by(l, 34, 14); for (let i = 1; i < n; i++) { if (i === 9 || i === 10) continue; const y = i / n * top; s.add(strut(L(y, -1), L(y, 1), .016 * k), 'iron', { tint: WORN }); } }
  // the platform, its rail, a jib that a chain still hangs from
  s.add(box(2.5, .12, 2.5), 'iron', { at: [tw(top), top, 0], tint: RED });
  if (l < 2) { for (const [y, r] of [[.95, .03], [.5, .022]]) s.add(hoop(C.map(([x, z]) => [x * 1.2 + tw(top), top + y, z * 1.2]), r * k, 3, [0, 1, 0]), 'iron', { tint: T }); for (const [x, z] of [...C, [0, 1], [1, 0], [0, -1]]) s.add(strut([x * 1.2 + tw(top), top, z * 1.2], [x * 1.2 + tw(top), top + .97, z * 1.2], .03 * k), 'iron', { tint: T }); }
  add([.9, top - .1, .2], [2.45, top + .5, .3], .07); add([.95, top - 1.7, .2], [1.9, top + .25, .28], .04); if (l < 2) chain(s, [[2.4, top + .45, .3], [2.42, top - 4.2, .3]], { W: .2, kind: () => by(l, 'plain', 'flat'), tint: OLD, seed: 3 }); else s.add(strut([2.4, top + .4, .3], [2.4, top - 4, .3], .06), 'iron', { tint: [.45, .45, .45] });
  // the lantern: eight bars, a hat, the flame in a bowl
  const o = tw(top), n = by(l, 8, 6, 4); s.add(lathe([[.5, .12], [.56, .3], [.34, .42], [0, .44]], n, { hard: 30 }), 'iron', { at: [o, top, 0], tint: T });
  if (l < 2) for (let i = 0; i < n; i++) { const a = i / n * TAU; s.add(strut([o + Math.sin(a) * .5, top + .3, Math.cos(a) * .5], [o + Math.sin(a) * .5, top + 2.1, Math.cos(a) * .5], .028 * k), 'iron', { tint: T }); }
  s.add(lathe([[.2, 2.0], [.86, 2.02], [.88, 2.1], [.4, 2.62], [.16, 2.78], [.14, 3.0], [0, 3.4]], n, { hard: 34 }), 'iron', { at: [o, top, 0], tint: T }); s.add(lathe([[0, 2.0], [.84, 2.01]].reverse(), n), 'iron', { at: [o, top, 0], tint: [2.6, 1.5, .7], glow: .35 });
  flame(s, o, top + .42, 0, 1.15, { lod: l, wide: .26, sway: .3 }); if (l < 2) { flame(s, o + .16, top + .4, .1, .7, { lod: l, wide: .24, sway: .3 }); flame(s, o - .15, top + .4, -.08, .8, { lod: l, wide: .22, sway: .3 }); }
  return s.shade({ reach: 1.5, rays: by(l, 24, 20, 16), dark: .45 });
});
// A pit with a lid of bars that one can walk over. It is lit from far below by something cold, and they still hold on.
parts.pit_grate = levels(l => {
  const s = new Shape(), n = by(l, 16, 12, 8), T = iron({ base: [.62, .72, .8], rust: .85, seed: 61 });
  s.add(warp(lathe([[3.28, 0], [3.22, .05], [2.86, .075]], n, { hard: 60 }), (x, y, z) => { const k = 1 + noise(x * 1.3, 0, z * 1.3, 62) * .035; return [x * k, y, z * k]; }), 'rock', { tint: (x, y, z) => mul3([1.2, 1.25, 1.2], .8 + .4 * noise(Math.atan2(x, z) * 2.6, 0, 0, 63)) });
  s.add(lathe([[2.9, .02], [2.9, .11], [2.62, .11], [2.6, .02]], n, { hard: 30 }), 'iron', { tint: T });
  // its shaft, laid flat: courses of stone going down into a cold light that nobody lit
  const depth = by(l, [2.62, 2.3, 2.0, 1.72, 1.46, 1.2, .95, .7, .45, .2, 0], [2.62, 2.1, 1.6, 1.1, .6, 0], [2.62, 1.3, 0]);
  s.add(split(lathe(depth.map(r => [r, .022]), n), l ? 9 : .9), 'rock', { tint: (x, y, z) => { const r = Math.hypot(x, z), k = smooth(2.1, .1, r), c = mix3(mix3([.62, .7, .7], [.26, .5, .52], smooth(2.62, 1.5, r)), [.62, 1.75, 1.6], k ** 2.2); return mul3(c, .8 + .4 * noise(Math.atan2(x, z) * 3 + 9, r * 5, 0, 64)); }, glow: (x, y, z) => .27 * smooth(2.3, 0, Math.hypot(x, z)) ** 1.8 });
  // the lid: a web of round bars and long ones, one bent up from below
  const m = by(l, 15, 13, 9), k = by(l, 1, 1.2, 1.8);
  for (let i = 0; i < m; i++) { const a = i / m * TAU + .1, up = l < 2 && i === 4 ? .26 : 0; s.add(rod([[Math.sin(a) * .42, .075, Math.cos(a) * .42], [Math.sin(a) * 1.5, .075 + up, Math.cos(a) * 1.5], [Math.sin(a) * 2.7, .1, Math.cos(a) * 2.7]], .03 * k, by(l, 4, 3)), 'iron', { tint: T }); }
  for (const R of by(l, [.42, 1.0, 1.62, 2.2], [.42, 1.2, 2.0], [1.2])) s.add(ringY(R, .06, .035 * k, by(l, 22, 14, 9), by(l, 4, 3)), 'iron', { tint: T });
  if (l < 2) for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .3; s.add(lathe([[.07, 0], [.05, .05], [0, .06]], by(l, 6, 4)), 'iron', { at: [Math.sin(a) * 2.76, .11, Math.cos(a) * 2.76], tint: WORN }); }
  // hands: four fingers over a bar and the thumb under it
  if (l < 2) for (const [a, R, t] of [[.75, 1.62, 0], [1.06, 1.62, .3], [3.5, 2.2, -.2], [5.2, 1.0, .1]]) {
    const d = [Math.sin(a), 0, Math.cos(a)], e = [d[2], 0, -d[0]], P = (r, y, w) => [d[0] * (R + r) + e[0] * w, y, d[2] * (R + r) + e[2] * w];
    for (let i = 0; i < 4; i++) { const w = (i - 1.5) * .034 + t * .02; s.add(rod([P(.09, .03, w * .8), P(.065, .1, w), P(.0, .13 - Math.abs(i - 1.4) * .006, w * 1.1), P(-.06, .1, w * 1.15), P(-.055, .045, w * 1.1)].map((p, j) => [...p, [.012, .016, .013, .012, .007][j]]), .012, by(l, 4, 3)), 'bone', { tint: OLDBONE }); }
    if (!l) s.add(rod([[...P(.09, .03, .06), .013], [...P(.03, .09, .1), .012], [...P(-.04, .1, .08), .007]], .01, 3), 'bone', { tint: OLDBONE });
  }
  // the ring one would have to pull
  if (l < 2) s.add(hoop(circle(.26, by(l, 12, 7), [0, .3, .1], 'z').map(([x, y, z]) => [x, .12 + (y - .04) * .5, z + (y - .04) * .7]), .035, by(l, 5, 3), unit([0, -.7, .5])), 'iron', { tint: RED });
  return l < 2 ? s.shade({ reach: .35, rays: 20, dark: .55 }) : s;
});
// Two trestles, a beam, and hooks of every size: each was made for something.
parts.hook_rack = levels(l => {
  const s = new Shape(), T = iron({ base: [.75, .88, .95], rust: .7, seed: 71 }), sag = x => -.05 * (1 - (x / 2) ** 2);
  for (const x of [-1.85, 1.85]) { for (const f of [-1, 1]) s.add(beam([x, 0, f * .44], [x + .02, 2.62, f * .05], .13, .12, { bevel: l ? 0 : .015 }), 'planks', { tint: WOOD }); if (l < 2) s.add(beam([x, .7, -.36], [x, .78, .36], .1, .08), 'planks', { tint: WOOD }); }
  const top = range(by(l, 5, 3, 2), i => { const x = -2.1 + i / by(l, 4, 2, 1) * 4.2; return [x, 2.5 + sag(x), 0, .095]; }); s.add(normals(tube(top, by(l, 7, 5, 4)), 50), 'planks', { tint: WOOD }); s.add(rod([[-1.88, 1.32, .22], [0, 1.26, .23], [1.9, 1.33, .22]], by(l, .03, .035, .05), by(l, 5, 3)), 'iron', { tint: T });
  const hook = (x, y, z, k, drop, turn) => {                 // an eye, a shank, a bow with a point
    const c = Math.cos(turn), n = Math.sin(turn), P = (u, v) => [x + u * c * k, y - drop + v * k, z + u * n * k];
    if (l === 2) return s.add(rod([[x, y, z], P(0, -.5)], .02 + k * .03, 3), 'iron', { tint: T });
    if (drop > .1) chain(s, [[x, y, z], [x, y - drop, z]], { W: .07 + k * .03, kind: () => by(l, 'lean', 'flat'), tint: T, seed: x * 10 | 0 });
    s.add(rod([[...P(0, .06), .025 * k], [...P(0, -.3), .035 * k], [...P(.05, -.52), .04 * k], [...P(.2, -.62), .042 * k], [...P(.35, -.52), .03 * k], [...P(.37, -.34), .003]].filter((q, i) => !l || i !== 2), .03, by(l, 5, 3)), 'iron', { tint: T });
  };
  const r = rng(72), n = by(l, 9, 9, 6); for (let i = 0; i < n; i++) { const x = -1.55 + i * 3.1 / (n - 1); if (i === 6) continue; hook(x, 2.42 + sag(x), 0, [.5, .8, .45, 1.25, .6, .5, 0, 1.5, .4][i], [.1, .32, .05, .18, .6, .08, 0, .05, .4][i], r() * 6); }
  for (let i = 0; i < by(l, 11, 6, 0); i++) hook(-1.6 + i * 3.2 / by(l, 10, 5), 1.28, .22, .16 + r() * .18, 0, PI / 2 + (r() - .5));
  // on the greatest of them, ribs still joined to their spine
  if (l < 2) { const g = new Shape(); g.add(rod([[0, 0, 0], [.03, -.35, .04], [0, -.85, 0]], .045, by(l, 6, 4)), 'bone', { tint: OLDBONE }); for (let i = 0; i < by(l, 6, 4); i++) for (const f of [-1, 1]) g.add(rod(range(by(l, 6, 4), j => { const a = j / by(l, 5, 3) * 2.3, R = .23 + .05 * Math.sin(i * .7); return [f * Math.sin(a) * R, -.1 - i * .12 - a * .05, .02 + (1 - Math.cos(a)) * R * .8]; }), .02, 3), 'bone', { tint: OLDBONE }); s.join(g, { at: [1.2, 1.62, -.02], rot: [.1, .8, .05] }); }
  return s.shade({ reach: .8, rays: by(l, 28, 22, 14), dark: .4 });
});
// A mast on a sledge, a jib, and what it was lifting when they went away: a sheaf of long bones, tied like wood.
parts.hoist_bones = levels(l => {
  const s = new Shape(), X = -1.55, T = iron({ base: [.66, .78, .84], rust: .8, seed: 81 }), bev = by(l, .025, 0, 0);
  for (const z of [-.62, .62]) s.add(beam([-2.5, .12, z], [1.2, .12, z * 1.1], .24, .24, { bevel: bev }), 'planks', { tint: WOOD }); if (l < 2) for (const x of [-2.2, -.85, .6]) s.add(beam([x, .28, -.85], [x, .28, .85], .2, .12), 'planks', { tint: WOOD });
  s.add(normals(tube([[X, .1, 0, .2], [X + .05, 3.4, .03, .175], [X - .04, 7.35, 0, .13]], by(l, 8, 6, 4)), 45), 'planks', { tint: WOOD });
  for (const f of [-1, 1]) { s.add(beam([X, 2.9, 0], [X + .1 * f, .26, f * .78], .13, .12), 'planks', { tint: WOOD }); if (l < 2) s.add(beam([X, 2.5, 0], [X + (f > 0 ? 1.5 : -.88), .26, .1 * f], .12, .11), 'planks', { tint: WOOD }); }
  const tip = [2.05, 6.55, .02], head = [X - .04, 7.2, 0]; s.add(normals(tube([[X + .12, 1.95, 0, .12], [.35, 4.45, .03, .13], [...tip, .085]], by(l, 7, 5, 4)), 45), 'planks', { tint: WOOD });
  if (l < 2) for (const y of [.9, 1.95, 5, 7.05]) s.add(lathe([[.2, -.06], [.215, -.05], [.215, .05], [.2, .06]], by(l, 8, 6)), 'iron', { at: [X + .03 * Math.sin(y), y, .01], scale: y > 4 ? .78 : 1, tint: RED });
  // the tie, the fall, the drum with its crank
  if (l < 2) chain(s, hang(head, tip, .3, 8), { W: .2, kind: () => by(l, 'lean', 'flat'), tint: OLD, seed: 2 }); else s.add(strut(head, tip, .05), 'iron', { tint: [.45, .45, .45] });
  s.add(put(lathe([[0, -.55], [.3, -.55], [.3, -.48], [.17, -.46], [.17, .46], [.3, .48], [.3, .55], [0, .55]], by(l, 10, 7, 5), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [X + .62, 1.05, 0] }), 'iron', { tint: T });
  if (l < 2) { chain(s, [[X + .62, 1.24, .05], [.4, 4.7, .16], [tip[0], tip[1] + .1, .06]], { W: .16, kind: () => 'flat', tint: OLD, seed: 4 }); wheel(s, l, { at: [X + .62, 1.05, .72], R: .55, rim: .06, deep: .06, T, seg: by(l, 16, 10) }); }
  // the load
  const c = [tip[0], 2.55, .02], r = rng(83), n = by(l, 17, 9, 4); if (l < 2) chain(s, [[tip[0], tip[1] - .05, .02], [tip[0], 3.75, .02]], { W: .2, kind: () => by(l, 'lean', 'flat'), tint: OLD, seed: 6 }); else s.add(strut([tip[0], tip[1], .02], c, .05), 'iron', { tint: [.45, .45, .45] });
  for (let i = 0; i < n; i++) { const a = i * 2.4, R = Math.sqrt(i / n) * by(l, .36, .36, .24), y0 = c[1] - .95 + r() * .32, h = 1.5 + r() * .35, k = 1 + r() * .5; s.add(bone([c[0] + Math.sin(a) * R * k, y0, c[2] + Math.cos(a) * R * k], [c[0] + Math.sin(a + .3) * R * 1.1, y0 + h, c[2] + Math.cos(a + .3) * R * 1.1], by(l, .062, .085, .16), by(l, 5, 3)), 'bone', { tint: (...q) => mul3(OLDBONE(...q), .8 + (i % 5) * .08) }); }
  if (l < 2) { for (const y of [2.15, 2.75]) s.add(ringYat(c, y, .43, .04, by(l, 14, 8)), 'iron', { tint: RED }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + .4; s.add(strut([c[0] + Math.sin(a) * .44, 2.75, c[2] + Math.cos(a) * .44], [c[0], 3.8, c[2]], .022), 'iron', { tint: OLD }); } }
  return s.shade({ reach: 1.1, rays: by(l, 28, 22, 14), dark: .4 });
});
function ringYat(c, y, R, r, n) { return hoop(circle(R, n, [c[0], y, c[2]]), r, 3, [0, 1, 0]); }
// One of the pylons that came down through the hill with whatever stood on it: grey, straight, from another world.
parts.pylon_fallen = levels(l => {
  const s = new Shape(), k = by(l, 1, 1.35, 2.2), T = iron({ base: [1.35, 1.6, 1.7], rust: .45, dust: .4, seed: 91 }), L = 17.6, w = t => lerp(1.9, .4, Math.pow(t, .62)), knee = .52;
  // its middle line: up from the feet in the air, down again beyond the knee where it broke over itself
  const mid = t => t < knee ? [-8.6 + t * L * .99, 1.55 + Math.sin(t / knee * PI * .62) * .95, t * .7] : [-8.6 + t * L * .99, lerp(2.32, .42, ((t - knee) / (1 - knee)) ** .8), .36 + (t - knee) * 2.7], C = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const at = (c, t) => { const m = mid(t), q = t * 1.1 + .22 + (t > knee ? .35 : 0), [a, b] = C[c & 3], u = a * Math.cos(q) - b * Math.sin(q), v = a * Math.sin(q) + b * Math.cos(q), pinch = 1 - .62 * Math.exp(-(((t - knee) / .035) ** 2)), dent = l < 2 ? noise(t * 9, c * 3.1, 0, 92) * .16 : 0; return [m[0] + (t < .02 ? noise(c, 1, 2, 96) * .9 : 0), Math.max(.05, m[1] + v * w(t) * pinch * .75 + dent), m[2] + u * w(t) * .85 + dent]; };
  const add = (a, b, r) => s.add(strut(a, b, r * k), 'iron', { tint: T }), n = by(l, 13, 13, 6);
  for (let c = 0; c < 4; c++) { s.add(rod(range(n + 1, i => at(c, i / n)), .07 * k, by(l, 4, 3)), 'iron', { tint: T }); for (let i = 0; i < n; i++) { if ((i * 5 + c * 3) % 11 === 4) continue; const f = (i + c) & 1; add(at(c + f, i / n), at(c + 1 - f, (i + 1) / n), .035); if (l < 2 && i % 2 === 0) add(at(c, i / n), at(c + 1, i / n), .035); } }
  // its arms: those on the upper side reach up like ribs, those it fell on are bent under it
  for (const [t, len, up] of [[.6, 2.5, 1], [.74, 2.1, 1], [.88, 1.7, 1]]) { const a = at(0, t - .03), b = at(1, t + .03), m = mid(t), tip = [m[0] + .25, m[1] + len * up, m[2] + .55]; add(a, tip, .05); add(b, tip, .05); add(at(1, t - .03), tip, .035); if (l < 2) { add([lerp(a[0], tip[0], .5), lerp(a[1], tip[1], .5), lerp(a[2], tip[2], .5)], [lerp(b[0], tip[0], .4), lerp(b[1], tip[1], .4), lerp(b[2], tip[2], .4)], .03); s.add(lathe(by(l, range(8, i => [i & 1 ? .11 : .045, -.8 + i * .1]), [[.03, -.8], [.1, -.45], [.03, 0]]), by(l, 7, 4), { hard: 80 }), 'bone', { at: tip, rot: [.5, 0, .35], tint: [.62, .74, .68] }); } }
  // a foot torn out with its lump of concrete, wires that lie where they fell
  s.add(warp(box(1.1, .9, 1, l ? 0 : .05), (x, y, z) => [x + noise(x * 2, y * 2, z * 2, 93) * .15, y + noise(z * 2, y, x, 94) * .1, z + noise(y * 2, x, z * 2, 95) * .15]), 'rock', { at: [-8.1, .02, 1.5], rot: [.2, .4, .3], tint: mul3([1.5, 1.55, 1.5], 1) });
  if (l < 2) for (const [x, z, e] of [[2.2, 2.3, 1], [5, 1.6, -1]]) s.add(rod(range(by(l, 9, 5), i => { const t = i / by(l, 8, 4); return [x + Math.sin(t * 5) * .5 + t * 2.4 * e, .03 + Math.sin(t * PI) * .05 + (t === 0 ? 1.2 : 0), z + t * .7 + Math.sin(t * 9) * .2]; }), .02 * k, 3), 'iron', { tint: [.5, .55, .56] });
  return s.shade({ reach: 1.2, rays: by(l, 20, 18, 14), dark: .5 });
});
// A door frame that stands alone. Its leaf is open; on the inside somebody has counted the days.
parts.door_alone = levels(l => {
  const s = new Shape(), T = iron({ base: [.7, .82, .9], rust: .7, foot: .7, seed: 101 }), D = iron({ base: [.56, .66, .72], rust: .85, foot: .9, seed: 102 }), bev = by(l, .03, 0, 0), W = .84;
  s.add(box(2.6, .14, 1.15, l ? 0 : .04), 'rock', { at: [0, 0, 0], tint: ROCK });
  for (const f of [-1, 1]) { s.add(put(l < 2 ? split(box(.38, 3.35, .44, bev), 1.2) : box(.38, 3.35, .44), { at: [f * (W + .19), .1, 0] }), 'iron', { tint: T }); if (l < 2) { s.add(put(box(.5, .34, .56, bev), { at: [f * (W + .19), .1, 0] }), 'iron', { tint: RED }); for (let i = 0; i < by(l, 5, 0); i++) for (const z of [-1, 1]) s.add(put(lathe([[.05, 0], [.034, .03], [0, .036]], 5), { rot: [z * PI / 2, 0, 0], at: [f * (W + .19), .8 + i * .58, z * .22] }), 'iron', { tint: WORN }); } }
  // the lintel, bowed under nothing, with teeth of iron along its top
  s.add(warp(split(box(2.62, .5, .54, bev), by(l, .7, 1.4, 9)), (x, y, z) => [x, y + 3.36 + (1 - (x / 1.3) ** 2) * .12, z]), 'iron', { tint: T });
  for (let i = 0; i < by(l, 9, 5, 0); i++) { const x = -1.1 + i * 2.2 / by(l, 8, 4); s.add(tube([[x, 3.84 + (1 - (x / 1.3) ** 2) * .12, 0, .045], [x + .02, 4.02 + (i % 3) * .04, .01, .002]], by(l, 4, 3), { cap: false }), 'iron', { tint: OLD }); }
  // the leaf, thrown wide on its two hinges
  const leaf = new Shape(), LW = 1.6; leaf.add(put(l < 2 ? split(box(LW, 3.12, .1, l ? 0 : .015), .8) : box(LW, 3.12, .1), { at: [LW / 2, 0, 0] }), 'iron', { tint: D });
  if (l < 2) { for (const y of [.35, 1.5, 2.65]) leaf.add(put(box(LW - .06, .2, .16, bev * .6), { at: [LW / 2, y, 0] }), 'iron', { tint: T }); leaf.add(put(box(.3, .42, .18, bev), { at: [LW - .24, 1.18, 0] }), 'iron', { tint: RED }); leaf.add(hoop(circle(.13, by(l, 9, 6), [LW - .24, 1.28, -.13], 'z'), .022, 3), 'iron', { tint: WORN }); }
  if (!l) { const r = rng(103); for (let row = 0; row < 4; row++) for (let i = 0; i < 17 - row * 2; i++) { const x = .16 + i * .075 + Math.floor(i / 5) * .06, y = 2.34 - row * .2; if (x > LW - .12) break; for (const f of [-1]) { const m = { p: [], n: [], uv: [], i: [0, 1, 2, 0, 2, 3] }, a = (r() - .5) * .02, h = .11 + r() * .03; for (const [u, v] of [[.007, 0], [-.007, 0], [-.005 + a, h], [.006 + a, h]]) { m.p.push(x + u, y + v, -.053); m.n.push(0, 0, -1); m.uv.push(u, v); } leaf.add(m, 'iron', { tint: [3.4, 3.6, 3.6] }); } } }
  s.join(leaf, { at: [-W + .02, .16, -.2], rot: [0, 1.92, 0] }); if (l < 2) for (const y of [.75, 2.7]) s.add(put(cylinder(.07, .3, by(l, 7, 5)), { at: [-W + .02, y, -.24] }), 'iron', { tint: WORN });
  // keys: every one that was ever tried
  if (l < 2) { const r = rng(104), n = by(l, 13, 6); for (let i = 0; i < n; i++) { const x = -.72 + i * 1.44 / (n - 1), d = .14 + r() * .34, y = 3.38 + (1 - (x / 1.3) ** 2) * .12, z = .2 + (r() - .5) * .06, k = .8 + r() * .5; s.add(strut([x, y, z], [x, y - d, z], .006, 3), 'iron', { tint: OLD }); s.add(hoop(circle(.032 * k, by(l, 6, 4), [x, y - d - .03 * k, z], 'z'), .009, 3), 'iron', { tint: WORN }); s.add(strut([x, y - d - .06 * k, z], [x, y - d - .2 * k, z], .009, 3), 'iron', { tint: WORN }); if (!l) s.add(box(.04 * k, .035, .008), 'iron', { at: [x + .022, y - d - .2 * k, z], tint: WORN }); } }
  return s.shade({ reach: 1.2, rays: by(l, 32, 24, 16), dark: .4 });
});
// Nobody knows. A bed of iron with a gutter, five cuffs, and over it a comb of rods on a rack that a wheel lets down.
parts.engine_bed = levels(l => {
  const s = new Shape(), T = iron({ base: [.76, .9, .98], rust: .6, seed: 111 }), G = iron({ base: [.6, .7, .76], rust: .85, foot: .5, seed: 112 }), bev = by(l, .02, 0, 0);
  for (const x of [-1.25, 1.25]) for (const f of [-1, 1]) s.add(beam([x, 0, f * .42], [x * .94, .82, f * .34], .12, .12, { bevel: bev }), 'iron', { tint: G }); if (l < 2) for (const f of [-1, 1]) s.add(beam([-1.2, .22, f * .4], [1.2, .22, f * .4], .07), 'iron', { tint: G });
  // the bed is hollowed along its middle and slopes to one end, where a spout is and a pail
  s.add(sheet((u, v) => { const x = (u - .5) * 2.7, z = (v - .5) * .98; return [x, .92 - .1 * Math.cos(v * TAU + PI) * .5 - .05 - x * .035 - .06 * Math.exp(-(((v - .5) / .13) ** 2)), z]; }, by(l, 8, 5, 2), by(l, 9, 6, 3), { width: 2.7, height: 1 }), 'iron', { tint: (x, y, z, ...q) => mix3(T(x, y, z, ...q), [.42, .3, .25], Math.exp(-((z / .16) ** 2)) * .8) });
  for (const f of [-1, 1]) s.add(beam([-1.36, .9, f * .5], [1.36, .81, f * .5], .07, .13, { bevel: bev }), 'iron', { tint: G });
  if (l < 2) { s.add(sheet((u, v) => { const a = (v - .5) * 2.6; return [1.33 + u * .42, .76 - u * .16 - Math.cos(a) * .07, Math.sin(a) * .09]; }, 2, 4, { width: .4, height: .3 }), 'iron', { tint: RED }); s.add(lathe([[.17, 0], [.21, .34], [.225, .34], [.19, .3], [.16, .05], [0, .05]], by(l, 10, 6), { hard: 30 }), 'iron', { at: [1.62, 0, 0], tint: G }); s.add(rod(range(7, i => [1.62 + Math.cos(i / 6 * PI) * .21, .33 + Math.sin(i / 6 * PI) * .1, .17 * Math.sin(i / 6 * PI)]), .01, 3), 'iron', { tint: WORN }); }
  if (l === 2) s.add(lathe([[.17, 0], [.225, .34], [0, .34]], 5), 'iron', { at: [1.62, 0, 0], tint: G });
  // five cuffs, not where a man has five of anything
  if (l < 2) for (const [x, z] of [[-1.02, .02], [-.5, .3], [-.42, -.3], [.35, .08], [1.0, -.18]]) s.add(put(hoop(range(by(l, 9, 6), i => { const a = i / by(l, 9, 6) * TAU; return [0, Math.cos(a) * .1, Math.sin(a) * .1]; }), .022, 3, [1, 0, 0]), { at: [x, .95 - x * .035, z] }), 'iron', { tint: WORN });
  // the gantry
  for (const f of [-1, 1]) { s.add(beam([-.35, 0, f * .78], [-.35, 2.95, f * .7], .15, .17, { bevel: bev }), 'iron', { tint: G }); if (l < 2) s.add(beam([.5, 0, f * .78], [-.3, 1.3, f * .76], .09), 'iron', { tint: G }); else s.add(strut([.5, 0, f * .78], [-.3, 1.3, f * .76], .06, 3), 'iron', { tint: G }); }
  s.add(beam([-.35, 2.98, -.92], [-.35, 2.98, .92], .24, .24, { bevel: bev }), 'iron', { tint: G }); s.add(l < 2 ? beam([-.85, 1.98, 0], [.75, 1.98, 0], .16, .14, { bevel: bev }) : strut([-.85, 1.98, 0], [.75, 1.98, 0], .085, 3), 'iron', { tint: T });
  s.add(beam([-.35, 1.95, 0], [-.35, 3.08, 0], .11, .11), 'iron', { tint: T }); if (!l) for (let i = 0; i < 6; i++) s.add(box(.05, .06, .1), 'iron', { at: [-.27, 2.12 + i * .13, 0], tint: WORN });
  // the comb: nine rods, each a little longer, each with another end
  for (let i = 0; i < by(l, 9, 9, 3); i++) { const q = by(l, i, i, i * 4), x = -.78 + q * .18, d = .3 + q * .062, y = 1.98; s.add(strut([x, y, 0], [x, y - d, 0], by(l, .016, .02, .035), by(l, 5, 3)), 'iron', { tint: WORN }); if (l) continue; const e = [x, y - d, 0]; if (q % 3 === 0) s.add(lathe([[0, -.1], [.014, 0]], 5), 'iron', { at: e, tint: WORN }); else if (q % 3 === 1) s.add(put(lathe([[0, -.03], [.045, -.015], [.05, .02], [.03, .02], [0, 0]], 8), { rot: [.5, 0, 0] }), 'iron', { at: e, tint: WORN }); else s.add(hoop(circle(.035, 7, [e[0], e[1] - .035, 0], 'z'), .008, 3), 'iron', { tint: WORN }); }
  wheel(s, l, { at: [-.35, 2.3, .98], R: .62, rim: .07, deep: .08, T, seg: by(l, 20, 12, 7) }); if (l < 2) { s.add(strut([-.35, 2.3, .65], [-.35, 2.3, 1.12], .05, 5, true), 'iron', { tint: RED }); s.add(strut([-.35 + .42, 2.68, 1.0], [-.35 + .42, 2.68, 1.2], .03, 5, true), 'planks', { tint: [1.5, 1.35, 1.1] }); }
  // its counterweights, on chains over the beam
  if (l < 2) for (const [z, y] of [[-.86, 1.1], [-.6, 1.75]]) { chain(s, [[-.55, 3.0, z], [-.55, y + .36, z]], { W: .08, kind: () => 'flat', tint: OLD, seed: 3 }); s.add(lathe([[0, 0], [.13, .02], [.15, .1], [.12, .3], [.04, .36], [0, .36]], by(l, 9, 6), { hard: 40 }), 'iron', { at: [-.55, y, z], tint: G }); }
  else for (const [z, y] of [[-.86, 1.1], [-.6, 1.75]]) s.add(lathe([[0, 0], [.15, .1], [.05, .36], [0, .36]], 4), 'iron', { at: [-.55, y, z], tint: G });
  return s.shade({ reach: 1, rays: by(l, 30, 22, 14), dark: .38 });
});
// Nobody knows this one either. A ring one could stand in, nine arms that slide inward to one point at the height of a
// heart, a small stool, and a horn as if someone were meant to listen.
parts.engine_ring = levels(l => {
  const s = new Shape(), T = iron({ base: [.74, .88, .95], rust: .65, seed: 121 }), G = iron({ base: [.58, .68, .74], rust: .9, foot: .6, seed: 122 }), R = 1.5, cy = 1.72, bev = by(l, .025, 0, 0);
  s.add(put(lathe([[R - .1, -.13], [R + .08, -.13], [R + .08, .13], [R - .1, .13], [R - .1, -.13]], by(l, 28, 18, 10), { hard: 30 }), { rot: [PI / 2, 0, 0], at: [0, cy, 0] }), 'iron', { tint: G }); if (!l) for (const z of [-.13, .13]) s.add(hoop(circle(R + .02, 26, [0, cy, z], 'z'), .025, 3), 'iron', { tint: WORN });
  for (const f of [-1, 1]) for (const z of [-1, 1]) s.add(beam([f * 1.45, 0, z * .75], [f * 1.28, 1.1, z * .1], .13, .13, { bevel: bev }), 'iron', { tint: G }); for (const f of [-1, 1]) s.add(beam([f * 1.45, .06, -.82], [f * 1.45, .06, .82], .17, .12, { bevel: bev }), 'iron', { tint: G });
  const at = [0, 1.42, 0];
  for (let i = 0; i < by(l, 9, 9, 7); i++) {
    const a = i / by(l, 9, 9, 7) * TAU + .2, o = [Math.sin(a) * (R + .16), cy + Math.cos(a) * (R + .16), 0], to = sub3(at, o), n = Math.hypot(...to), Y = unit(to), stop = n * [.86, .7, .9, .55, .8, .88, .62, .84, .74][i], P = d => add3(o, Y, d), [X, Z] = across(Y);
    s.add(strut(P(0), P(.62), by(l, .06, .065, .08), by(l, 7, 4, 3), l < 2), 'iron', { tint: RED }); s.add(strut(P(.6), P(stop), by(l, .024, .03, .045), by(l, 5, 3)), 'iron', { tint: WORN });
    if (l < 2) { s.add(lay(lathe([[.03, 0], [.075, .03], [.085, .1], [.07, .1], [.05, .04], [0, .03]], by(l, 9, 5), { hard: 50 }), P(stop - .02), X, Y, Z), 'iron', { tint: T }); if (!l) s.add(lay(put(box(.17, .05, .05), {}), P(.42), X, Y, Z), 'iron', { tint: WORN }); }
  }
  // the horn, bent to where an ear would be
  const horn = range(by(l, 9, 6, 4), i => { const t = i / by(l, 8, 5, 3); return [1.62 - Math.sin(t * 1.5) * .2, 2.0 - t * .75, .35 + t * .9 + Math.sin(t * PI) * .15, lerp(.04, .1, t) + t ** 5 * .2]; }); s.add(tube(horn, by(l, 9, 6, 4), { cap: false }), 'iron', { tint: T }); if (l < 2) { const e = horn[horn.length - 1], b = horn[horn.length - 2], Y = unit(sub3(b, e)), [X, Z] = across(Y); s.add(lay(lathe([[0, .3], [.09, .1], [.29, 0]].reverse(), by(l, 9, 6)), e.slice(0, 3), X, Y, Z), 'iron', { tint: [.5, .56, .56] }); }
  // the stool; its seat is worn
  if (l < 2) { s.add(put(cylinder(.2, .05, by(l, 10, 6)), { at: [.75, .44, .82] }), 'planks', { tint: [1.45, 1.3, 1.1] }); for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; s.add(strut([.75 + Math.sin(a) * .11, .45, .82 + Math.cos(a) * .11], [.75 + Math.sin(a) * .2, 0, .82 + Math.cos(a) * .2], .022, 4), 'planks', { tint: WOOD }); } }
  return s.shade({ reach: 1, rays: by(l, 30, 22, 14), dark: .38 });
});
await build(parts);
