// The Folded Town: the workshop for its houses. It cuts a shell and its rooms out of a plan (public/town/plans.js), so that
// walls, windows and doorways are where the rules have them; what makes one house unlike another is the look, and whatever
// the builder adds to the Shapes it gets back. Tools of the shapes themselves: scripts/plain/kit.mjs.
//
//   shell(plan, look) -> [lod0, lod1, lod2]      Shapes, not yet shaded: add to them, then done([..])
//   rooms(plan, look, furnish) -> [lod0, lod1, lod2]      linings, floor, ceiling, skirting, stairs; furnish(shape, plan, level)
//   lit(plan, look) -> [the same Shape thrice]    what glows in the windows
//   leafShape(look) -> Shape                     a door's leaf, from its hinge along +x
//   done(list) -> list                           bakes the shade (shell: from outside; rooms: soft)
// look: { wall, foot, lining, trim, roof, ... }: { layer, tint } each, or a function of what is in LOOK below.
// No window or door is parted by a bar both ways: nothing in this game may look like a cross. Bars run one way only.
import { createRequire } from 'node:module';
import path from 'node:path';
import { Shape, box, put, face, extrude, tube, cylinder, lathe, normals, rng, clamp, lerp, fbm, smooth } from '../plain/kit.mjs';
import { REPO } from '../plain/tools.mjs';
const require = createRequire(import.meta.url);
export const Town = () => { const P = require(path.join(REPO, 'public/town/map.js')); if (!P.HOUSES) { require(path.join(REPO, 'public/town/plans.js')); } return P; };

export const LOOK = {
  wall: { layer: 'brick', tint: [.8, .62, .55] },            // outside
  foot: { layer: 'concrete', tint: [.5, .5, .5], h: .35 },     // the damp course
  lining: { layer: 'paper', tint: [.62, .55, .42] },          // rooms (a list: one a room wall in turn)
  ceiling: { layer: 'render', tint: [.62, .58, .5] }, floor: { layer: 'planks', tint: [.55, .42, .3] }, skirting: { layer: 'paint', tint: [.5, .42, .32] },
  trim: { layer: 'paint', tint: [.62, .6, .55] },             // frames, sills, fascia
  sill: { layer: 'stone', tint: [.62, .6, .56] }, glass: { layer: 'glass', tint: [.8, .9, 1] }, boards: { layer: 'planks', tint: [.55, .47, .38] },
  roof: { layer: 'slate', tint: [.62, .64, .68], kind: 'gable', pitch: .75, over: .3 },   // gable (ridge along x), front (along z), hip, flat
  chimneys: [],                                              // [{ x, z, w, d, h (over the ridge), pots }]
  bars: 1,                                                   // bars in a window, all upright (or all level: bars: -2)
  seed: 1
};
const lookOf = l => ({ ...LOOK, ...l, roof: { ...LOOK.roof, ...(l && l.roof) } });
const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
const asList = v => Array.isArray(v) ? v : [v];

