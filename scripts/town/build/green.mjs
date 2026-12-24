// The Folded Town: what grows in it. Late autumn, two in the morning, an hour after rain: the trees are bare but for a few
// leaves that will not let go, and the street lamps light them from below. Rows: public/town/parts-green.js. How a tree is
// grown and what a tuft of leaves is: ../wood.mjs.
//
// usage: PLAIN_REALM=town node scripts/town/build/green.mjs [name ...]
import { Shape, rng, noise, fbm, clamp, lerp, smooth, put, build } from '../../plain/kit.mjs';
import { add, sub, mul, dot, cross, norm, dist, mix, ball, TAU, blank, vert, skin, spike, gem, grow, weigh, limbs, bole, dress, tree, barkTint, HEART, LEVELS, FINE, clump, leaf, blade, hull, core } from '../wood.mjs';

// Last leaves: ochre, rust, straw, brown. They lie on the `paint` surface: near white, so that it takes these colours, and wet.
const DEAD = [[.5, .26, .07], [.34, .13, .05], [.62, .42, .12], [.2, .11, .055]], GOLD = [[.72, .47, .1], [.52, .3, .07]];
const shadeOf = (c, k) => [c[0] * k, c[1] * k, c[2] * k];

/* ---------------------------------------------------------------- the planes of the streets */
// A plane keeps the shape the pruners gave it: a mottled trunk, a few heavy arms, and at the end of each a fist where it
// has been cut every winter for sixty years. `whips`: the shoots of the years since (none: it was cut last month).
const camouflage = seed => (x, y, z, nx, ny, nz) => {
  const a = noise(x * 2.6, y * 1.5, z * 2.6, seed), b = noise(x * 3.4 + 9, y * 2.2, z * 3.4, seed + 5), f = fbm(x * 9, y * 5, z * 9, seed + 2, 2);
  let c = [.78, .74, .6]; if (a > .12) c = [1.42, 1.34, 1.04]; else if (a < -.3) c = [.56, .58, .42]; if (b > .42) c = [1.12, 1.1, .78];
  const k = (1 + f * .16) * lerp(.55, 1, smooth(0, 1.4, y + f * .3)) * lerp(1, .82, smooth(.2, -.8, ny)); return shadeOf(c, k);
};
function plane({ seed, R, trunk, arms, whips, long, fist, leaves, balls }) {
  const rnd = rng(seed), heads = [], guides = [{ path: trunk, r: [R, R * .62], bare: 99 }];
  for (const a of arms) { guides.push({ path: a.path, r: [a.r, a.r * .55], bare: 99, cut: true }); heads.push(a.path[a.path.length - 1]); for (const f of a.forks || []) { guides.push({ path: f, r: [a.r * .62, a.r * .42], bare: 99, cut: true }); heads.push(f[f.length - 1]); } }
  const N = weigh(grow({ seed, guides, clouds: [], step: .3, gnarl: .2 }), { R, tip: .05, e: 2.4, sway: .12 }), tint = camouflage(seed), B1 = bole(N, { seed, r: R * .74, roots: 5, spread: 2.1, blend: .42 }), B = bole(N, { seed, r: .1, roots: 6, spread: 2.1, flutes: [.05, 4, .1], rough: .05, blend: .42 }), L = B.limbs, few = LEVELS.map((V, k) => k === 2 ? { ...V, points: () => 3 } : V);
  // every shoot of a head: up and out, from its own place on the fist
  const mid = heads.reduce((a, h) => add(a, h, 1 / heads.length), [0, 0, 0]), shoots = [];
  heads.forEach((h, j) => { const out = norm([h[0] - mid[0], .25, h[2] - mid[2]]); for (let k = 0; k < whips; k++) { const d = norm(add(add(mul(out, .5), [0, .75, 0]), ball(rnd), .75)), l = rnd.range(...long) * (d[1] < .2 ? .5 : 1), a = add(h, d, fist * .7), e = norm(add(d, [0, .7, 0])), b = add(add(a, d, l * .45), e, l * .55); shoots.push({ a, b, bend: mul(sub(d, e), l * .14), r: rnd.range(.012, .019) * (.6 + l * .3), l, j, key: rnd() }); } });
  shoots.sort((p, q) => p.key - q.key);
  const knots = heads.map(h => ({ h, r: fist * rnd.range(.8, 1.25), s: rnd() * 99 }));
  const hangs = Array.from({ length: leaves }, () => { const s = shoots.length ? shoots[Math.floor(rnd() * shoots.length)] : null, f = rnd.range(.1, .8), k = knots[Math.floor(rnd() * knots.length)], at = s && s.l > .3 ? mix(s.a, s.b, f) : add(k.h, norm(ball(rnd)), k.r); return { p: at, d: norm([rnd.range(-.5, .5), -1, rnd.range(-.5, .5)]), n: norm([rnd.range(-1, 1), rnd.range(-.2, .3), rnd.range(-1, 1)]), l: rnd.range(.16, .27), c: shadeOf(rnd.pick(DEAD), rnd.range(.7, 1.1)) }; });
  const bobs = Array.from({ length: balls }, () => { const s = shoots[Math.floor(rnd() * shoots.length)]; return add(mix(s.a, s.b, rnd.range(.2, .7)), [0, -rnd.range(.12, .3), 0]); });
  return [0, 1, 2].map(lod => dress(lod === 1 ? B1.limbs : L, [], {
    lod, budget: 9e3, share: 1, seed, tint, levels: few, shade: { reach: 1.2, dark: .42 }, heart: tint,
    extra: s => {
      if (lod < 2) s.add(lod ? B1.mesh(90, .07, .05) : B.mesh(760, .055, .02), 'bark', { tint });
      const m = blank(), l = blank();
      for (const k of knots) {                                  // the fists: lumps grown over their own scars
        if (lod === 2) { if (whips < 10 || !long[1]) gem(m, k.h, k.r * 1.3, .02, [.7, .66, .56]); continue; }
        const g = core([{ c: k.h, r: [k.r, k.r * .92, k.r] }], { shrink: 1, detail: lod ? 0 : 1, c: [1, 1, 1], rough: .55, seed: Math.round(k.s) }), base = m.p.length / 3;
        for (let v = 0; v < g.p.length / 3; v++) { const p = g.p.slice(v * 3, v * 3 + 3), f = fbm(p[0] * 7, p[1] * 7, p[2] * 7, seed, 2); vert(m, p, g.n.slice(v * 3, v * 3 + 3), p[0] + p[2], p[1], shadeOf([.92, .84, .68], .85 + f * .5), .02); } for (const v of g.i) m.i.push(base + v);
      }
      const n = [shoots.length, Math.round(shoots.length * .5), long[1] > 1 ? 24 : 0][lod], fat = [1, 1.9, 4.6][lod];
      for (const q of shoots.slice(0, n)) spike(m, q.a, q.b, q.r * fat, .03, .12 + q.l * .14, [.86, .74, .56], lod || q.l < .5 ? null : q.bend, .9);
      if (!lod) { for (const b of bobs) { gem(m, b, .032, .3, [.8, .62, .4]); spike(m, add(b, [0, .2, 0]), b, .004, .3, .3, [.8, .7, .5]); } }
      s.add(m, 'bark');
      if (lod < 2) { hangs.slice(0, lod ? leaves >> 2 : leaves).forEach(q => leaf(l, q.p, q.d, q.n, q.l * (lod ? 1.8 : 1), q.c, { kind: lod ? 'kite' : 'hand', w: .35, curl: .3 })); if (l.i.length) s.add(l, 'paint'); }
    }
  }));
}

