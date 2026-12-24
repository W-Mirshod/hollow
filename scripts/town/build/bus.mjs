// The Folded Town: the double-decker the survivors came in, and what lies about it. Our own design, about 1965: full front,
// platform at the back left, a door by the driver. It has gone into a hole with its left front wheel and stands askew. The
// lower deck can be walked through (its floor is the street's: the world is flat). Rows and solids: public/town/parts-cars.js; where it stands: the end of public/town/lands-core.js.
//
// Its skin is one strip round the whole bus, cut into cells: u runs along it in metres from the middle of its nose (to the
// left, +x, positive; to the right negative), v is the height. So windows, doors and rounded corners are all the same thing.
import { THREE } from '../../plain/tools.mjs';
import { Shape, box, put, lathe, cylinder, sheet, tube, normals, build, rng, clamp, lerp, smooth, fbm, face, boxUV } from '../../plain/kit.mjs';
import { wheel, chrome, painted, misted, mul, net, sweep, ribbon, both, back, mirror, orient, join2, glazed, bend, coat, strip, clean, DARK, LENS, suitcase } from '../car.mjs';

const W = 1.22, ZF = 4.58, ZB = -4.6, RF = .42, RB = .16, BOW = .1;
const mix3 = (a, b, k) => a.map((v, j) => lerp(v, b[j], k));
const RED = [.3, .035, .028], CREAM = [.5, .45, .34], WARM = [1, .62, .26], IRON = [.4, .37, .34];
/* ---------------------------------------------------------------- the strip */
const c1 = W - RF, a1 = c1 + RF * Math.PI / 2, side0 = ZF - BOW - RF, side1 = ZB + RB, a2 = a1 + side0 - side1, a3 = a2 + RB * Math.PI / 2, LEN = a3 + W - RB;
const along = z => a1 + side0 - z;                                  // where on the strip the flank's point z is
const lay = T => y => { for (let k = 1; k < T.length; k++) if (y <= T[k][0]) return lerp(T[k - 1][1], T[k][1], (y - T[k - 1][0]) / (T[k][0] - T[k - 1][0])); return T[T.length - 1][1]; };
const tuck = lay([[.2, .035], [.6, 0], [2.1, .005], [2.5, -.012], [2.86, .012], [3.64, .06], [3.9, .11], [4.12, .24], [4.26, .46], [4.33, .76], [4.36, 1.1]]);
const rake = lay([[.2, .04], [.6, 0], [1.2, .01], [2.1, .06], [2.5, .045], [2.86, .08], [3.64, .24], [3.9, .32], [4.12, .5], [4.26, .8], [4.33, 1.2], [4.36, 1.7]]);
function rim(u, y, off = 0) {
  const a = Math.abs(u), e = u < 0 ? -1 : 1, t = tuck(y) - off, k = rake(y) - off, f = Math.max(.03, RF - .6 * Math.max(t, k)), b = Math.max(.02, RB - .6 * t), X = W - t, zf = ZF - k, zb = ZB + t * .6, cz = zf - BOW - f, bz = zb + b; let x, z;
  if (a < c1) { x = a / c1 * (X - f); z = zf - BOW * (a / c1) ** 2; } else if (a < a1) { const g = (a - c1) / RF; x = X - f + Math.sin(g) * f; z = cz + Math.cos(g) * f; }
  else if (a < a2) { x = X; z = Math.min(cz, Math.max(bz, side0 - (a - a1))); } else if (a < a3) { const g = (a - a2) / RB; x = X - b + Math.cos(g) * b; z = bz - Math.sin(g) * b; } else { x = (LEN - a) / (W - RB) * (X - b); z = zb; }
  return [e * Math.max(0, x), y, z];
}
const F = (u, v) => rim(u, v), Fin = (u, v) => rim(u, v, -.055);
const look = u => { const [x, , z] = rim(u, 1), a = Math.abs(u); return a < c1 ? [0, 0, 1] : a < a1 ? [x, 0, 1] : a < a2 ? [Math.sign(u), 0, 0] : a < a3 ? [x, 0, z * .3] : [0, 0, -1]; };
const facing = (u, y = 1) => { const p = rim(u + .02, y), q = rim(u - .02, y), x = q[2] - p[2], z = p[0] - q[0], l = Math.hypot(x, z) || 1, o = look(u), s = x * o[0] + z * o[2] < 0 ? -1 : 1; return [x / l * s, 0, z / l * s]; };
/* ---------------------------------------------------------------- what is cut into it */
const WINDOW = { v0: 1.24, v1: 2.02 }, UPPER = { v0: 2.95, v1: 3.55 };
const DOOR = [2.84, 1.72], PLATFORM = [-3.2, -4.34], AXLES = [[3.5, .54], [-2.3, .56]], WHEEL = .47;
// The pillars of the lower deck, left and right, and of the upper one, front to back.
const LOW_L = [1.72, .74, -.24, -1.22, -2.2, -3.2], LOW_R = [3.55, 2.62, 1.64, .66, -.32, -1.3, -2.28, -3.26], UP = [3.7, 2.72, 1.74, .76, -.22, -1.2, -2.18, -3.16, -4.14];
// Which panes are gone (the ones the light and the eye go through); the others are misted and glow while its lamps burn.
const GONE = new Set(['L0', 'L2', 'L3', 'R2', 'R4', 'R5']), DEAD = new Set(['U-3', 'U5']);
const paintRed = painted(RED, { seed: 81, sill: .24, rust: .28, arches: AXLES.map(([z, R]) => [z, .47, R]) }), paintCream = painted(CREAM, { seed: 82, sill: .1, rust: .35, grime: 0 });