/* ---------------------------------------------------------------- walls */
// The skin of a wall on one side, cut round its holes. The wall runs along `axis` at `at`, from a to b, from y0 to y1; side
// +1: the face that looks to the larger x or z. off: metres from its middle line. cell: the longest edge (for paint and shade).
export function skin(axis, at, a, b, y0, y1, side, off, holes = [], cell = 1.5) {
  const m = { p: [], n: [], uv: [], i: [] }, cut = (lo, hi, list) => { const v = [...new Set([lo, hi, ...list.filter(q => q > lo + .01 && q < hi - .01)].map(q => +q.toFixed(4)))].sort((p, q) => p - q), o = [v[0]]; for (let k = 1; k < v.length; k++) { const n = Math.max(1, Math.ceil((v[k] - v[k - 1]) / cell)); for (let j = 1; j <= n; j++) o.push(v[k - 1] + (v[k] - v[k - 1]) * j / n); } return o; };
  const us = cut(a, b, holes.flatMap(h => [h[0] - h[1] / 2, h[0] + h[1] / 2])), vs = cut(y0, y1, holes.flatMap(h => [h[2], h[3]])), W = at + side * off, id = new Map();
  const vert = (i, j) => { const k = i * 1000 + j; let v = id.get(k); if (v === undefined) { id.set(k, v = m.p.length / 3); const u = us[i], y = vs[j]; if (axis === 'x') { m.p.push(u, y, W); m.n.push(0, 0, side); } else { m.p.push(W, y, u); m.n.push(side, 0, 0); } m.uv.push((axis === 'x') === (side > 0) ? u : -u, y); } return v; };
  for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) {
    const u = (us[i] + us[i + 1]) / 2, v = (vs[j] + vs[j + 1]) / 2; if (holes.some(h => Math.abs(u - h[0]) < h[1] / 2 && v > h[2] && v < h[3])) continue;
    const q = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)]; if ((axis === 'x') !== (side > 0)) q.reverse();
    m.i.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  }
  return m;
}
// The insides of a hole, from depth w0 to w1 (metres along the wall's thickness, larger x or z positive).
export function reveal(axis, at, [mid, w, sill, head], w0, w1, floor = true) {
  const m = { p: [], n: [], uv: [], i: [] }, u0 = mid - w / 2, u1 = mid + w / 2, P = (u, y, o) => axis === 'x' ? [u, y, at + o] : [at + o, y, u], flip = axis === 'z';
  const quad = (a, b, c, d) => face(m, flip ? [d, c, b, a] : [a, b, c, d]);
  quad(P(u0, sill, w1), P(u0, sill, w0), P(u0, head, w0), P(u0, head, w1)); quad(P(u1, sill, w0), P(u1, sill, w1), P(u1, head, w1), P(u1, head, w0));
  quad(P(u0, head, w0), P(u1, head, w0), P(u1, head, w1), P(u0, head, w1)); if (floor && sill > .02) quad(P(u0, sill, w1), P(u1, sill, w1), P(u1, sill, w0), P(u0, sill, w0));
  return m;
}
// A place on a wall as { at, rot }: u along it, y up, o metres out of its middle line toward `side`; +z of a mesh put there looks out.
export const onWall = (axis, at, u, y, side, o) => axis === 'x' ? { at: [u, y, at + side * o], rot: [0, side > 0 ? 0 : Math.PI, 0] } : { at: [at + side * o, y, u], rot: [0, side * Math.PI / 2, 0] };
const pane = (w, h) => face({ p: [], n: [], uv: [], i: [] }, [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]]);

// Rain, soot and damp, by where on a wall a point is: use it as a tint. holes: water runs from its sills.
export const weathered = (tint, { h = 5.5, seed = 1, foot = .55, soot = .3, holes = [] } = {}) => (x, y, z) => {
  const n = fbm(x * .5 + z * .37, y * .35, z * .5 - x * .21, seed, 3), streak = fbm((x + z) * 2.6, y * .12, seed * 3.1, seed + 4, 2);
  let k = 1 - foot * (1 - smooth(0, .9, y + n * .5)) * .6 - soot * smooth(h * .55, h, y) * (.5 + .5 * streak); k *= 1 + n * .16 + streak * .08;
  return [tint[0] * k, tint[1] * k, tint[2] * k * (1 + .03 * n)];
};