/* ---------------------------------------------------------------- the bare ones */
const birch = seed => (x, y, z, nx, ny, nz) => {
  const r = Math.hypot(x, z), ring = noise(Math.atan2(x, z) * 1.6, y * 9, 2, seed), scar = noise(x * 5, y * 3.2, z * 5, seed + 4), foot = smooth(1.5, .1, y + noise(x * 6, y * 2, z * 6, seed) * .7);
  let c = [1.85, 1.8, 1.68]; if (ring > .42) c = shadeOf(c, .42); if (scar > .5) c = [.3, .28, .26]; c = mix(c, [.42, .38, .34], foot * .85); return shadeOf(c, lerp(1, .8, smooth(.2, -.8, ny)) * (1 + scar * .1));
};
// twigs hang on `bark` too, dark against the pale trunk
const lastLeaves = (T, n, seed, kinds = DEAD, size = [.07, .12]) => { const rnd = rng(seed), list = T.slice(0, Math.max(1, T.length)), out = []; for (let k = 0; k < n; k++) { const t = list[Math.floor(rnd() * list.length)], p = mix(t.a, t.b, rnd.range(.3, 1)); out.push({ p, d: norm([rnd.range(-.6, .6), -1, rnd.range(-.6, .6)]), n: norm([rnd.range(-1, 1), rnd.range(-.3, .5), rnd.range(-1, 1)]), l: rnd.range(...size), c: shadeOf(rnd.pick(kinds), rnd.range(.75, 1.15)) }); } return out; };

/* ---------------------------------------------------------------- a willow */
// Its curtain: strands that run out along the boughs, bow over, and hang to within a hand of the ground, still in leaf.
function willow() {
  const seed = 44, rnd = rng(seed), o = {
    seed, R: .44, e: 1.7, tip: .014, step: .36, near: 2.4, kill: .72, keep: .6, wander: .4, gnarl: .22, top: 8, sway: 1,
    pull: p => { const h = Math.hypot(p[0], p[2]); return [0, h > 2.4 ? -.5 : .2, 0]; },
    guides: [
      { path: [[0, 0, 0], [.18, .8, .04], [.1, 1.7, .1], [.35, 2.5, .02], [.3, 3.6, 0], [.55, 4.8, .1], [.4, 5.9, .1], [.5, 6.9, 0]], r: [.44, .06], bare: 2.5 },
      { path: [[.2, 1.9, .05], [-.6, 2.9, .3], [-1.3, 4.1, .2], [-2.1, 5.3, .5], [-3, 5.9, .4]], r: [.26, .05], bare: 1 },
      { path: [[.3, 2.4, 0], [1.2, 3.4, -.3], [1.9, 4.7, -.4], [2.8, 5.6, -.8], [3.5, 5.7, -.8]], r: [.22, .05], bare: 1 },
      { path: [[.25, 2.2, .1], [.4, 3.2, 1], [.3, 4.5, 1.9], [.7, 5.5, 2.8], [.6, 5.6, 3.5]], r: [.2, .05], bare: 1 },
      { path: [[.3, 2.7, 0], [.1, 3.8, -1], [-.3, 4.9, -2], [-.2, 5.7, -2.9], [-.4, 5.6, -3.6]], r: [.19, .05], bare: 1 }
    ],
    clouds: [{ c: [.3, 6.6, 0], r: [2, 1, 2], n: 70 }, { c: [-2.7, 5.8, .5], r: [1.3, .9, 1.5], n: 50 }, { c: [2.9, 5.8, -.8], r: [1.2, .8, 1.5], n: 50 }, { c: [.6, 5.7, 2.8], r: [1.6, .8, 1.1], n: 50 }, { c: [-.3, 5.7, -2.8], r: [1.6, .8, 1.1], n: 50 }]
  };
  const N = weigh(grow(o), o), B = bole(N, { seed, r: .13, roots: 6, spread: 2.6, flutes: [.12, 5, .2], rough: .1 }), L = B.limbs, tint = barkTint({ seed, top: 7, lichen: 1.2, bleach: .5 });
  const spots = []; for (const l of L) for (let k = 1; k < l.pts.length; k++) { const q = l.pts[k]; if (q.bole || q.r > .07 || q.p[1] < 4) continue; spots.push(q.p); }
  const strands = [], want = 196;
  for (let k = 0, g = 0; k < want && g < 9000; g++) {
    const p = spots[Math.floor(rnd() * spots.length)], h = Math.hypot(p[0], p[2]), out = h > .4 ? norm([p[0], 0, p[2]]) : norm([rnd() - .5, 0, rnd() - .5]), reach = rnd.range(.25, .95), top = [p[0] + out[0] * reach * .5, p[1] + rnd.range(.02, .22), p[2] + out[2] * reach * .5], bow = [p[0] + out[0] * reach, 0, p[2] + out[2] * reach], e = Math.hypot(bow[0], bow[2]); if (e > 4.15) continue;
    // inside the tent it is open: one can stand by the trunk
    const down = e < 1.6 ? rnd.range(3.3, 4.4) : e < 2.6 ? rnd.range(1.6, 3.4) : Math.max(.35, rnd.range(.3, 1.7) + 1.1 * noise(bow[0] * .8, bow[2] * .8, 1, 6)), side = norm(cross([0, 1, 0], out)), a = rnd() * TAU;
    strands.push({ p, top, bow, out, side: norm(add(mul(side, Math.cos(a)), out, Math.sin(a))), down, e, c: mix([.26, .31, .13], [.64, .56, .2], rnd() ** 1.3), w: rnd.range(.026, .05), s: rnd() * 9, key: rnd() - (e > 2.4 ? .5 : 0) }); k++;
  }
  strands.sort((a, b) => a.key - b.key);
  // from some way off: one strand is a strip whose corners go left, right, left
  const drape = (m, q, fat) => {
    const top = q.top[1], path = [q.p, mix(q.p, [q.bow[0], top + .04, q.bow[2]], .82), [q.bow[0], top - .16, q.bow[2]], [q.bow[0] + Math.sin(q.s + 2.5) * .12, q.down, q.bow[2] + Math.cos(q.s * 2 + 2.5) * .12]];
    const n = path.length - 1; for (const f of [1, -1]) {
      const v = path.map((p, k) => { const t = k / n, w = q.w * fat * [.15, .4, 1, .7][k] * (k % 2 ? 1 : -1), out = norm(add(mul(cross(q.side, [0, 1, 0]), f), q.out, f > 0 ? .7 : .15)); return vert(m, add(p, q.side, w), norm(add(out, [0, k < 3 ? .2 : .05, 0])), q.s + w * 2, dist(p, q.top) + q.s, shadeOf(q.c, lerp(.7, 1.12, t) * (k % 2 ? 1 : .85)), k < 3 ? .08 : .08 + .55 * t * t); });
      for (let k = 0; k + 2 < v.length; k++) (k % 2 ? 1 : -1) * f > 0 ? m.i.push(v[k], v[k + 1], v[k + 2]) : m.i.push(v[k], v[k + 2], v[k + 1]);
    }
  };
  // near by: the same strand leaf by leaf, narrow blades one below the other, by turns to the left and the right and to the front and the back
  const feather = (m, q) => {
    const top = q.top[1], path = [q.p, mix(q.p, [q.bow[0], top + .16, q.bow[2]], .4), mix(q.p, [q.bow[0], top + .04, q.bow[2]], .82), [q.bow[0], top - .42, q.bow[2]]];
    for (let k = 1; k <= 4; k++) { const f = k / 4; path.push([q.bow[0] + Math.sin(q.s + f * 2.5) * .12 * f, lerp(top - .42, q.down, f), q.bow[2] + Math.cos(q.s * 2 + f * 2.5) * .12 * f]); }
    const run = [0]; for (let k = 1; k < path.length; k++) run.push(run[k - 1] + dist(path[k - 1], path[k])); const whole = run[run.length - 1];
    const at = d => { let k = 1; while (k < path.length - 1 && run[k] < d) k++; return mix(path[k - 1], path[k], (d - run[k - 1]) / (run[k] - run[k - 1])); };
    const step = .33; for (let d = 0, k = 0; d < whole - .4; d += step * rnd.range(.85, 1.15), k++) {
      const t = d / whole, long = rnd.range(.58, .84), hand = k % 4 < 2 ? 1 : -1, face = k % 2 ? 1 : -1, a = rnd.range(-.7, .7), S = norm(add(mul(q.side, Math.cos(a)), q.out, Math.sin(a) * .8)), A = at(d), B = at(Math.min(whole, d + long * .42)), C = at(Math.min(whole, d + long));
      const out = norm(add(mul(cross(S, [0, 1, 0]), face), q.out, face > 0 ? .7 : .15)), c = shadeOf(q.c, lerp(.72, 1.15, t) * rnd.range(.8, 1.15)), w = t < .2 ? .08 : .08 + .55 * t * t;
      const v = [[A, -.006, 0], [B, q.w * 1.9, .42], [C, q.w * (.5 + long), 1]].map(([p, x, y]) => vert(m, add(p, S, x * hand), norm(add(out, [0, t < .2 ? .2 : .05, 0])), q.s + x * hand * 2, d + y * long, shadeOf(c, 1 - .15 * (y === 0)), w));
      const g = cross(sub(add(B, S, q.w * hand), A), sub(add(C, S, q.w * hand), A)), n = g[0] * out[0] + g[1] * out[1] + g[2] * out[2]; n > 0 ? m.i.push(v[0], v[1], v[2]) : m.i.push(v[0], v[2], v[1]);
    }
  };
  return [0, 1, 2].map(lod => dress(L, [], {
    lod, budget: [9e3, 1e3, 140][lod], share: 1, seed, tint, shade: { reach: 1.2, dark: .5 },
    extra: s => {
      if (lod < 2) s.add(B.mesh(lod ? 90 : 420, lod ? .1 : .06, .05), 'bark', { tint }); const m = blank();
      if (lod === 0) strands.forEach(q => feather(m, q)); else if (lod === 1) strands.slice(0, 108).forEach(q => drape(m, q, 1.9)); else {                // far off: twelve hanging cloths under a cap
        const R = 12, at = (t, rad, y, k, c) => { const o = [Math.sin(t), 0, Math.cos(t)]; return vert(m, [o[0] * rad, y, o[2] * rad], norm([o[0], y > 6 ? 1 : .15, o[2]]), t * 3, y, mul(c, .9 + .2 * noise(k * 1.7, y, 1, 3)), y < 5 ? .3 : .1); }, c = [.2, .27, .12];
        for (let k = 0; k < R; k++) { const a = k / R * TAU, b = (k + .94) / R * TAU, mid = (a + b) / 2, far = 3.8 + .3 * noise(k * 1.3, 2, 1, 4), low = .7 + 1.9 * Math.abs(noise(k * 1.9, 6, 1, 7)), v = [at(mid, .5, 7.5, k, c), at(a, 2.6, 6.75, k, c), at(b, 2.6, 6.75, k, c), at(a, far, 5.5, k, c), at(b, far, 5.5, k, c), at(mid - .05, far + .15, low, k, c), at(mid + .12, far + .1, low + .5, k, c)]; m.i.push(v[0], v[1], v[2], v[1], v[3], v[2], v[2], v[3], v[4], v[3], v[5], v[4], v[4], v[5], v[6]); }
      }
      s.add(m, 'straw');
    }
  }));
}