function cells(q) {
  // [u0, u1, v0, v1, paint, windows, extra points of its outline, name]
  const out = [], C = q ? 1 : 3, mids = (a, b) => { const l = []; for (let i = 1; i < C; i++) l.push(lerp(a, b, i / C)); return l; };
  const win = (u0, u1, B, name, m = .07) => ({ u0: Math.min(u0, u1) + m, u1: Math.max(u0, u1) - m, ...B, r: [.07, .07], n: 1, name, gone: GONE.has(name) });
  const add = (u0, u1, v0, v1, paint, wins = [], more = {}) => out.push({ u0, u1, v0, v1, paint, wins, ...more });
  const red = paintRed, cream = paintCream;
  for (const e of [1, -1]) {
    const bowed = q ? [] : [e * c1 * .35, e * c1 * .7], U = z => e * along(z), corner = [e * c1, e * a1], S = e > 0 ? 'L' : 'R';
    /* below the windows: skirt, arches; between the decks; the front and its corners */
    const stops = e > 0 ? [side0, DOOR[0]] : [side0, ...LOW_R.filter(z => z < side0)], low = e > 0 ? [LOW_L[0], ...LOW_L.slice(1)] : null;
    for (const [v0, v1, paint] of [[.24, 1.18, red], [2.1, 2.86, red]]) { add(0, corner[0], v0, v1, paint, [], { front: true, mids: bowed }); add(...corner, v0, v1, paint, [], { mids: mids(...corner) }); }
    const skirt = (z0, z1) => { const A = AXLES.find(([z, R]) => z - R > z1 - .01 && z + R < z0 + .01); add(U(z0), U(z1), .24, 1.18, red, [], { arch: A && A.map((v, i) => i ? v : U(v)) }); };
    if (e > 0) { skirt(side0, DOOR[0]); for (const [a, b] of [[1.72, .2], [.2, -1.3], [-1.3, -3.2]]) skirt(a, b); skirt(PLATFORM[1], side1); }
    else for (const [a, b] of [[side0, 2.6], [2.6, .5], [.5, -1.3], [-1.3, -3.4], [-3.4, side1]]) skirt(a, b);
    /* the lower windows */
    if (e > 0) { add(U(side0), U(DOOR[0]), 1.18, 2.1, cream, [win(U(3.98), U(3.0), WINDOW, 'LC', .02)]); for (let i = 0; i + 1 < LOW_L.length; i++) add(U(LOW_L[i]), U(LOW_L[i + 1]), 1.18, 2.1, cream, [win(U(LOW_L[i]), U(LOW_L[i + 1]), WINDOW, 'L' + i)]); add(U(PLATFORM[1]), U(side1), 1.18, 2.1, cream); }
    else { const l = [side0, ...LOW_R]; for (let i = 0; i + 1 < l.length; i++) add(U(l[i]), U(l[i + 1]), 1.18, 2.1, cream, [win(U(l[i]), U(l[i + 1]), WINDOW, 'R' + i)]); add(U(-3.26), U(side1), 1.18, 2.1, red); }
    add(0, corner[0], 1.18, 2.1, cream, [{ u0: e > 0 ? .045 : -c1 - .02, u1: e > 0 ? c1 + .02 : -.045, v0: 1.26, v1: 2.02, r: [.08, .08], n: 1, name: 'F' + S }], { front: true, over: true, mids: bowed }); add(...corner, 1.18, 2.1, cream, [], { mids: mids(...corner) });
    /* between the decks, and the upper windows */
    for (const [a, b] of [[side0, 1.6], [1.6, -.8], [-.8, -3.2], [-3.2, side1]]) add(U(a), U(b), 2.1, 2.86, red);
    const up = [side0, ...UP, side1]; for (let i = 0; i + 1 < up.length; i++) add(U(up[i]), U(up[i + 1]), 2.86, 3.64, cream, up[i] - up[i + 1] > .6 ? [win(U(up[i]), U(up[i + 1]), UPPER, 'U' + (e < 0 ? '-' : '') + i)] : []);
    add(0, corner[0], 2.86, 3.64, cream, [{ u0: e > 0 ? .045 : -c1 - .02, u1: e > 0 ? c1 + .02 : -.045, ...UPPER, r: [.08, .08], n: 1, name: 'UF' + S }], { front: true, over: true, mids: bowed }); add(...corner, 2.86, 3.64, cream, [], { mids: mids(...corner) });
    /* the tail: a corner, and half of what is between */
    const t = [e * a2, e * a3]; for (const [v0, v1, paint] of [[.24, 1.18, red], [1.18, 2.1, cream], [2.1, 2.86, red], [2.86, 3.64, cream]]) { add(...t, v0, v1, paint, [], { mids: q ? [] : [(t[0] + t[1]) / 2] }); const w = v0 === 1.18 ? { v0: 1.3, v1: 1.98 } : v0 === 2.86 ? UPPER : null; add(t[1], e * LEN, v0, v1, paint, w ? [{ u0: Math.min(t[1], e * LEN) + (e > 0 ? .14 : .05), u1: Math.max(t[1], e * LEN) - (e > 0 ? .05 : .14), ...w, r: [.08, .08], n: 1, name: (v0 > 2 ? 'UB' : 'B') + S }] : [], { back: true }); }
  }
  return out;
}
// A cell's border; one with a wheel in it has the arch bitten out of its foot.
function border({ u0, u1, v0, v1, mids = [], arch }, q) {
  const lo = Math.min(u0, u1), hi = Math.max(u0, u1), m = mids.slice().sort((a, b) => a - b), foot = [[lo, v0]]; for (const u of m) foot.push([u, v0]);
  if (arch) { const n = q ? 4 : 9; for (let i = 0; i <= n; i++) { const a = Math.PI * (1 - i / n), y = .47 + Math.sin(a) * arch[1] * .98; if (y > v0) foot.push([arch[0] + Math.cos(a) * arch[1], i === 0 || i === n ? v0 : y]); } }
  return [...foot, [hi, v0], [hi, v1], ...m.reverse().map(u => [u, v1]), [lo, v1]];
}

/* ---------------------------------------------------------------- the shell */
// It has settled over the wheel that went in: the skin leans, the floor (and what stands on it) stays level.
const settle = (x, y, z) => { const k = smooth(.12, .9, y); return [x + .022 * Math.max(0, y - .3), y - .12 * k * (.55 * z / 3 + .45 * x / 1.2), z + .016 * Math.max(0, y - .3)]; };
const settled = s => { for (const g of s.groups.values()) for (let v = 0; v < g.p.length; v += 3) { const p = settle(g.p[v], g.p[v + 1], g.p[v + 2]); g.p[v] = p[0]; g.p[v + 1] = p[1]; g.p[v + 2] = p[2]; } return s; };
const trim = chrome(.55);