/* ---------------------------------------------------------------- windows and doorways, from outside */
// side: +1 when the outside is toward larger x or z.
function window3(s, look, axis, at, side, t, hole, q, r) {
  const [mid, w, sill, head, kind] = hole, H = head - sill, deep = t / 2 - .1, T = look.trim, G = look.glass, on = (u, y, o) => onWall(axis, at, mid + u, y, side, o);
  const open = kind === 'open' || kind === 'broken';
  if (q === 2) { s.add(pane(w, H), G.layer, { ...on(0, sill, t / 2 + .01), tint: G.tint }); return; }
  s.add(reveal(axis, at, hole, side > 0 ? deep - .04 : -t / 2, side > 0 ? t / 2 : -deep + .04), look.wall.layer, { tint: mul(look.wall.tint, [.8, .8, .8]) });
  if (q === 0) s.add(box(w + .16, .07, .16, .01), look.sill.layer, { ...on(0, sill - .06, t / 2 + .03), tint: look.sill.tint });
  if (look.lintel) s.add(box(w + .3, .2, .05, .01), look.lintel.layer, { ...on(0, head, t / 2 + .005), tint: look.lintel.tint });
  if (kind === 'boards') { const n = Math.max(3, Math.round(H / .24)); for (let i = 0; i < n; i++) s.add(box(w + .12 + r() * .16, H / n - .025, .03), look.boards.layer, { at: on(0, sill + i * H / n, t / 2 + .02 + (i % 2) * .012).at, rot: [0, on(0, 0, 0).rot[1], (r() - .5) * .07], tint: mul(look.boards.tint, Array(3).fill(.75 + r() * .5)) }); s.add(pane(w, H), G.layer, { ...on(0, sill, deep - .02), tint: [.3, .3, .3] }); return; }
  if (!open || q) s.add(pane(w, H), G.layer, { ...on(0, sill, deep - .02), tint: G.tint });
  if (q) return;
  // The frame, and bars one way only.
  const f = .055, bar = (bw, bh, u, y, d = .05) => s.add(box(bw, bh, d), T.layer, { ...on(u, y, deep), tint: T.tint });
  bar(f, H, -w / 2 + f / 2, sill); bar(f, H, w / 2 - f / 2, sill); bar(w - f * 2, f, 0, sill); bar(w - f * 2, f, 0, head - f);
  const n = look.bars; if (n > 0) for (let i = 1; i <= n; i++) bar(.035, H - f * 2, -w / 2 + w * i / (n + 1), sill + f, .04); else for (let i = 1; i <= -n; i++) bar(w - f * 2, .04, 0, sill + H * i / (1 - n), .045);
  if (kind === 'broken') for (let i = 0; i < 7; i++) { const u = (r() - .5) * (w - .15), up = r() < .55, l = .1 + r() * .3, y = up ? sill + f : head - f, g = up ? 1 : -1; s.add(face({ p: [], n: [], uv: [], i: [] }, g > 0 ? [[-.09 - r() * .06, 0, 0], [.08 + r() * .08, 0, 0], [(r() - .5) * .1, l, 0]] : [[.08 + r() * .08, 0, 0], [-.09 - r() * .06, 0, 0], [(r() - .5) * .1, -l, 0]]), G.layer, { ...on(u, y, deep), tint: [2, 2.1, 2.2] }); }
}
function doorway(s, look, axis, at, side, t, hole, q) {
  const [mid, w, , head] = hole, T = look.door || look.trim, on = (u, y, o) => onWall(axis, at, mid + u, y, side, o);
  if (q === 2) { s.add(pane(w, head), T.layer, { ...on(0, 0, t / 2 + .01), tint: mul(T.tint, [.35, .35, .35]) }); return; }
  s.add(reveal(axis, at, hole, -t / 2, t / 2), look.wall.layer, { tint: mul(look.wall.tint, [.75, .75, .75]) });
  if (q) return;
  for (const e of [-1, 1]) s.add(box(.07, head, .12), T.layer, { ...on(e * (w / 2 - .035), 0, t / 2 - .08), tint: T.tint }); s.add(box(w, .08, .12), T.layer, { ...on(0, head - .08, t / 2 - .08), tint: T.tint });
  s.add(box(w + .1, .045, t + .24, .01), look.sill.layer, { ...on(0, 0, .06), tint: look.sill.tint });
}