/* ---------------------------------------------------------------- evergreens: heaps of tufts */
// lobes: the heap; tufts: how many a level; size: metres of one; c: from its dark to its light. sticks: what shows below it.
function heap({ lobes, tufts, size, c, seed, low = 0, rough = .16, w = .05, wide = .85, tilt = .6, shrink = .84, inner = [.26, .3, .2], extra, shade = {}, lift = .35, up = null, droop = 0, detail = 1 }) {
  const all = hull(lobes, tufts[0], seed, { rough, low, deep: size * .3 });
  return [0, 1, 2].map(lod => {
    const s = new Shape(), m = core(lod === 2 ? lobes.slice(0, 5) : lobes, { shrink: lod === 2 ? .98 : shrink, detail: lod ? 0 : detail, low: Math.max(0, low - .1), seed, c: lod === 2 ? mul(mix(c[0], c[1], .45), .95) : inner, rough: lod === 2 ? .45 : .16 }), rnd = rng(seed + lod);
    const fat = [1, 1.75, 2.6][lod]; for (const q of all.slice(0, tufts[lod])) { const k = clamp(.45 + q.f * 2.2 + (rnd() - .5) * .7), hue = noise(q.p[0] * .9, q.p[1] * .9, q.p[2] * .9, seed + 8) * .12; clump(m, q.p, q.n, size * fat, mix(c[0], c[1], k).map((v, j) => v * (1 + (j === 0 ? hue : -hue * .3))), rnd, { tilt, wide, w, lift, up, droop, soft: .62 }); }
    s.add(calm(m), 'hedge', { tint: (x, y) => evergreen(lerp(.55, 1.05, smooth(low, low + 1, y))) }); if (extra) extra(s, lod, rnd, all); return s.shade({ rays: lod ? 16 : 32, reach: .7, dark: .4, bias: .03, ...shade });
  });
}
// Bare sticks that stand out of a bush.
const wands = (m, n, seed, { from = .1, out = .7, tall = [.8, 1.5], r = .008, c = [.8, .62, .46], fat = 1 } = {}) => { const rnd = rng(seed); for (let k = 0; k < n; k++) { const t = rnd() * TAU, a = [Math.sin(t) * from * rnd(), .05, Math.cos(t) * from * rnd()], h = rnd.range(...tall), o = out * rnd.range(.4, 1), b = [Math.sin(t) * o, h, Math.cos(t) * o]; spike(m, a, b, r * fat, 0, .25, c, [0, h * .08, 0]); if (h > .7) { const p = mix(a, b, .6); spike(m, p, add(p, norm(add(sub(b, a), ball(rnd), .7)), h * .35), r * .7 * fat, .12, .28, c); } } };