function shell(q) {
  const s = new Shape(), r = rng(83);
  if (q === 2) {
    const us = [0, c1, a1, a2, LEN], loop = y => [...us.slice().reverse().map(u => rim(-u, y)), ...us.slice(1).map(u => rim(u, y))], strip = (y0, y1, layer, tint) => s.add(orientOut(net([loop(y0), loop(y1)], { hard: 40 })), layer, { tint });
    strip(.24, 1.18, 'paint', mul(RED, .8)); strip(1.18, 1.3, 'paint', CREAM); strip(1.3, 1.96, 'glass', [1, 1, 1]); strip(1.96, 2.1, 'paint', CREAM); strip(2.1, 2.86, 'paint', mul(RED, .9)); strip(2.86, 2.96, 'paint', CREAM); strip(2.96, 3.52, 'glass', [1, 1, 1]); strip(3.52, 3.64, 'paint', CREAM); strip(3.64, 4.12, 'paint', mul(CREAM, .7)); const top = loop(4.12), m = { p: top.flat(), n: top.flatMap(() => [0, 1, 0]), uv: top.flatMap(p => [p[0], p[2]]), i: [] }; for (let i = 1; i + 1 < top.length; i++) m.i.push(0, i, i + 1); s.add(orient(m), 'paint', { tint: mul(CREAM, .7) });
    for (const e of [1, -1]) for (const [z] of AXLES) wheel(s, [e * 1.08, WHEEL, z], { r: WHEEL, w: .3, side: e, sag: e > 0 && z > 0 ? .16 : 0 }, 2); return settled(s);
  }
  for (const c of cells(q)) {
    const wins = c.wins.map(w => ({ ...w, frame: .02 })), outline = border(c, q), out = u => look(u);
    // (a window that reaches a little into the rounded corner is laid on, not cut in)
    const inside = c.over ? wins.map(w => ({ ...w, u0: Math.max(w.u0, Math.min(c.u0, c.u1) + .015), u1: Math.min(w.u1, Math.max(c.u0, c.u1) - .015) })) : wins, gone = q ? inside.map(w => ({ ...w, gone: false })) : inside;
    glazed(s, F, { outline, wins: gone, out, size: [1, 1], paint: c.paint, glass: misted(84), trim, deep: .05, flat: true }, q);
    // Its inner side, for whoever looks in through a window that is gone, or stands inside.
    if (!q && c.v1 <= 2.11 && !c.front) glazed(s, Fin, { outline, wins: inside.map(w => ({ ...w, gone: true, frame: .0 })), out: u => look(u).map(v => -v), size: [1, 1], paint: c.v0 < 1 ? [.2, .24, .17] : [.36, .32, .22], glass: [1, 1, 1], trim, deep: 0, flat: true }, 1);
  }
  /* bands of moulding round it, at the waist and over and under the upper windows */
  const us = q ? [0, c1, a1, a2, a3, LEN] : [0, c1 * .35, c1 * .7, c1, lerp(c1, a1, 1 / 3), lerp(c1, a1, 2 / 3), a1, a1 + 2.2, a1 + 4.4, a1 + 6.6, a2, (a2 + a3) / 2, a3, LEN], loop = [...us.slice().reverse().map(u => -u), ...us.slice(1)];
  if (!q) for (const y of [1.18, 2.1, 2.86, 3.64]) for (const run of [loop.filter(u => u <= along(DOOR[0]) + .01 || y > 2), ...(y > 2 ? [] : [[along(1.72), along(-.7), along(-3.2)]])]) { if (y < 2 && run.length > 3 && run[run.length - 1] < along(DOOR[0]) - .1) run.push(along(DOOR[0])); const P = run.map(u => rim(u, y)), N = run.map(u => facing(u, y)); s.add(clean(sweep(P, N, [[0, .022], [.02, .008], [0, -.022]], 60)), 'paint', { tint: mul(CREAM, .75) }); }
  /* the roof: a dome drawn in from the strip */
  { const ys = q ? [3.64, 4.12, 4.33] : [3.64, 3.9, 4.12, 4.26, 4.33, 4.36], rows = ys.map(y => loop.map(u => rim(u, y))), m = net(rows, { hard: 40 }); s.add(strip(orientOut(m, 3.2)), 'paint', { tint: painted(mul(CREAM, .62), { seed: 86, sill: 0, grime: 0, rust: .5 }) }); const top = rows[rows.length - 1], cap = { p: [], n: [], uv: [], i: [] }, h = top.length >> 1; for (let i = 0; i <= h; i++) for (const p of [top[h - i], top[h + i]]) { cap.p.push(...p); cap.n.push(0, 1, 0); cap.uv.push(p[0], p[2]); } for (let i = 0; i < h; i++) { const k = i * 2; cap.i.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } s.add(coat(orient(cap)), 'paint', { tint: mul(CREAM, .5) }); }
  /* its face: radiator, lamps, the blind over the driver, wipers, a mirror each side */
  const on = (u, y, o) => rim(u, y, o), panel = (u0, u1, y0, y1, o, layer, tint, n = q ? 1 : 3) => { const xs = Array.from({ length: n + 1 }, (_, i) => lerp(u0, u1, i / n)); s.add((layer === 'paint' ? clean : boxUV)(orientOut(net([xs.map(u => on(u, y0, o)), xs.map(u => on(u, y1, o))], { hard: 40 }))), layer, { tint }); };
  panel(-.34, .34, .5, 1.1, .012, 'iron', [.09, .085, .08]); panel(-.62, .62, 2.3, 2.7, .012, 'glass', [.6, .6, .6]); panel(-.5, .5, 2.37, 2.63, .016, 'paint', (x, y) => mul([.42, .38, .27], .35 + .9 * smooth(-.1, .5, fbm(x * 5, y * 6, 1, 9, 2))), q ? 1 : 7);
  if (!q) {
    for (let i = 0; i < 9; i++) { const u = lerp(-.3, .3, i / 8), a = on(u, .53, .014), b = on(u, 1.07, .014); s.add(clean(ribbon([a, b], [[0, 0, 1], [0, 0, 1]], .02, .012)), 'paint', { tint: chrome(1.2) }); }
    for (const [y, h] of [[1.1, .025], [.49, .02]]) { const xs = [-.37, 0, .37], P = xs.map(u => on(u, y, .01)); s.add(clean(sweep(P, xs.map(() => [0, 0, 1]), [[0, h], [.03, h * .5], [.03, -h * .5], [0, -h]], 60)), 'paint', { tint: chrome(1.1) }); }
    for (const e of [1, -1]) { const p = on(e * .62, .74, 0), o = { at: [p[0], .74, p[2] - .02], rot: [Math.PI / 2, 0, 0] }; s.add(clean(lathe([[.135, 0], [.13, .05], [.11, .035]], 12, { hard: 80 })), 'paint', { ...o, tint: chrome(1.1) }); s.add(clean(lathe([[.112, .03], [.07, .055], [0, .065]], 12, { hard: 80 })), 'paint', { ...o, tint: LENS }); const f = on(e * .62, .44, 0); s.add(clean(lathe([[.07, 0], [.06, .05], [0, .055]], 8, { hard: 60 })), 'paint', { at: [f[0], .44, f[2] - .01], rot: [Math.PI / 2, 0, 0], tint: [.5, .36, .1] });
      const w = [on(e * .42, 1.23, .02), on(e * .3, 1.62, .03), on(e * .22, 1.9, .02)]; s.add(ribbon(w, w.map(() => [0, 0, 1]), .014, .002), 'paint', { tint: DARK });
      const a = rim(e * (a1 - .1), 1.95, 0); s.add(tube([[a[0], 1.95, a[2], .012], [a[0] + e * .06, 2.05, a[2] + .16, .012], [a[0] + e * .08, 1.9, a[2] + .2, .01]], 4, { cap: false }), 'iron', { tint: [.3, .3, .3] }); s.add(clean(put(box(.16, .3, .035), { rot: [0, e * -.25, 0], at: [a[0] + e * .08, 1.62, a[2] + .2] })), 'paint', { tint: (x, y, z, nx, ny, nz) => nz < -.5 ? [.14, .16, .19] : [.05, .05, .055] }); }
    // Posters between the decks: whatever they sold has run down in the rain.
    for (const [z0, z1, e, c, d] of [[2.1, -.2, 1, [.44, .4, .3], [.1, .2, .22]], [1.2, -1.6, -1, [.4, .36, .28], [.32, .13, .06]]]) { const n = 8, us2 = Array.from({ length: n + 1 }, (_, i) => e * along(lerp(z0, z1, i / n))), g = [2.28, 2.42, 2.56, 2.7].map(y => us2.map(u => rim(u, y, .008))); s.add(strip(orientOut(net(g, { hard: 30 }))), 'paint', { tint: (x, y, z) => { const k = smooth(-.05, .3, fbm(z * 1.7, y * 2.2, e, 87, 2)), w = .6 + .5 * smooth(-.4, .5, fbm(z * 6, y * .8, 2, 88, 2)); return mul(c.map((v, i) => lerp(v, d[i], k)), w); } }); for (const y of [2.25, 2.73]) { const P = [z0, z1].map(z => rim(e * along(z), y, .004)); s.add(clean(ribbon(P, P.map(() => [e, 0, 0]), .045, .012)), 'paint', { tint: mul(CREAM, .5) }); } }
    // Its tail: number, lamps, a round thing of glass; the platform's edge, worn pale.
    { const put4 = (x, y, w, h, tint, layer = 'paint') => { const p = [[x + w, y - h], [x - w, y - h], [x - w, y + h], [x + w, y + h]].map(([a, b]) => [a, b, ZB - .012 + tuck(b) * .6]), m = face({ p: [], n: [], uv: [], i: [] }, p); s.add(layer === 'paint' ? clean(m) : m, layer, { tint }); }; put4(-.5, 1.02, .28, .07, [.5, .37, .1]); for (const [x, y] of [[-.92, .72], [.92, .72]]) { put4(x, y, .05, .09, [.36, .025, .02]); put4(x, y - .17, .05, .05, [.5, .2, .03]); } for (let i = 0; i < 5; i++) if (i !== 2) put4(-.7 + i * .1, 1.02, .018, .04, [.08, .08, .09]); }
    s.add(clean(box(.03, .05, 1.1)), 'paint', { at: [1.19, .0, -3.77], tint: [.55, .52, .4] });
    for (const z of [-3.2, -4.36]) s.add(clean(box(.05, 1.94, .045)), 'paint', { at: [1.18, .18, z], tint: mul(CREAM, .7) }); for (const z of DOOR) s.add(clean(box(.05, 1.94, .045)), 'paint', { at: [1.18, .18, z], tint: mul(CREAM, .7) });
    // What is left of the panes that are gone: a jagged rim in the frame, long teeth where two sides meet.
    for (const c of cells(0)) for (const w of c.wins) if (w.gone && w.v0 < 2) {
      const W = w.u1 - w.u0, H = w.v1 - w.v0, all = 2 * (W + H), at = t => { t = ((t % all) + all) % all; return t < W ? [w.u0 + t, w.v0] : t < W + H ? [w.u1, w.v0 + t - W] : t < 2 * W + H ? [w.u1 - (t - W - H), w.v1] : [w.u0, w.v1 - (t - 2 * W - H)]; }, mid = [(w.u0 + w.u1) / 2, (w.v0 + w.v1) / 2], n = 26, P = [];
      for (let i = 0; i < n; i++) { const t = (i + (r() - .5) * .8) / n * all, a = at(t), near = Math.min(...[0, W, W + H, 2 * W + H, all].map(c => Math.abs(c - t))), long = r() < .5 * (1 - smooth(.05, .3, near)) ? .16 + r() * .16 : 0, d = r() < .22 ? 0 : .015 + r() * .05 + long, e = [mid[0] - a[0] + (r() - .5) * .5, mid[1] - a[1] + (r() - .5) * .4], l = Math.hypot(...e); P.push([a, [a[0] + e[0] / l * d, a[1] + e[1] / l * d]]); }
      const m = { p: [], n: [], uv: [], i: [] }, put1 = ([u, y]) => { m.p.push(...rim(u, y, -.03)); m.n.push(...look(u)); m.uv.push(u, y); return m.p.length / 3 - 1; }; for (let i = 0; i < n; i++) { const [a, b] = P[i], [c2, d2] = P[(i + 1) % n], corner = a[0] !== c2[0] && a[1] !== c2[1]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) < .01 && Math.hypot(d2[0] - c2[0], d2[1] - c2[1]) < .01) continue; const A = put1(a), B = put1(b), C = put1(c2), D = put1(d2); m.i.push(A, C, B, C, D, B); if (corner) { const K = put1([Math.abs(a[0] - mid[0]) > Math.abs(c2[0] - mid[0]) ? a[0] : c2[0], Math.abs(a[1] - mid[1]) > Math.abs(c2[1] - mid[1]) ? a[1] : c2[1]]); m.i.push(A, K, C); } }
      s.add(both(orient(m)), 'glass', { tint: (x, y, z) => mul([1.7, 1.95, 2], .75 + .25 * Math.sin(x * 40 + y * 31 + z * 37)) });
    }
  }
  /* wheels, their arches, chassis */
  for (const e of [1, -1]) for (const [z, R] of AXLES) {
    const sunk = e > 0 && z > 0; wheel(s, [e * 1.05, WHEEL, z], { r: WHEEL, w: .26, side: e, cap: 'plain', tint: [.24, .05, .04], sag: sunk ? .2 : .012, turn: z > 0 ? -.3 : 0 }, q);
    const lip = Array.from({ length: q ? 4 : 8 }, (_, i, l) => { const a = Math.PI * i / ((q ? 4 : 8) - 1); return [e * (W - .005), Math.max(.24, .47 + Math.sin(a) * R * .98), z + Math.cos(a) * R]; }), m = net([lip, lip.map(p => [p[0] - e * .33, p[1], p[2]])], { hard: 60 }); s.add(both(m), 'iron', { tint: [.1, .09, .085] });
  }
  if (q) { const m = face({ p: [], n: [], uv: [], i: [] }, [[-1.1, .3, -4.4], [1.1, .3, -4.4], [1.1, .3, 4.3], [-1.1, .3, 4.3]]); s.add(orient({ ...m, n: m.n.map((_, i) => i % 3 === 1 ? -1 : 0) }), 'iron', { tint: [.1, .1, .1] }); }
  else { s.add(put(box(2.2, .4, .02), { at: [0, .0, ZB + .09] }), 'iron', { tint: [.13, .12, .11] }); const [[f, F1], [b, B1]] = AXLES, low = (x, z0, z1, h = .34) => s.add(put(box(.02, h, z0 - z1), { at: [x, .0, (z0 + z1) / 2] }), 'iron', { tint: [.13, .12, .11] });
    // (what hangs under the skirt leaves the wheels free; behind each wheel the dark of its well)
    for (const e of [1, -1]) { low(e * 1.12, e > 0 ? 1.72 : f - F1, b + B1); low(e * 1.12, b - B1, e > 0 ? -3.2 : -4.5); for (const [z, R] of AXLES) low(e * .9, z + R, z - R, 1.02); } }
  return settled(s);
}
function orientOut(m, cy = null) { let k = 0; for (let v = 0; v < m.p.length; v += 3) k += m.n[v] * m.p[v] + m.n[v + 2] * m.p[v + 2] * .2 + (cy === null ? 0 : m.n[v + 1] * (m.p[v + 1] - cy)); return k < 0 ? back(m) : m; }