/* ---------------------------------------------------------------- roofs */
// Over a w x d box whose walls end at y; ridge along x (gable), along z (front), hipped, or flat behind a parapet.
export function roof(s, look, { w, d, y, x = 0, z = 0 }, q = 0) {
  const R = look.roof, o = q === 2 ? .12 : R.over, along = R.kind === 'front', A = along ? d : w, B = along ? w : d, rise = B / 2 * R.pitch, add = (m, layer, opt) => s.add(m, layer, { ...opt, at: [x, 0, z], rot: [0, along ? Math.PI / 2 : 0, 0] });
  const n = q === 0 ? Math.ceil(A / 1.6) : 1, k = q === 0 ? Math.ceil(B / 3) : 1, quads = (P00, P10, P11, P01) => { const m = { p: [], n: [], uv: [], i: [] }, L = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const c = (u, v) => L(L(P00, P10, u), L(P01, P11, u), v); face(m, [c(i / n, j / k), c((i + 1) / n, j / k), c((i + 1) / n, (j + 1) / k), c(i / n, (j + 1) / k)], [0, 1, 0]); } return normals(m, 25); };
  const paint = R.paint || weathered(R.tint, { h: y + rise, seed: look.seed + 9, foot: 0, soot: .15 }), top = y + rise, e = R.kind === 'hip' ? Math.min(A / 2 - .4, B / 2) : 0, low = y - o * R.pitch, G = R.kind === 'hip' ? 0 : R.gable ?? .06;
  if (R.kind === 'flat') { const h = R.parapet ?? .6; for (const [bw, bd, bx, bz] of [[w, .22, 0, d / 2 - .11], [w, .22, 0, -d / 2 + .11], [.22, d - .44, w / 2 - .11, 0], [.22, d - .44, -w / 2 + .11, 0]]) s.add(box(bw, h, bd), look.wall.layer, { at: [x + bx, y, z + bz], tint: look.wall.tint }); s.add(put(pane(w - .4, d - .4), { at: [0, 0, (d - .4) / 2], rot: [-Math.PI / 2, 0, 0] }), R.layer, { at: [x, y + .12, z], tint: R.tint }); return top; }
  const a = A / 2 + G, b = B / 2 + o, ex = R.kind === 'hip' ? A / 2 + o : a, r = A / 2 - e + (e ? 0 : G);
  add(quads([-ex, low, b], [ex, low, b], [r, top, 0], [-r, top, 0]), R.layer, { tint: paint }); add(quads([ex, low, -b], [-ex, low, -b], [-r, top, 0], [r, top, 0]), R.layer, { tint: paint });
  if (R.kind === 'hip') { add(quads([ex, low, b], [ex, low, -b], [r, top, 0], [r, top, 0]), R.layer, { tint: paint }); add(quads([-ex, low, -b], [-ex, low, b], [-r, top, 0], [-r, top, 0]), R.layer, { tint: paint }); }
  else for (const g of [-1, 1]) { const m = { p: [], n: [], uv: [], i: [] }, X = g * A / 2; face(m, g > 0 ? [[X, y, B / 2], [X, y, -B / 2], [X, top, 0]] : [[X, y, -B / 2], [X, y, B / 2], [X, top, 0]]); add(m, look.wall.layer, { tint: look.wall.tint }); }
  if (q === 2) return top;
  // Its underside at the eaves, a gutter, a ridge.
  for (const g of [-1, 1]) { const m = { p: [], n: [], uv: [], i: [] }, c = [[-ex, low - .04, g * b], [ex, low - .04, g * b], [ex, y, g * (B / 2 - .02)], [-ex, y, g * (B / 2 - .02)]]; face(m, g > 0 ? c.slice().reverse() : c); add(m, look.trim.layer, { tint: mul(look.trim.tint, [.6, .6, .6]) }); if (!q) add(put(box(ex * 2, .1, .11), { at: [0, low - .07, g * (b + .03)] }), 'iron', { tint: [.5, .52, .52] }); }
  if (!q) add(put(box(r * 2, .1, .2, .03), { at: [0, top - .05, 0] }), R.layer, { tint: mul(R.tint, [.8, .75, .72]) });
  return top;
}
export function chimney(s, { x, z, w = 1.1, d = .55, y0, y1, pots = 3, tint = [.7, .55, .5], layer = 'brick' }, q = 0) {
  s.add(box(w, y1 - y0, d), layer, { at: [x, y0, z], tint: (px, py) => mul(tint, Array(3).fill(1 - .5 * smooth(y1 - 1.2, y1, py))) }); if (q === 2) return;
  s.add(box(w + .12, .14, d + .12, .02), layer, { at: [x, y1 - .22, z], tint: mul(tint, [.7, .7, .7]) });
  if (!q) for (let i = 0; i < pots; i++) s.add(cylinder(.11, .38, 8, { top: .09 }), 'brick', { at: [x + (i - (pots - 1) / 2) * (w / pots), y1, z], tint: [.75, .45, .35] });
}