/* ---------------------------------------------------------------- hedges */
// One piece of 2.4 m that joins the next: whatever wanders along it comes back to where it began.
const L24 = 2.4, wave = (x, y, z, seed) => { const a = (x / L24 + .5) * TAU; return fbm(Math.cos(a) * .8, y * 1.9 + z * 1.3, Math.sin(a) * .8, seed, 3); };
function hedgerow({ h, d, seed, c, tufts, size, bulge, waves = .06, single = 0, holes = 0, sticks = 0, crown = 0, tall = 0 }) {
  // the outline across it, from the foot in front over the top to the foot behind: [half depth, height]
  const prof = t => { const u = Math.abs(t * 2 - 1), k = 1 - u, y = k < .42 ? k / .42 : 1, a = k < .42 ? 1 : (1 - (k - .42) / .58), belly = 1 + bulge * Math.sin(clamp(y) * Math.PI) - .1 * smooth(.25, 0, y); return [Math.sign(t - .5) * (k < .42 ? d / 2 * belly : d / 2 * a), (k < .42 ? y * (h - .06) : h - .06 + .06 * smooth(0, .3, 1 - a))]; };
  const at = (x, t) => { const [z, y] = prof(t), n = wave(x, y, z, seed), k = waves * (y < .06 ? .2 : 1), top = smooth(h * .7, h, y), e = Math.sign(z || 1) * (1 - top); return [x, y + (n * k * 1.2 + crown * wave(x, 5, 0, seed + 3)) * top, z + e * n * k * 2]; };
  const make = lod => {
    const nx = [12, 5, 1][lod], nt = [14, 7, 4][lod], m = blank(), rnd = rng(seed + lod * 3), s = new Shape(), ts = lod === 2 ? [0, .24, .5, .76, 1] : Array.from({ length: nt + 1 }, (_, k) => k / nt), rows = [];
    const normal = (x, t) => { const e = .02, a = at(x - e, t), b = at(x + e, t), p = at(x, Math.max(0, t - e)), q = at(x, Math.min(1, t + e)); return norm(cross(sub(q, p), sub(b, a))); };
    for (const t of ts) { const row = []; for (let i = 0; i <= nx; i++) { const x = (i / nx - .5) * L24, p = at(x, t), n = normal(x, t), k = lod === 2 ? 1 : .62 + .5 * smooth(-.4, .5, wave(x, p[1] * 2, p[2], seed + 6)); row.push(vert(m, p, n, x, t * (h * 2 + d), mix(c[0], c[1], lod === 2 ? .5 : .3).map(v => v * k), 0)); } rows.push(row); }
    for (let j = 0; j + 1 < rows.length; j++) for (let i = 0; i < nx; i++) { const a = rows[j][i], b = rows[j][i + 1], q = rows[j + 1][i], r = rows[j + 1][i + 1]; m.i.push(a, q, b, b, q, r); }
    for (const e of [-1, 1]) {                            // its ends, seen where a hedge stops
      const cc = vert(m, [e * L24 / 2, h * .5, 0], [e, 0, 0], 0, 0, mul(c[0], .8), 0), ring = ts.map(t => { const p = at(e * L24 / 2, t); return vert(m, p, [e, 0, 0], p[2], p[1], mul(c[0], .9), 0); });
      for (let k = 0; k < ring.length; k++) { const l = (k + 1) % ring.length; e < 0 ? m.i.push(cc, ring[l], ring[k]) : m.i.push(cc, ring[k], ring[l]); }
    }
    const spot = () => { const x = (rnd() - .5) * L24 * .98, t = rnd.range(.02, .98); return { x, t, p: at(x, t), n: normal(x, t) }; };
    for (let k = 0; k < tufts[lod]; k++) { const q = spot(), g = clamp(.5 + wave(q.x, q.p[1], q.p[2], seed + 12) * .9 + (rnd() - .5) * .6), hang = Math.max(0, L24 / 2 - Math.abs(q.x)) < .12 ? .7 : 1; clump(m, add(q.p, q.n, -.01), q.n, size * [1, 1.8, 3][lod] * hang * (q.t > .4 && q.t < .6 ? 1 + tall * rnd() : 1), mix(c[0], c[1], g), rnd, { tilt: .55, w: .02, lift: q.t > .35 && q.t < .65 ? .3 + tall : .25, soft: .5, up: q.t > .35 && q.t < .65 && tall ? [0, 1, 0] : null }); }
    if (!lod) for (let k = 0; k < single; k++) { const q = spot(), side = norm(add(cross(q.n, ball(rnd)), q.n, .5)), d = norm(add(side, [0, -.1, 0])); leaf(m, add(q.p, q.n, .012), d, norm(add(q.n, d, -dot(q.n, d))), rnd.range(.05, .085), mix(c[0], c[1], rnd()).map(v => v * 1.25), { both: true, w: .06 }); }
    s.add(calm(m), 'hedge', { tint: (x, y) => evergreen(lerp(.5, 1, smooth(0, .5, y))) });
    if (sticks && lod < 2) { const w = blank(); for (let k = 0; k < (lod ? sticks >> 1 : sticks); k++) { const x = (rnd() - .5) * 2.2, a = at(x, .5), b = [x + rnd.range(-.3, .3), h + rnd.range(.3, .85), rnd.range(-.4, .4)]; spike(w, add(a, [0, -.3, 0]), b, lod ? .012 : .007, 0, .3, [.75, .58, .42], lod ? null : [.03, 0, .04]); } s.add(w, 'bark'); }
    return s.shade({ rays: lod ? 16 : 32, reach: .5, dark: .45, bias: .03 });
  };
  return [0, 1, 2].map(make);
}

// The `hedge` surface is a summer's green; at this end of the year, under lamps like these, leaves are nearly olive.
// (tufts that all look up shine under the moon like snow: theirs look out instead)
const calm = m => { for (let k = 0; k < m.n.length; k += 3) if (m.n[k + 1] > .3) { const n = norm([m.n[k] + (m.p[k] * 7.3 % 1) * .3, m.n[k + 1] * .4, m.n[k + 2] + (m.p[k + 2] * 9.1 % 1) * .3]); m.n[k] = n[0]; m.n[k + 1] = n[1]; m.n[k + 2] = n[2]; } return m; };
const evergreen = k => [k * 1.14, k * .76, k * 1.55];
const PRIVET = [[.52, .68, .4], [1.1, 1.2, .62]], WILD = [[.5, .6, .36], [1.18, 1.1, .54]];