/* ---------------------------------------------------------------- the lower deck, inside */
const MOQUETTE = [.26, .07, .05];
function seat(s, x, z, w, r, q) {
  const cloth = (px, py, pz) => mul(MOQUETTE, .75 + .7 * fbm(px * 6, py * 6, pz * 6, 91, 2) + (r > .8 ? -.2 : 0)); s.add(box(w, .13, .42, q ? 0 : .025), 'carpet', { at: [x, .36, z], tint: cloth }); s.add(put(box(w, .52, .07, q ? 0 : .025), { rot: [-.13, 0, 0], at: [x, .45, z - .22] }), 'carpet', { tint: cloth });
  if (q) return; s.add(put(box(w - .04, .42, .012), { rot: [-.13, 0, 0], at: [x, .5, z - .268] }), 'paint', { tint: [.16, .13, .1] }); const h = w / 2; s.add(tube([[x - h, .5, z - .23, .013], [x - h, .97, z - .3, .013], [x + h, .97, z - .3, .013], [x + h, .5, z - .23, .013]], 4, { cap: false }), 'paint', { tint: chrome(1) }); for (const e of [-1, 1]) s.add(box(.03, .36, .3), 'iron', { at: [x + e * (h - .05), 0, z - .02], tint: [.25, .24, .22] });
}
function inside(q) {
  const s = new Shape(), r = rng(92), quad = (a, b, c, d) => face({ p: [], n: [], uv: [], i: [] }, [a, b, c, d]);
  const flat = (y, up, x0, x1, z0, z1, nx, nz, layer, tint) => { const g = Array.from({ length: nz + 1 }, (_, j) => Array.from({ length: nx + 1 }, (_, i) => [lerp(x0, x1, i / nx), y, lerp(z0, z1, j / nz)])), m = net(g, { hard: 30 }); s.add(boxUV(m.n[1] > 0 === up ? m : back(m)), layer, { tint }); };
  flat(.035, true, -1.13, 1.13, 2.86, -4.52, q ? 1 : 3, q ? 1 : 7, 'planks', (x, y, z) => mul([.34, .27, .2], .8 + .8 * fbm(x * 1.5, 1, z * 1.2, 93, 3)));
  if (!q) for (const x of [-.12, 0, .12, .24, .36, .48]) s.add(box(.022, .014, 5.6), 'planks', { at: [x, .035, -.4], tint: [.44, .36, .26] });
  flat(2.13, false, -1.14, 1.14, 2.86, -4.5, q ? 1 : 3, q ? 1 : 6, 'paint', (x, y, z) => mul([.44, .38, .26], .8 + .7 * fbm(x, 2, z, 94, 2)));
  /* the wall behind the driver: a window on his dark, a ledge under it, a board where notices were */
  s.add(quad([1.13, 0, 2.86], [-1.13, 0, 2.86], [-1.13, 1.2, 2.86], [1.13, 1.2, 2.86]), 'paint', { tint: [.2, .24, .17] }); s.add(quad([1.13, 1.2, 2.86], [-1.13, 1.2, 2.86], [-1.13, 2.14, 2.86], [1.13, 2.14, 2.86]), 'paint', { tint: [.38, .33, .23] });
  s.add(quad([-.12, 1.26, 2.852], [-1, 1.26, 2.852], [-1, 1.96, 2.852], [-.12, 1.96, 2.852]), 'glass', { tint: [1.2, 1.3, 1.4] }); s.add(box(1.02, .035, .3, q ? 0 : .01), 'planks', { at: [-.56, .93, 2.7], tint: [.42, .31, .2] });
  /* seats: two and two on its right, one behind the other on its left */
  for (let i = 0; i < 4; i++) seat(s, -.73, 1.84 - i * .84, .8, r(), q); for (let i = 0; i < 3; i++) seat(s, .92, 1.0 - i * .84, .42, r(), q);
  // (over the back wheels two benches face each other, their backs the wheels' boxes)
  for (const e of [1, -1]) { for (const [w, h, x, y] of [[.07, 1.1, .85, 0], [.3, .06, 1.0, 1.04]]) s.add(box(w, h, 1.42), 'paint', { at: [e * x, y, -2.32], tint: [.2, .24, .17] }); const cl = (x, y, z) => mul(MOQUETTE, .75 + .7 * fbm(x * 6, y * 6, z * 6, 91, 2)); s.add(box(.4, .13, 1.38, q ? 0 : .03), 'carpet', { at: [e * .65, .36, -2.32], tint: cl }); s.add(put(box(.07, .5, 1.38, q ? 0 : .025), { rot: [0, 0, -e * .1], at: [e * .84, .46, -2.32] }), 'carpet', { tint: cl }); if (!q) s.add(box(.3, .36, 1.3), 'iron', { at: [e * .7, 0, -2.32], tint: [.22, .21, .19] }); }
  /* the stair up from the platform: it goes up into nothing, somebody has folded that away as well */
  for (let i = 0; i < (q ? 3 : 7); i++) { const n = q ? 3 : 7, z = -3.42 - i * 1.0 / n, h = (i + 1) * 2.02 / n; s.add(box(.66, h, 1.0 / n + .005), 'paint', { at: [-.77, 0, z - .5 / n], tint: (x, y, zz, nx, ny) => ny > .5 ? [.3, .24, .18] : [.14, .17, .12] }); }
  if (!q) {
    for (const [x, z, y1] of [[.98, -3.12, 2.13], [-.3, -3.3, 2.13], [-.3, .56, 2.13], [.68, .22, 2.13], [-.42, -1.56, 2.13], [.42, -1.56, 2.13]]) s.add(tube([[x, .03, z, .017], [x, y1, z, .017]], 6, { cap: false }), 'paint', { tint: (px, y, pz, nx) => mul([.36, .34, .28], .6 + .4 * nx) });
    for (const x of [-.3, .68]) s.add(tube([[x, 2.02, 2.2, .014], [x, 2.02, -3.1, .014]], 4, { cap: false }), 'paint', { tint: chrome(1) }); s.add(tube([[-.42, .95, -3.4, .016], [-.42, 2.1, -4.0, .016]], 5, { cap: false }), 'paint', { tint: chrome(1) });
    // The front door's two leaves, folded back and hanging.
    for (const [z, a, x] of [[2.8, .22, .98], [2.79, .1, .74]]) { const c = new Shape(); c.add(clean(box(.03, 1.95, .5)), 'paint', { tint: mul(RED, .8) }); c.add(clean(box(.036, .7, .36)), 'glass', { at: [0, 1.1, 0], tint: [1.6, 1.7, 1.8] }); s.join(c, { at: [x, .05, z - .2], rot: [0, Math.PI / 2 + a, 0] }); }
    // What people left behind in here: tickets, a paper, a case in the aisle, a coat over a seat.
    const m = { p: [], n: [], uv: [], i: [] }, col = []; for (let i = 0; i < 26; i++) { const big = i < 4, w = big ? .19 : .028, h = big ? .14 : .04, x = lerp(-.3, .62, r()), z = lerp(-4.3, 2.4, r()), a = r() * 6.28, k = m.p.length / 3, c = Math.cos(a), n = Math.sin(a), y = .055 + i * .0004; for (const [p, o] of [[-w, -h], [w, -h], [w, h], [-w, h]]) { m.p.push(x + p * c + o * n, y + (big ? r() * .02 : 0), z + o * c - p * n); m.n.push(0, 1, 0); m.uv.push(p, o); col.push([.5, .47, .38, [.5, .3, .25, 0]][i % 2] * (.7 + .4 * r())); } m.i.push(k, k + 1, k + 2, k, k + 2, k + 3); }
    let q2 = 0; s.add(orient(m), 'paper', { tint: () => { const v = col[q2++]; return [v, v * .95, v * .8]; } });
    suitcase(s, [.62, .49, -2.75], 1.35, .56, .38, .18, [.22, .12, .07], 0); const coat2 = sheet((u, v) => { const a = v * 2 - 1; return [lerp(-1.02, -.5, u) + .03 * Math.sin(v * 9), 1.0 + .02 * Math.sin(u * 8) - .42 * Math.abs(a) ** 1.4, .14 + a * .13 + .03 * Math.sin(u * 7 + v * 3)]; }, 5, 6, { width: .6, height: .9 }); s.add(coat2, 'cloth', { tint: [.16, .18, .22] });
    for (const x of [-.72, .72]) for (let i = 0; i < 6; i++) s.add(lathe([[.075, 0], [.07, .03], [.04, .05]], 8), 'paint', { at: [x, 2.085, 2.2 - i * 1.25], tint: [.3, .28, .22] });
  }
  return s;
}