/* ---------------------------------------------------------------- a whole shell */
export function shell(plan, own = {}) {
  const look = lookOf(own), h = plan.h ?? 2.6, storeys = plan.storeys ?? 2, top = plan.eaves ?? h * storeys, r = rng(look.seed * 77 + 5);
  return [0, 1, 2].map(q => {
    const s = new Shape();
    plan.out.forEach((w, i) => {
      const [axis, at, a, b, t, holes = []] = w, side = Math.sign(at) || 1, up = (plan.up || []).filter(u => u[0] === i).map(u => [u[1], u[2], u[3], u[4], 'pane']), all = [...holes, ...up];
      const wall = asList(look.walls ? look.walls[i] || look.wall : look.wall)[0], paint = wall.paint || weathered(wall.tint, { h: top, seed: look.seed + i });
      s.add(skin(axis, at, a, b, 0, top, side, t / 2, all, q === 0 ? 1.4 : 9), wall.layer, { tint: q === 2 ? mul(wall.tint, [.86, .86, .86]) : paint });
      if (q === 0) { const f = look.foot; if (f) for (const [u0, u1] of between(a, b, holes.filter(o => o[2] < f.h))) s.add(put(box(u1 - u0, f.h, .04), {}), f.layer, { ...onWall(axis, at, (u0 + u1) / 2, 0, side, t / 2 + .02), tint: f.tint }); }
      for (const o of all) if (o[4] === 'door' || o[4] === 'arch') doorway(s, { ...look, wall }, axis, at, side, t, o, q); else window3(s, { ...look, wall }, axis, at, side, t, o, q, r);
    });
    const ridge = roof(s, look, { w: plan.w, d: plan.d, y: top, ...(plan.roofBox || {}) }, q);
    for (const c of look.chimneys) chimney(s, { y0: top + (c.sunk ?? 0), y1: ridge + (c.h ?? .9), ...c }, q);
    return s;
  });
}
// The pieces of [a, b] left between the holes.
export function between(a, b, holes) { const out = []; let u = a; for (const [m, w] of holes.slice().sort((p, q) => p[0] - q[0])) { if (m - w / 2 > u + .02) out.push([u, m - w / 2]); u = m + w / 2; } if (b > u + .02) out.push([u, b]); return out; }