const parts = {
  tree_plane_a: () => plane({
    seed: 7, R: .3, whips: 12, long: [1.1, 2.5], fist: .15, leaves: 34, balls: 16,
    trunk: [[0, 0, 0], [.05, 1, .02], [-.04, 2, .03], [.03, 3, 0]],
    arms: [
      { r: .19, path: [[0, 2.7, 0], [.35, 3.6, .2], [1.15, 4.6, .5], [1.5, 5.9, .55], [2.1, 7, .8]], forks: [[[1.15, 4.6, .5], [2, 5.1, .1], [2.6, 6.1, -.25]]] },
      { r: .18, path: [[0, 2.8, 0], [-.4, 3.8, .3], [-.8, 5, .95], [-1.45, 6.1, 1.3], [-1.6, 7.3, 1.7]], forks: [[[-.8, 5, .95], [-.35, 5.9, 1.7], [-.1, 6.9, 2.2]]] },
      { r: .18, path: [[0, 2.7, 0], [-.3, 3.7, -.4], [-1.2, 4.6, -.8], [-2, 5.7, -.9], [-2.5, 6.6, -.7]], forks: [[[-1.2, 4.6, -.8], [-1.3, 5.7, -1.6], [-1.7, 6.8, -2.1]]] },
      { r: .17, path: [[.02, 2.9, 0], [.35, 3.9, -.5], [.7, 5.1, -1.2], [1.2, 6.2, -1.6], [1.2, 7.3, -2.1]] },
      { r: .17, path: [[0, 3, 0], [.05, 4.4, .05], [-.15, 5.8, -.1], [.1, 7.2, .1], [.05, 8.2, 0]], forks: [[[-.15, 5.8, -.1], [-.7, 6.9, -.3], [-.8, 8, -.4]]] }
    ]
  }),
  tree_plane_b: () => plane({
    seed: 19, R: .27, whips: 9, long: [.12, .5], fist: .26, leaves: 14, balls: 0,
    trunk: [[0, 0, 0], [-.06, 1.1, .03], [.05, 2.1, 0], [0, 3.1, .02]],
    arms: [
      { r: .19, path: [[0, 2.8, 0], [.5, 3.5, .1], [1.4, 4, .3], [2.2, 4.9, .3], [2.5, 6.1, .5]], forks: [[[1.4, 4, .3], [1.9, 4.6, 1.1], [2, 5.7, 1.6]], [[2.2, 4.9, .3], [2.9, 5.5, -.2], [3.05, 6.5, -.4]]] },
      { r: .19, path: [[0, 2.9, 0], [-.6, 3.7, .3], [-1.4, 4.3, .6], [-2, 5.4, .6], [-2.7, 6.4, .9]], forks: [[[-1.4, 4.3, .6], [-1.3, 5.2, 1.5], [-1.5, 6.4, 2]]] },
      { r: .18, path: [[0, 2.8, 0], [-.2, 3.7, -.6], [-.8, 4.6, -1.3], [-.9, 5.9, -1.7], [-1.3, 7, -2.1]], forks: [[[-.8, 4.6, -1.3], [-1.8, 5.2, -1.4], [-2.5, 6.1, -1.3]]] },
      { r: .17, path: [[0, 3, 0], [.4, 4, -.5], [1, 5, -1.2], [1.1, 6.3, -1.6], [1.6, 7.3, -1.9]] },
      { r: .17, path: [[0, 3, 0], [.1, 4.4, .3], [.3, 5.8, .3], [.1, 7.2, .7], [.3, 8.3, .7]], forks: [[[.3, 5.8, .3], [-.4, 6.9, .2], [-.5, 7.9, 0]]] }
    ]
  }),
  // A birch: white in any light there is, its twigs so fine that they hang.
  tree_bare_a: () => {
    let T, rnd = rng(5);
    return tree({
      seed: 26, R: .2, e: 1.8, tip: .008, step: .32, near: 2, kill: .5, keep: .7, wander: .3, gnarl: .1, top: 8.5, cell: .05, breaks: 0, sway: 1.3, boleTint: birch(4),
      pull: p => [0, p[1] > 5 && Math.hypot(p[0], p[2]) > 1 ? -.45 : .25, 0],
      guides: [
        { path: [[0, 0, 0], [.06, 1.2, 0], [-.05, 2.6, .05], [.12, 4, 0], [.02, 5.4, .06], [.2, 6.8, 0], [.15, 8.2, .05]], r: [.2, .015], bare: 1.8 },
        { path: [[0, 2.5, .05], [.6, 3.7, .3], [1.1, 5, .5], [1.6, 6, .6], [2.1, 6.2, .8]], r: [.075, .014], bare: .8 },
        { path: [[0, 2.9, .05], [-.6, 4.1, -.2], [-1, 5.4, -.5], [-1.5, 6.4, -.6], [-2.1, 6.4, -.8]], r: [.075, .014], bare: .8 },
        { path: [[.05, 3.4, 0], [.2, 4.6, -.8], [.5, 5.8, -1.3], [.6, 6.6, -1.9]], r: [.065, .013], bare: .7 },
        { path: [[.1, 3.8, 0], [-.3, 5, .8], [-.4, 6.2, 1.4], [-.8, 6.6, 1.9]], r: [.06, .013], bare: .7 }
      ],
      clouds: [{ c: [.1, 7.3, 0], r: [1, 1, 1], n: 70 }, { c: [1.7, 5.4, .6], r: [1.1, 1.2, 1.1], n: 80 }, { c: [-1.7, 5.7, -.6], r: [1.1, 1.2, 1.1], n: 80 }, { c: [.5, 5.8, -1.7], r: [1.1, 1.2, 1], n: 70 }, { c: [-.6, 5.9, 1.7], r: [1.1, 1.2, 1], n: 70 }],
      bole: { r: .06, roots: 5, spread: 2, flutes: [.04, 4, .1], rough: .05 }, count: [300, 90], levels: FINE, knees: 9, budget: [3000, 640, 116], share: [.44, .66, .86], tint: { dark: .72, lichen: .4, bleach: 0, warm: .5 },
      twigs: { rise: -1.1, size: [.5, 1.2], angle: [.4, 1], every: .16, r: .0065, forks: 3, ends: 3, thin: .04 }, fit: q => { T = q.T; }, shade: { dark: .5 },
      extra: (s, lod) => { if (lod === 2) return; const m = blank(), n = lod ? 14 : 70; for (const q of lastLeaves(T, n, 9, GOLD, lod ? [.1, .16] : [.045, .075])) leaf(m, q.p, q.d, q.n, q.l, q.c, { w: .4 }); s.add(m, 'paint'); }
    });
  },
  // A sycamore nobody ever cut, a rook's nest in its fork.
  tree_bare_b: () => {
    let T; const nest = [.62, 7.35, -.12];
    return tree({
      seed: 63, R: .3, e: 1.5, tip: .009, step: .34, near: 2.2, kill: .55, keep: .6, wander: .36, gnarl: .16, top: 10, cell: .055, breaks: 2,
      pull: p => [0, .22, 0],
      guides: [
        { path: [[0, 0, 0], [-.05, 1.2, .04], [.07, 2.4, 0], [.02, 3.6, -.05], [.3, 5, .05], [.2, 6.5, -.05], [.5, 8, 0], [.4, 9.6, .1]], r: [.32, .02], bare: 2.4 },
        { path: [[.05, 2.6, 0], [.9, 3.7, .3], [1.6, 5, .3], [2.4, 6.2, .7], [2.7, 7.5, .7]], r: [.12, .012], bare: 1 },
        { path: [[.05, 2.9, 0], [-.8, 3.9, .2], [-1.4, 5.3, .6], [-2.3, 6.5, .7], [-2.6, 7.8, 1.1]], r: [.12, .012], bare: 1 },
        { path: [[.03, 3.3, 0], [.2, 4.4, -1], [-.1, 5.8, -1.7], [.2, 7.2, -2.4], [.1, 8.2, -2.6]], r: [.11, .012], bare: .9 },
        { path: [[.05, 3.7, 0], [.3, 4.9, .9], [.2, 6.3, 1.6], [.6, 7.4, 2.3], [.4, 8.3, 2.5]], r: [.1, .012], bare: .9 },
        { path: [[.2, 5.6, 0], [.75, 6.9, -.3], [1.2, 8.2, -.6], [1.3, 9.2, -.9]], r: [.07, .012], bare: .6 }
      ],
      clouds: [{ c: [.4, 8.6, 0], r: [1.7, 1.2, 1.6], n: 120 }, { c: [2.4, 6.7, .7], r: [1.1, 1.7, 1.4], n: 100 }, { c: [-2.3, 6.9, .8], r: [1.1, 1.7, 1.4], n: 100 }, { c: [.1, 7.1, -2.2], r: [1.6, 1.6, 1.1], n: 95 }, { c: [.5, 7.2, 2.2], r: [1.6, 1.6, 1.1], n: 95 }],
      bole: { r: .1, roots: 7, spread: 2.5, flutes: [.07, 5, .15], rough: .05 }, count: [330, 80], levels: FINE, knees: 9, share: [.46, .7, .86], budget: [3200, 640, 118], tint: { lichen: 1.3, bleach: .5 },
      twigs: { rise: .5, size: [.6, 1.3], angle: [.4, .9], every: .18, r: .0095, forks: 5, ends: 2, thin: .05 }, fit: q => { T = q.T; },
      extra: (s, lod) => {
        const m = blank(), rnd = rng(3), k = blank(); if (lod < 2) for (const q of lastLeaves(T, lod ? 7 : 26, 4, DEAD, lod ? [.2, .28] : [.13, .19])) leaf(m, q.p, q.d, q.n, q.l, q.c, { w: .3, curl: .35 });
        gem(k, nest, lod === 2 ? .42 : .26, .05, [.4, .34, .28], .7); const n = [26, 8, 0][lod]; for (let j = 0; j < n; j++) { const t = rnd() * TAU, o = [Math.sin(t), 0, Math.cos(t)], a = add(add(nest, o, .22), [0, rnd.range(-.14, .16), 0]), d = norm([o[2] + rnd.range(-.5, .5), rnd.range(-.3, .4), -o[0] + rnd.range(-.5, .5)]); spike(k, add(a, d, -.25), add(a, d, .32), lod ? .02 : .011, .05, .08, [.5, .42, .34]); }
        s.add(k, 'bark'); if (m.i.length) s.add(m, 'paint');
      }
    });
  },
  // A Lombardy poplar: a whole tree folded shut, like the town.
  tree_poplar: () => {
    const rnd = rng(71), H = 15, axis = y => [noise(y * .3, 1, 1, 71) * .14, y, noise(y * .3, 6, 1, 71) * .14], guides = [{ path: [0, 1.5, 3, 5, 7, 9, 11, 13, 14.9].map(axis), r: [.3, .015], bare: 99 }];
    for (let k = 0; k < 44; k++) { const y = .9 + 12.4 * (k / 44) ** 1.05, t = k * 2.399 + rnd() * .6, a = axis(y), o = [Math.sin(t), 0, Math.cos(t)], f = y / H, l = Math.min(H - .3 - y, rnd.range(2.8, 4.2) * lerp(1.05, .5, f)), w = rnd.range(.7, 1.4) * smooth(-.25, .3, f) * lerp(1.15, .3, f ** 1.6); guides.push({ path: [a, add(add(a, o, w * .5), [0, l * .16, 0]), add(add(a, o, w * .92), [0, l * .5, 0]), add(add(a, o, w), [0, l, 0])], r: [.036 * lerp(1.3, .7, f), .008], bare: 99 }); }
    let T; return tree({
      seed: 71, R: .3, e: 2, tip: .008, step: .5, gnarl: .1, levels: FINE, knees: 9, girth: y => .27 * (1 - y / 15.6) ** .8 + .01, top: 15, cell: .055, guides, clouds: [], pull: () => [0, 1, 0], sway: .8,
      bole: { r: .1, roots: 6, spread: 2.4, flutes: [.12, 6, .05], rough: .07, upto: 5 }, count: [330, 60], budget: [2950, 640, 118], share: [.5, .7, .9], tint: { top: 14, lichen: .8, bleach: .3 },
      twigs: { rise: 1.7, size: [.55, 1.4], angle: [.3, .75], every: .3, r: .009, forks: 3, ends: 2, thin: .06 }, fit: q => { T = q.T; },
      extra: (s, lod) => { if (lod === 2) { const m = blank(); s.add(m, 'bark'); return; } const m = blank(), high = T.filter(t => t.a[1] > 8.5); for (const q of lastLeaves(high, lod ? 16 : 70, 12, GOLD, lod ? [.16, .22] : [.07, .11])) leaf(m, q.p, q.d, q.n, q.l, q.c, { w: .5 }); s.add(m, 'paint'); }
    });
  },
  tree_willow: willow,
  // A yew: dark all year, its skirts on the ground, its many stems red where the bark has peeled.
  tree_yew: () => heap({
    seed: 12, low: .55, size: .4, tufts: [1330, 260, 14], detail: 0, rough: .34, wide: .5, tilt: 1, lift: .7, w: .06, c: [[.3, .42, .3], [.62, .78, .42]], inner: [.12, .16, .11], droop: .45, shrink: .84,
    lobes: [{ c: [0, 2.3, 0], r: [2, 1.6, 1.95] }, { c: [.5, 3.7, .2], r: [1.45, 1.35, 1.4] }, { c: [-.7, 3.4, -.3], r: [1.35, 1.4, 1.35] }, { c: [.1, 4.75, 0], r: [.95, 1.2, .9] }, { c: [1.25, 1.75, .8], r: [.95, .95, 1] }, { c: [-1.1, 1.6, 1], r: [1, .95, .95] }, { c: [.2, 1.6, -1.35], r: [1.15, 1, .8] }],
    extra: (s, lod) => { const m = blank(), rnd = rng(8), red = (x, y, z) => { const f = fbm(x * 6, y * 1.5, z * 6, 4, 2); return [1.05 + f * .5, .6 + f * .35, .44 + f * .3]; }; for (let k = 0; k < [6, 3, 1][lod]; k++) { const t = k * 1.9, o = [Math.sin(t), 0, Math.cos(t)], r = [.2, .26, .5][lod] * (k ? .8 : 1.3); skin(m, null, [{ p: [o[0] * .34, -.05, o[2] * .34], r: r * 1.5, w: 0 }, { p: [o[0] * .24, .5, o[2] * .24], r, w: 0 }, { p: [o[0] * .5, 1.5, o[2] * .5], r: r * .85, w: 0 }], { sides: () => lod === 2 ? 3 : 6 - lod, end: 'open', rnd }); } s.add(m, 'bark', { tint: red }); }
  }),
  // Rhododendron in a garden nobody cuts; and a small round one.
  bush_a: () => heap({
    seed: 31, size: .27, tufts: [470, 100, 10], rough: .14, wide: .85, tilt: .8, lift: .38, w: .04, c: [[.36, .5, .34], [1.02, 1.12, .6]], inner: [.14, .18, .12], low: .06,
    lobes: [{ c: [0, .62, 0], r: [.8, .62, .7] }, { c: [.5, .5, .25], r: [.44, .48, .5] }, { c: [-.48, .48, -.15], r: [.46, .5, .55] }, { c: [-.1, .78, -.2], r: [.5, .5, .45] }],
    extra: (s, lod) => { if (lod === 2) return; const m = blank(); wands(m, lod ? 5 : 13, 6, { out: .85, tall: [.9, 1.45], fat: lod ? 2 : 1 }); s.add(m, 'bark'); }, shade: { reach: .45 }
  }),
  bush_b: () => heap({
    seed: 38, size: .19, detail: 0, tufts: [250, 60, 8], rough: .1, wide: .9, tilt: .8, w: .05, c: [[.5, .5, .3], [1.3, 1.02, .5]], inner: [.2, .19, .12], low: .04,
    lobes: [{ c: [0, .38, 0], r: [.46, .38, .44] }, { c: [.26, .3, .16], r: [.32, .3, .34] }, { c: [-.26, .34, -.08], r: [.3, .32, .36] }],
    extra: (s, lod) => { if (lod === 2) return; const m = blank(); wands(m, lod ? 7 : 22, 16, { out: .6, tall: [.5, .92], r: .006, fat: lod ? 2.2 : 1, c: [.9, .6, .44] }); s.add(m, 'bark'); }, shade: { reach: .35 }
  }),
  hedge: () => hedgerow({ h: 1.5, d: .6, seed: 3, c: PRIVET, bulge: .04, waves: .05, tufts: [380, 60, 0], size: .17, single: 70 }),
  hedge_low: () => hedgerow({ h: .74, d: .42, seed: 9, c: PRIVET, bulge: .06, waves: .04, tufts: [220, 36, 0], size: .14, single: 50 }),
  hedge_wild: () => hedgerow({ h: 1.75, d: .8, seed: 15, c: WILD, bulge: .28, waves: .16, tufts: [470, 80, 8], size: .3, single: 40, sticks: 26, crown: .25, tall: .9 }),
  ivy: () => ivy(),
  weeds: () => weeds(),
  reeds: () => reeds(),
  leaves: () => fallen(),
  log: () => log()
};