/* ---------------------------------------------------------------- what burns: lamps, and the misted panes they light from within */
function lights(q) {
  const s = new Shape(), r = rng(95);
  for (const c of cells(q)) for (const w of c.wins) {
    if (w.gone && w.name || DEAD.has(w.name)) continue; const upper = w.v0 > 2, cab = /^(F|LC)/.test(w.name); if (cab) continue; const n = q ? 1 : 5, k = (upper ? .3 : .42) * (.75 + r() * .5), lo = Math.max(w.u0, Math.min(c.u0, c.u1) + .02), hi = Math.min(w.u1, Math.max(c.u0, c.u1) - .02), g = Array.from({ length: n + 1 }, (_, j) => Array.from({ length: n + 1 }, (_, i) => rim(lerp(lo + .02, hi - .02, i / n), lerp(w.v0 + .02, w.v1 - .02, j / n), q ? .012 : -.036)));
    // (mist runs down the glass: clear and bright in streaks, dull and brown at the foot)
    const seed = r() * 90; s.add(orientOut(net(g, { hard: 30 })), 'carpet', { tint: (x, y, z) => mul(mix3([1, .43, .1], WARM, smooth(w.v0, w.v0 + .5, y)), k * 1.7), glow: (x, y, z) => clamp((.12 + .88 * smooth(w.v0 - .1, w.v1, y) ** 1.6) * (.45 + .75 * fbm((x + z) * 7, y * 1.1, seed, 96, 2))) });
    // The seats' backs stand against it, dark, and a hand's rail along them.
    if (!q && !/^(U|U-)?F|R$/.test(w.name)) { const c0 = r() * .3; for (const a of [.18 + c0, .68 + c0]) { const u = lerp(lo, hi, a); if (u + .13 > hi) continue; const h = upper ? .26 : .3, B = [[-.045, 0], [.045, 0], [.1, h - .03], [.085, h], [.035, h], [.02, h - .03]].map(([x, y]) => rim(u - x * Math.sign(u), w.v0 + .015 + y, -.028)), m = { p: B.flat(), n: B.flatMap(() => look(u)), uv: B.flatMap(p => [p[2], p[1]]), i: [0, 1, 5, 1, 2, 5, 5, 2, 4, 2, 3, 4] }; s.add(orient(m), 'cloth', { tint: [.07, .035, .025] }); } }
    // Upstairs, where nobody can go, some have kept their seats.
    if (upper && !q && ['U2', 'U4', 'U-6', 'UFR', 'U-2'].includes(w.name)) { const mid = (w.u0 + w.u1) / 2 + (r() - .5) * .2, nod = (r() - .5) * .1, H = [[-.23, 0], [.23, 0], [.235, .09], [.2, .165], [.09, .21], [.058, .235], [.062, .27], [.092, .305], [.1, .38], [.086, .445], [.045, .487], [0, .5], [-.045, .487], [-.086, .445], [-.1, .38], [-.092, .305], [-.062, .27], [-.058, .235], [-.09, .21], [-.2, .165], [-.235, .09]].map(([a, b]) => rim(mid + a + nod * smooth(.2, .5, b), w.v0 + .02 + b, -.026)), m = { p: H.flat(), n: H.flatMap(() => look(mid)), uv: H.flatMap(p => [p[2], p[1]]), i: THREE.ShapeUtils.triangulateShape(H.map(p => new THREE.Vector2(p[2] + p[0], p[1])), []).flat() }; s.add(orient(m), 'cloth', { tint: [.05, .035, .025] }); }
  }
  for (const e of [1, -1]) { const p = rim(e * .62, .74, 0); s.add(clean(lathe([[.112, .034], [.07, .062], [0, .074]], q ? 6 : 12, { hard: 80 })), 'paint', { at: [p[0], .74, p[2] - .02], rot: [Math.PI / 2, 0, 0], tint: [2, 1.62, .98], glow: 1 }); if (q < 2) { const m = face({ p: [], n: [], uv: [], i: [] }, [[e * .92 + .045, .64, ZB - .02], [e * .92 - .045, .64, ZB - .02], [e * .92 - .045, .8, ZB - .02], [e * .92 + .045, .8, ZB - .02]]); s.add(clean(m), 'paint', { tint: [1.8, .05, .03], glow: .8 }); } }
  settled(s);
  if (!q) for (const x of [-.72, .72]) for (let i = 0; i < 6; i++) { if (x > 0 && i === 3) continue; s.add(clean(back(put(lathe([[.066, 0], [.05, .03], [0, .045]], 8, { hard: 80 }), { scale: [1, -1, 1] }))), 'paint', { at: [x, 2.09, 2.2 - i * 1.25], tint: [2, 1.25, .55], glow: 1 }); }
  return s;
}