/* ---------------------------------------------------------------- the rooms */
export function rooms(plan, own = {}, furnish = null) {
  const look = lookOf(own), h = plan.h ?? 2.6, linings = asList(look.lining); let n = 0;
  return [0, 1, 2].map(q => {
    const s = new Shape(); n = 0; const cell = q ? 9 : 1.3, X = plan.w / 2 - .02, Z = plan.d / 2 - .02;
    const paper = (tint, i) => (x, y, z) => { const k = 1 - .35 * smooth(h - .7, h, y + fbm(x, y, z, 3 + i, 2) * .4) - .3 * (1 - smooth(0, .6, y)); return [tint[0] * k, tint[1] * k, tint[2] * k * .97]; };
    const line = (axis, at, a, b, t, holes, side) => { const L = linings[n++ % linings.length]; s.add(skin(axis, at, a, b, 0, h, side, t / 2, holes, cell), L.layer, { tint: q === 2 ? mul(L.tint, [.8, .8, .8]) : L.paint || paper(L.tint, n) }); if (q === 0 && look.skirting) for (const [u0, u1] of between(a, b, holes.filter(o => o[2] < .1))) s.add(box(u1 - u0, .13, .02), look.skirting.layer, { ...onWall(axis, at, (u0 + u1) / 2, 0, side, t / 2 + .01), tint: look.skirting.tint }); };
    for (const [axis, at, a, b, t, holes = []] of plan.out) {
      const side = -Math.sign(at) || 1, e = t; line(axis, at, a + (axis === 'x' ? 0 : 0), b, t, holes.filter(o => o[4] !== 'boards' || true), side);
      for (const o of holes) { if (q === 2) { if (o[4] !== 'door' && o[4] !== 'arch' && o[4] !== 'open' && o[4] !== 'broken') s.add(pane(o[1], o[3] - o[2]), look.glass.layer, { ...onWall(axis, at, o[0], o[2], side, 0), tint: [.4, .45, .5] }); continue; }
        if (o[4] === 'door' || o[4] === 'arch') continue; s.add(reveal(axis, at, o, side > 0 ? -.02 : -e / 2, side > 0 ? e / 2 : .02), look.trim.layer, { tint: look.trim.tint });
        if (o[4] === 'pane') s.add(pane(o[1], o[3] - o[2]), look.glass.layer, { ...onWall(axis, at, o[0], o[2], side, -.03), tint: [.7, .8, .9] }); if (o[4] === 'boards') s.add(pane(o[1], o[3] - o[2]), look.boards.layer, { ...onWall(axis, at, o[0], o[2], side, -.03), tint: mul(look.boards.tint, [.5, .5, .5]) }); }
    }
    for (const [axis, at, a, b, t, holes = []] of plan.in || []) { line(axis, at, a, b, t, holes, 1); line(axis, at, a, b, t, holes, -1); for (const o of holes) { s.add(reveal(axis, at, o, -t / 2 - (q ? 0 : .02), t / 2 + (q ? 0 : .02)), look.trim.layer, { tint: look.trim.tint }); if (!q) for (const e of [-1, 1]) for (const [bw, bh, u, y] of [[.07, o[3] - o[2] + .07, o[0] - o[1] / 2 - .03, o[2]], [.07, o[3] - o[2] + .07, o[0] + o[1] / 2 + .03, o[2]], [o[1] + .13, .07, o[0], o[3]]]) s.add(box(bw, bh, .02), look.trim.layer, { ...onWall(axis, at, u, y, e, t / 2 + .01), tint: look.trim.tint }); }
      for (const u of [a, b]) s.add(put(pane(t, h), {}), linings[0].layer, { at: axis === 'x' ? [u, 0, at] : [at, 0, u], rot: [0, axis === 'x' ? (u === a ? -1 : 1) * Math.PI / 2 : u === a ? Math.PI : 0, 0], tint: linings[0].tint }); }
    const flat = (y, up, L, c) => { const m = { p: [], n: [], uv: [], i: [] }, nx = q ? 1 : Math.ceil(X * 2 / 1.4), nz = q ? 1 : Math.ceil(Z * 2 / 1.4); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const x0 = -X + X * 2 * i / nx, x1 = -X + X * 2 * (i + 1) / nx, z0 = -Z + Z * 2 * j / nz, z1 = -Z + Z * 2 * (j + 1) / nz, f = [[x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0]]; face(m, up ? f : f.reverse(), [0, 0, 1]); } s.add(m, L.layer, { tint: c }); };
    const F = look.floor, C = look.ceiling; if (plan.floor !== false) { flat(.03, true, F, (x, y, z) => mul(F.tint, Array(3).fill(.85 + fbm(x * .9, 0, z * .9, 5, 2) * .3))); flat(h, false, C, (x, y, z) => mul(C.tint, Array(3).fill(.9 + fbm(x * .7, 3, z * .7, 8, 3) * .5))); }
    if (furnish) furnish(s, plan, q); return s;
  });
}