/* ---------------------------------------------------------------- ivy */
// It hangs on a wall whose face is z = 0 of the part (put it where the wall's face is): stems up from one root, leaves over them.
function ivy() {
  const seed = 6, W = 1.24, H = 2.95;
  // Its outline: broad at the foot, climbing to one side, one long tongue of it nearly at the gutter (never arms to both sides).
  const edge = (x, y) => { const top = lerp(2.75, 1.25, smooth(-.75, 1.15, x)) - 1.1 * smooth(-.85, -1.25, x), side = W * lerp(1, .42, smooth(.5, 2.9, y)), mid = lerp(0, -.6, smooth(.4, 2.6, y)); return Math.min((top - y) * .7, side - Math.abs(x - mid), W - Math.abs(x)) + fbm(x * 2.4, y * 2.4, 1, seed + 2, 2) * .22; };
  const thick = (x, y) => .05 + .14 * smooth(0, .5, edge(x, y)) * (.7 + .5 * fbm(x * 1.6, y * 1.6, 3, seed + 4, 2));
  const make = lod => {
    const s = new Shape(), m = blank(), rnd = rng(seed + lod), w = blank(), c = [[.42, .54, .36], [1.04, 1.12, .62]];
    if (lod === 2) { const pts = []; for (let k = 0; k < 11; k++) { const t = k / 11 * TAU; let r = 2; while (r > .1 && edge(Math.sin(t) * r * .8 - .15, 1.1 + Math.cos(t) * r) < .02) r -= .04; pts.push([Math.sin(t) * r * .8 - .15, Math.max(.02, 1.1 + Math.cos(t) * r)]); } const o = vert(m, [-.15, 1.1, .2], [0, .1, 1], 0, 1.1, mix(c[0], c[1], .5), 0), v = pts.map(([x, y]) => vert(m, [x, y, .05], norm([x * .5, .1, 1]), x, y, mix(c[0], c[1], .3), 0)); for (let k = 0; k < 11; k++) m.i.push(o, v[(k + 1) % 11], v[k]); s.add(m, 'hedge'); return s; }
    // the dark behind the leaves, only where they are thick
    if (!lod) { const n = 9, k = 11, id = new Map(), g = (i, j) => { const q = i * 100 + j; if (!id.has(q)) { const x = (i / n - .5) * W * 2, y = j / k * H; id.set(q, vert(m, [x, y, .02 + thick(x, y) * .35], [0, 0, 1], x, y, mul(c[0], .5), 0)); } return id.get(q); }; for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const x = ((i + .5) / n - .5) * W * 2, y = (j + .5) / k * H; if (Math.min(edge(x - .14, y - .14), edge(x + .14, y - .14), edge(x - .14, y + .14), edge(x + .14, y + .14)) > .13) m.i.push(g(i, j), g(i + 1, j), g(i + 1, j + 1), g(i, j), g(i + 1, j + 1), g(i, j + 1)); } }
    const want = [500, 115][lod]; for (let k = 0, q = 0; k < want && q < 9e3; q++) { const x = (rnd() - .5) * W * 2, y = rnd() * H, e = edge(x, y); if (e < 0 || rnd() > .35 + smooth(0, .4, e)) continue; clump(m, [x, y, thick(x, y) + (rnd() - .5) * .05], norm([x * .15, .25, 1]), [.2, .4][lod] * (.55 + .6 * smooth(0, .35, e)), mix(c[0], c[1], clamp(.3 + noise(x * 2, y * 2, 1, 5) * .5 + rnd() * .4)), rnd, { tilt: .5, wide: .75, w: .015, up: [0, -1, 0], lift: .22, soft: .45 }); k++; }
    if (!lod) for (let k = 0; k < 60; k++) { const x = (rnd() - .5) * W * 2.1, y = rnd() * H, e = edge(x, y); if (e < -.12 || e > .2) continue; leaf(m, [x, y, .04 + rnd() * .04], norm([rnd() - .5, -.8, .25]), norm([rnd() * .6 - .3, .3, 1]), rnd.range(.07, .11), mix(c[0], c[1], rnd()), { both: false, wide: 1.05, w: .02 }); }
    for (let k = 0; k < (lod ? 3 : 8); k++) { let x = rnd.range(-.22, .22), y = -.02, dir = rnd.range(-.5, .5); const pts = [{ p: [x, y, .03], r: lod ? .03 : .022, w: 0 }]; for (let j = 0; j < 5; j++) { x += dir * rnd.range(.1, .45); y += rnd.range(.35, .6); dir += rnd.range(-.35, .35); if (edge(x, y) < -.1) break; pts.push({ p: [x, y, .03], r: (lod ? .026 : .018) * (1 - j * .17), w: 0 }); } if (pts.length > 2) skin(w, null, pts, { sides: () => 3, rnd }); }
    s.add(calm(m), 'hedge', { tint: (x, y) => evergreen(lerp(.6, 1, smooth(0, .7, y))) }); s.add(w, 'bark', { tint: [.7, .6, .5] }); return s.shade({ rays: 24, reach: .3, dark: .45, bias: .02 });
  };
  return [0, 1, 2].map(make);
}