/* ---------------------------------------------------------------- the hole, and what lies on the road */
const ROAD = [.2, .2, .205];
function hole(q) {
  const s = new Shape(), r = rng(97), n = q === 2 ? 6 : 11, A = .98, B = .72;
  { const m = { p: [0, .012, 0], n: [0, 1, 0], uv: [0, 0], i: [] }; for (let i = 0; i <= n; i++) { const a = i / n * 6.283; m.p.push(Math.cos(a) * A * 1.05, .012, Math.sin(a) * B * 1.05); m.n.push(0, 1, 0); m.uv.push(Math.cos(a), Math.sin(a)); if (i) m.i.push(0, i, i + 1); } s.add(orient(m), 'glass', { tint: [.35, .4, .42] }); }
  for (let i = 0; i < n; i++) { const a0 = i / n * 6.283 + (r() - .5) * .12, a1 = (i + 1) / n * 6.283 + (r() - .5) * .1, l = .34 + r() * .38, h = .05 + r() * .13, P = (a, k, y) => [Math.cos(a) * (A + k), y, Math.sin(a) * (B + k)], j = .93 + r() * .1, top = [P(a0, -.1 + r() * .08, h), P(a1, -.1 + r() * .08, h * (.6 + r() * .6)), P(a1 - .02, l * j, .0), P(a0 + .02, l, .0)]; const t = net([[top[0], top[1]], [top[3], top[2]]], { hard: 30 }); s.add(boxUV(t.n[1] > 0 ? t : back(t)), 'rock', { tint: mul(ROAD, .8 + r() * .5) });
    const f = net([[top[0], top[1]], [[top[0][0] * .93, 0, top[0][2] * .93], [top[1][0] * .93, 0, top[1][2] * .93]]], { hard: 30 }); let k = 0; for (let v = 0; v < f.p.length; v += 3) k += f.n[v] * f.p[v] + f.n[v + 2] * f.p[v + 2]; s.add(boxUV(k > 0 ? back(f) : f), 'rock', { tint: [.09, .085, .08] }); if (q === 2) continue;
    const g = net([[top[0], top[3]], [[top[0][0], 0, top[0][2]], [top[3][0], 0, top[3][2]]]], { hard: 30 }); s.add(both(boxUV(g)), 'rock', { tint: [.1, .095, .09] }); }
  if (!q) for (let i = 0; i < 9; i++) { const a = r() * 6.28, d = 1.15 + r() * .7, k = .05 + r() * .1; s.add(put(box(k * 1.6, k, k * 1.2), { rot: [r() * .6, r() * 6, r() * .5], at: [Math.cos(a) * (d + .15), -.01, Math.sin(a) * d] }), 'rock', { tint: mul(ROAD, .8 + r() * .5) }); }
  return s;
}
function glassSpill(q) {
  const m = { p: [], n: [], uv: [], i: [] }, r = rng(98), n = [70, 22, 6][q]; for (let i = 0; i < n; i++) { const d = Math.sqrt(-Math.log(1 - r() * .95)) * .62, a = r() * 6.28, x = Math.cos(a) * d * 1.3, z = Math.sin(a) * d * .8, k = (.012 + r() ** 3 * .09) * (1 + q), t = r() * 6.28, b = m.p.length / 3, tilt = (r() - .5) * .5, nn = [Math.sin(tilt) * Math.cos(t), Math.cos(tilt), Math.sin(tilt) * Math.sin(t)]; for (let j = 0; j < 3; j++) { const g = t + j * 2.1 + r() * .5, l = k * (.6 + r() * .8); m.p.push(x + Math.cos(g) * l, .008 + r() * k * .25, z + Math.sin(g) * l); m.n.push(...nn); m.uv.push(x + Math.cos(g) * l, z + Math.sin(g) * l); } m.i.push(b, b + 1, b + 2); }
  const s = new Shape(); s.add(orient(m), 'glass', { tint: (x, y, z) => mul([1.8, 1.95, 2], .7 + .3 * Math.sin(x * 90 + z * 70)) }); return s;
}
// A case that burst when it fell: its lid thrown back, clothes out of it.
function caseOpen(q) {
  const s = new Shape(), t = [.3, .17, .09], dark = mul(t, .45), lining = [.36, .3, .2], tray = (o, tint) => { const c = new Shape(); c.add(box(.68, .02, .46), 'carpet', { tint }); for (const [w, d, x, z] of [[.68, .02, 0, .22], [.68, .02, 0, -.22], [.02, .42, .33, 0], [.02, .42, -.33, 0]]) c.add(box(w, .12, d), 'carpet', { at: [x, 0, z], tint }); if (!q) c.add(put(box(.64, .004, .42), { at: [0, .02, 0] }), 'cloth', { tint: lining }); s.join(c, o); };
  tray({ at: [0, .005, 0] }, t); tray({ at: [0, .13, -.24], rot: [-1.95 + Math.PI / 2 * 0, 0, 0] }, dark); if (q === 2) return s;
  const cloth = (x, z, a, w, h, c, seed, y = .1) => s.add(put(sheet((u, v) => { const d = Math.hypot(u - .5, v - .5) * 2, f = fbm(u * 3, v * 3, seed, seed, 2); return [(u - .5) * w + f * .06, Math.max(.008, y * (1 - d * d * .85) + f * .07 + (Math.sin(u * 11 + v * 5) * .012)), (v - .5) * h + f * .05]; }, q ? 3 : 6, q ? 3 : 6, { width: w, height: h }), { at: [x, 0, z], rot: [0, a, 0] }), 'cloth', { tint: c });
  cloth(.05, .03, .3, .56, .4, [.42, .4, .36], 3, .2); cloth(.42, .34, .9, .6, .42, [.16, .2, .26], 7, .07); cloth(-.35, .5, -.4, .42, .5, [.34, .1, .08], 11, .05); if (!q) { cloth(.1, .62, 1.4, .3, .2, [.46, .43, .36], 13, .04); for (const [x, z, a] of [[-.62, .2, .4], [-.78, .42, 1.9]]) { s.add(put(lathe([[.0, 0], [.045, .004], [.046, .03], [.035, .06], [0, .062]], 8, { squash: 1 }), { at: [x, 0, z], rot: [0, a, 0], scale: [1, 1, 2.6] }), 'cloth', { tint: [.08, .06, .05] }); } }
  return s;
}
const cap = q => { const s = new Shape(), tw = (x, y, z) => mul([.24, .21, .16], .8 + .7 * fbm(x * 22, y * 22, z * 22, 5, 2)); s.add(lathe([[0, .01], [.1, 0], [.128, .03], [.12, .06], [.07, .082], [0, .088]], q ? 6 : 11, { squash: 1.12 }), 'cloth', { tint: tw }); s.add(put(lathe([[.06, 0], [.105, .006], [.06, .014]], q ? 5 : 9, { from: -1.2, sweep: 2.4, squash: .95 }), { at: [0, .012, .075], rot: [.12, 0, 0] }), 'cloth', { tint: [.17, .15, .12] }); return s; };
// Blown inside out and let go: it lies on its rim, the handle in the air.
const umbrella = q => { const s = new Shape(), n = 8, k = q ? 2 : 4, c = new Shape(), R = .5, pt = (a, v) => { const w = Math.cos((a * n / 6.283 % 1) * 6.283) * .5 + .5, r = R * v * (1 - .09 * (1 - w) * v); return [Math.cos(a) * r, -.26 * v * v - .02 * (1 - w) * v, Math.sin(a) * r]; };
  const m = net(Array.from({ length: k + 1 }, (_, j) => Array.from({ length: n * (q ? 1 : 2) + 1 }, (_, i) => pt(i / (n * (q ? 1 : 2)) * 6.2832, j / k))), { hard: 50 }); c.add(both(m), 'cloth', { tint: (x, y, z) => mul([.1, .11, .14], .8 + .5 * fbm(x * 5, y * 5, z * 5, 3, 2)) }); if (!q) for (let i = 0; i < n; i++) { const a = i / n * 6.2832; c.add(tube([0, .5, 1].map(v => { const p = pt(a, v); return [p[0], p[1] - .008, p[2], .004]; }), 3, { cap: false }), 'iron', { tint: [.7, .7, .72] }); }
  c.add(tube([[0, .06, 0, .006], [0, -.7, 0, .007], [0, -.74, 0, .014], [0, -.84, .0, .014], [.03, -.88, 0, .014], [.075, -.875, 0, .014], [.09, -.83, 0, .013]], q ? 3 : 6), 'planks', { tint: [.36, .2, .1] }); s.join(c, { at: [0, .36, 0], rot: [0, .3, -.876] }); const low = s.bounds.min[1]; return bend(s, (x, y, z) => [x + .34, y - low, z], 0); };

const three = (f, o = {}) => () => [0, 1, 2].map(q => { const s = f(q); return q === 2 && !o.all ? s : s.shade({ rays: q ? 20 : 44, reach: 1.4, dark: .3, ...o }); });
await build({
  bus: three(shell, { reach: 1.2, dark: .34 }), bus_in: () => { const l = [inside(0), inside(1)]; return [l[0].shade({ rays: 40, reach: .9, dark: .4 }), l[1], l[1]]; }, bus_lights: () => [lights(0), lights(1), lights(1)],
  bus_hole: three(hole, { reach: .6 }), glass_spill: () => [0, 1, 2].map(glassSpill), luggage_a: three(q => { const s = new Shape(); suitcase(s, [-.2, 0, 0], .1, .62, .44, .19, [.24, .13, .07], q); suitcase(s, [.42, 0, .12], -.5, .44, .34, .16, [.1, .14, .16], q); return s; }, { reach: .6 }), luggage_open: three(caseOpen, { reach: .4, dark: .4 }), cap_dropped: three(cap, { reach: .2 }), umbrella: three(umbrella, { reach: .4 })
});