// What glows in the windows: blinds and curtains, some drawn, some with a gap one can see the room through, some with
// somebody standing behind them (stands: the chance of one). which(i, hole, upstairs) -> true to light that window.
export function lit(plan, own = {}, { which = null, tint = [1, .62, .26], stands = .12, seed = 1 } = {}) {
  const look = lookOf(own), s = new Shape(), r = rng(seed * 31 + 7); let i = 0;
  const one = ([axis, at, , , t], o, up) => {
    const side = Math.sign(at) || 1, [mid, w, sill, head, kind] = o, H = head - sill, on = (u, y, d) => onWall(axis, at, mid + u, y, side, d), k = i++; if (kind === 'door' || kind === 'arch' || kind === 'boards') return;
    if (which ? !which(k, o, up) : up && r() < .45) return; const c = tint.map(v => v * (.8 + r() * .4)), deep = t / 2 - .115, glow = (x, y) => .55 + .45 * smooth(0, 1, (y - sill) / H);
    const cloth = (u0, u1, y0, y1) => s.add(pane(u1 - u0, y1 - y0), 'carpet', { ...on((u0 + u1) / 2, y0, deep), tint: c, glow });
    if (kind === 'open' || kind === 'broken') { const g = w * (.14 + r() * .1); cloth(-w / 2 + .03, -w / 2 + g, sill, head); cloth(w / 2 - g, w / 2 - .03, sill, head); cloth(-w / 2 + g, w / 2 - g, head - H * .13, head); return; }
    const down = r() < .4 ? sill + H * (.2 + r() * .3) : sill + .03; cloth(-w / 2 + .05, w / 2 - .05, down, head - .04); if (down > sill + .1) s.add(pane(w - .1, down - sill), 'paper', { ...on(0, sill, deep), tint: c.map(v => v * .5), glow: .35 });
    if (r() < stands) { const u = (r() - .5) * w * .4, f = .3; s.add(extrude([[-.21, 0], [.21, 0], [.23, .55], [.12, .66], [.1, .7], [.115, .84], [.06, .94], [-.06, .94], [-.115, .84], [-.1, .7], [-.12, .66], [-.23, .55]].map(([a, b]) => [a, b * Math.min(1, H / .98)]), .01), 'glass', { ...on(u, sill + .03, deep + .012), tint: [.2, .2, .2] }); }
  };
  plan.out.forEach((w, n) => { for (const o of w[5] || []) one(w, o, false); for (const u of plan.up || []) if (u[0] === n) one(w, [u[1], u[2], u[3], u[4], 'pane'], true); });
  return [s, s, s];
}
export function leafShape({ w = .9, h = 2.05, t = .045, layer = 'paint', tint = [.3, .12, .1], panels = 2, glass = 0, knob = true } = {}) {
  const s = new Shape(); s.add(box(w - .02, h, t, .004), layer, { at: [w / 2, 0, 0], tint: (x, y) => mul(tint, Array(3).fill(.75 + .25 * smooth(0, .5, y))) });
  for (const e of [-1, 1]) for (let i = 0; i < panels; i++) { const y0 = .16 + i * (h - .2) / panels, ph = (h - .2) / panels - .14, g = i >= panels - glass; s.add(box(w - .26, ph, .012, .004), g ? 'glass' : layer, { at: [w / 2, y0, e * (t / 2 + .003)], tint: g ? [1.2, 1.2, 1.2] : mul(tint, [.7, .7, .7]) }); }
  if (knob) for (const e of [-1, 1]) s.add(lathe([[0, 0], [.03, .005], [.034, .03], [0, .05]], 8), 'iron', { at: [w - .09, 1, e * t / 2], rot: [e * Math.PI / 2, 0, 0], tint: [1.3, 1.1, .6] });
  return s;
}
export function done(list, { reach = 1.6, dark = .32, rays = 32, ground = true } = {}) { return (Array.isArray(list) ? list : [list]).map((s, i) => i === 2 ? s : s.shade({ rays: i ? 16 : rays, reach, dark, ground })); }