/* ---------------------------------------------------------------- low things */
// What grows out of a kerb and round a lamp's foot: rank grass, dock gone to seed, a nettle.
function weeds() {
  const make = lod => {
    const rnd = rng(13), m = blank(), g = blank(), s = new Shape(), at = () => { const j = rnd() < .5 ? [-.28, .1] : rnd() < .5 ? [.4, -.25] : [.1, .4], t = rnd() * TAU, d = Math.sqrt(rnd()) * .42; return [clamp(j[0] + Math.sin(t) * d, -.72, .72), -.01, clamp(j[1] + Math.cos(t) * d, -.62, .62)]; };
    const n = [46, 16, 7][lod], fat = [1, 1.9, 3.6][lod];
    for (let k = 0; k < 46; k++) { const a = at(), t = rnd() * TAU, h = rnd.range(.16, .5), o = [Math.sin(t), 0, Math.cos(t)], e = add(add(a, o, h * .2), [0, h * .75, 0]), b = add(add(e, o, h * rnd.range(.3, .7)), [0, h * rnd.range(-.25, .3), 0]), c = mix([.62, .8, .38], [1.3, 1.16, .6], rnd()); if (k < n) blade(m, a, e, b, t + Math.PI / 2 + rnd.range(-.6, .6), .0085 * fat, c, { knee: lod < 2, w: .4 }); }
    for (let k = 0; k < [3, 2, 0][lod]; k++) { const a = [[-.35, 0, .2], [.3, 0, -.1], [.05, 0, .35]][k], h = [.54, .42, .5][k], b = [a[0] + .05, h, a[2] + .04]; spike(m, a, b, lod ? .012 : .007, 0, .3, [1, .62, .4]); for (let j = 0; j < (lod ? 3 : 9); j++) { const f = .45 + j * .06; clump(m, mix(a, b, f), norm(ball(rnd)), lod ? .1 : .065, [1.15, .62, .36], rnd, { w: .25 }); } }
    for (let k = 0; k < [16, 6, 2][lod]; k++) { const a = at(), t = rnd() * TAU, o = [Math.sin(t), 0, Math.cos(t)]; leaf(g, add(a, [0, .03, 0]), norm(add(o, [0, rnd.range(.25, .9), 0])), norm(add([0, 1, 0], o, -.5)), rnd.range(.12, .24) * (lod ? 1.4 : 1), mix([.6, .85, .42], [1.15, 1.1, .5], rnd()), { wide: .5, curl: -.2, w: .12 }); }
    s.add(m, 'straw', { tint: [.6, .68, .55] }); s.add(g, 'hedge'); return s.shade({ rays: 20, reach: .3, dark: .5, bias: .01 });
  };
  return [0, 1, 2].map(make);
}
// Reedmace at the edge of standing water: brown clubs, long leaves, the broken ones hanging into it.
function reeds() {
  const make = lod => {
    const rnd = rng(41), m = blank(), s = new Shape(), k2 = [9, 5, 3][lod], n = [56, 19, 9][lod], fat = [1, 1.9, 3.4][lod];
    for (let k = 0; k < 9; k++) { const t = k * 2.4, d = Math.sqrt(rnd()) * .72, a = [Math.sin(t) * d, -.05, Math.cos(t) * d * .9], h = rnd.range(1.25, 1.68), b = [a[0] + rnd.range(-.15, .15), h, a[2] + rnd.range(-.1, .16)]; if (k >= k2) continue; spike(m, a, b, .0075 * fat, 0, .5, [1.1, 1, .6]); const u = mix(a, b, .8), v = mix(a, b, .93), q = .021 * (lod ? 1.5 : 1) * (lod === 2 ? 1.6 : 1); skin(m, null, [{ p: u, r: q * .7, w: .4 }, { p: mix(u, v, .15), r: q, w: .42, c: [.52, .32, .2] }, { p: mix(u, v, .85), r: q, w: .46, c: [.52, .32, .2] }, { p: v, r: q * .5, w: .48, c: [.5, .34, .22] }].map(p => ({ c: [.5, .32, .2], ...p })), { sides: () => lod ? 3 : 5, end: 'tip', rnd }); }
    for (let k = 0; k < 56; k++) { const t = k * 2.4 + 1, d = Math.sqrt(rnd()) * .85, tall = rnd.range(.5, 1.05), out = rnd.range(.12, .45), to = t + rnd.range(-.8, .8), broke = rnd() < .16, o = [Math.sin(to), 0, Math.cos(to)], a = [Math.sin(t) * d, -.05, Math.cos(t) * d * .9], e = add(add(a, o, out * .4), [0, tall, 0]), b = broke ? add(add(e, o, out), [0, -tall * rnd.range(.3, .7), 0]) : add(add(e, o, out * 1.1), [0, tall * rnd.range(.12, .5), 0]), c = mix([.8, .86, .46], [1.4, 1.2, .72], rnd()); if (k < n) blade(m, a, e, b, to + Math.PI / 2 + rnd.range(-.8, .8), .0125 * fat, c, { knee: lod < 2, w: .55 }); }
    s.add(m, 'straw', { tint: (x, y) => { const k = lerp(.34, .72, smooth(0, .8, y)); return [k * .95, k, k * .95]; } }); return s.shade({ rays: 20, reach: .4, dark: .5 });
  };
  return [0, 1, 2].map(make);
}
// Leaves that came down in the rain: stuck to each other and to the ground, thick at one side as the wind left them.
function fallen() {
  const make = lod => {
    const rnd = rng(23), m = blank(), s = new Shape(), n = [130, 40, 11][lod];
    for (let k = 0; k < 130; k++) { const t = rnd() * TAU, d = Math.sqrt(rnd()), x = Math.sin(t) * d * 1.18 + (1 - d) * .1, z = Math.cos(t) * d * .98, heap = smooth(1, .1, d), a = rnd() * TAU, big = rnd() < .3, c = shadeOf(rnd.pick([...DEAD, [.3, .1, .04], [.42, .2, .06], [.14, .08, .045]]), rnd.range(.55, 1.05)), tip = [Math.sin(a), rnd.range(-.05, .18) * (.4 + heap), Math.cos(a)], n1 = norm([rnd.range(-.25, .25), 1, rnd.range(-.25, .25)]); if (k < n) leaf(m, [x, .012 + heap * rnd() * .05, z], norm(tip), n1, (big ? rnd.range(.14, .2) : rnd.range(.08, .13)) * [1, 1.8, 3.6][lod], c, { kind: big && !lod ? 'hand' : 'kite', both: false, curl: rnd.range(-.25, .2), wide: big ? .85 : .75 }); }
    s.add(m, 'paint'); return s;
  };
  return [0, 1, 2].map(make);
}
// A trunk the wind took and nobody fetched: sawn at one end, torn at the other, brackets of fungus along it.
function log() {
  const seed = 9, y = .235, at = f => [lerp(-1.62, 1.62, f), y + noise(f * 3, 1, 1, seed) * .02, noise(f * 3, 4, 1, seed) * .06], tint = barkTint({ seed, foot: .22, top: 1.4, lichen: 1.6, bleach: .9 });
  const moss = (x, yy, z, nx, ny, nz) => { const c = tint(x, yy, z, nx, ny, nz), g = smooth(.25, .85, ny + fbm(x * 2.2, 1, z * 4, 4, 3) * .9); return mix(c, [.62, .86, .34], g * .8); };
  return [0, 1, 2].map(lod => {
    const s = new Shape(), rnd = rng(seed), m = blank(), wood = blank(), n = [9, 4, 1][lod], pts = Array.from({ length: n + 1 }, (_, k) => { const f = k / n; return { p: at(f), r: lerp(.235, .2, f) * (1 + noise(f * 7, 2, 2, seed) * .12), w: 0 }; });
    skin(m, wood, pts, { sides: () => [11, 6, 4][lod], end: lod === 2 ? 'open' : 'break', rnd });
    const c0 = vert(wood, [-1.625, y, 0], [-1, 0, 0], 0, 0, [1.5, 1.3, 1], 0), q = [11, 6, 4][lod], ring = Array.from({ length: q + 1 }, (_, k) => { const t = k / q * TAU; return vert(wood, [-1.62, y + Math.cos(t) * .235, Math.sin(t) * .235], [-1, 0, 0], .1, k * .1, [.85, .72, .56], 0); }); for (let k = 0; k < q; k++) wood.i.push(c0, ring[k], ring[k + 1]);
    if (lod < 2) { spike(m, [-.5, .4, .05], [-.42, .62, .2], .06, 0, 0, [1, 1, 1]); spike(m, [.7, .3, .15], [.95, .42, .5], .05, 0, 0, [1, 1, 1]); }
    s.add(m, 'bark', { tint: moss }); s.add(wood, 'straw', { tint: HEART });
    if (!lod) { const f = blank(); for (let k = 0; k < 7; k++) { const x = -.9 + k * .13 + rnd() * .05, h = .2 + rnd() * .16, r = rnd.range(.05, .1), b = f.p.length / 3; vert(f, [x, h + .012, .2], [0, 1, 0], 0, 0, [1.3, 1, .7], 0); vert(f, [x, h - .03, .2], [0, -1, .3], 0, 0, [.8, .66, .5], 0); for (let j = 0; j <= 5; j++) { const t = (j / 5 - .5) * Math.PI; vert(f, [x + Math.sin(t) * r, h, .2 + Math.cos(t) * r], norm([Math.sin(t), .6, Math.cos(t)]), j * .1, .1, [1.6, 1.35, 1], 0); } for (let j = 0; j < 5; j++) { f.i.push(b, b + 2 + j, b + 3 + j, b + 1, b + 3 + j, b + 2 + j); } } s.add(f, 'cloth'); }
    return lod === 2 ? s : s.shade({ rays: 32, reach: .5, dark: .35 });
  });
}

await build(parts);
