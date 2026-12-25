// The Folded Town: the workshop for its houses. It cuts a shell and its rooms out of a plan (public/town/plans.js), so that
// walls, windows and doorways are where the rules have them; what makes one house unlike another is the look, and whatever
// the builder adds to the Shapes it gets back. Tools of the shapes themselves: scripts/plain/kit.mjs.
//
//   shell(plan, look) -> [lod0, lod1, lod2]      Shapes, not yet shaded: add to them, then done([..])
//   rooms(plan, look, furnish) -> [lod0, lod1, lod2]      linings, floor, ceiling, skirting, stairs; furnish(shape, plan, level)
//   lit(plan, look) -> [near, near, far]          what glows in the windows
//   leafShape(look) -> Shape                     a door's leaf, from its hinge along +x
//   done(list) -> list                           bakes the shade (shell: from outside; rooms: soft)
// look: { wall, foot, lining, trim, roof, ... }: { layer, tint } each, or a function of what is in LOOK below.
//
// Rooms of their own look: plan.zones = [[id, x0, z0, x1, z1], ...] cuts the floor plan along the middles of its walls into
// rooms, and look.papers = { id: { lining, dado: { h, layer, tint }, floor, ceiling, skirting } } dresses each of them.
// A wall that is not the outermost (a wing's, a porch's) says which side is out: its seventh entry, { side: 1 | -1, top }.
// What a real house has beside its walls, added to a level of its shell (q: the level, last word of each):
//   downpipe  aerial  band (a course of stone along a wall)  bay, bayInside  doorstep  hoodOver (a door)  rail (any moulding)
//   plank (a board lying flat, cut out of one plank of the picture)  turned (any picture, a quarter round)
// No window or door is parted by a bar both ways: nothing in this game may look like a cross. Bars run one way only.
import { createRequire } from 'node:module';
import path from 'node:path';
import { Shape, box, put, face, extrude, tube, cylinder, lathe, normals, split, rng, clamp, lerp, fbm, smooth } from '../plain/kit.mjs';
import { REPO } from '../plain/tools.mjs';
const require = createRequire(import.meta.url);
export const Town = () => { const P = require(path.join(REPO, 'public/town/map.js')); if (!P.HOUSES) { require(path.join(REPO, 'public/town/plans.js')); } return P; };

export const LOOK = {
  wall: { layer: 'brick', tint: [.8, .62, .55] },            // outside
  foot: { layer: 'concrete', tint: [.5, .5, .5], h: .35 },     // the damp course
  lining: { layer: 'paper', tint: [.62, .55, .42] },          // rooms (a list: one a room wall in turn)
  // (a ceiling: distemper gone brown, which the linen shows best; scale: how large its picture lies, 1 its own size)
  ceiling: { layer: 'cloth', scale: .75, tint: [.98, .95, .88] }, floor: { layer: 'planks', tint: [.55, .42, .3] }, skirting: { layer: 'paint', tint: [.5, .42, .32] },
  trim: { layer: 'paint', tint: [.62, .6, .55] },             // frames, sills, fascia
  sill: { layer: 'stone', tint: [.62, .6, .56] }, glass: { layer: 'glass', tint: [.8, .9, 1] }, boards: { layer: 'planks', tint: [.55, .47, .38] },
  roof: { layer: 'slate', tint: [.62, .64, .68], kind: 'gable', pitch: .75, over: .3 },   // gable (ridge along x), front (along z), hip, flat; and: sag (metres the ridge hangs), coping ([places along it] of party walls that stand up through it), gable (metres past the wall)
  chimneys: [],                                              // [{ x, z, w, d, h (over the ridge), pots }]
  bars: 1,                                                   // bars in a window, all upright (or all level: bars: -2)
  sash: false,                                               // true: an upper sash and a lower one set back, a rail where they meet (then no bars)
  lintel: null,                                              // { layer, tint, h, kind }: 'stone' (default), 'bricks' (a course stood on end), 'wedge' (cut stone, wider at its top)
  crisp: false,                                              // sills without a rounded edge: a fifth of their triangles
  deep: .1,                                                  // how far back in its wall a window stands (metres from the outer face)
  papers: null,                                              // what each of the plan's zones wears (see above)
  core: [.2, .17, .13],                                      // the dark one sees through a door from too far off for its rooms to be drawn
  seed: 1
};
const lookOf = l => ({ ...LOOK, ...l, roof: { ...LOOK.roof, ...(l && l.roof) } });
const mul = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]], times = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const asList = v => Array.isArray(v) ? v : [v];
const blank = () => ({ p: [], n: [], uv: [], i: [] });
const SHUT = { pane: 1, boards: 1 }, WAY = { door: 1, arch: 1 };
const outward = w => w[6]?.side ?? (Math.sign(w[1]) || 1);

/* ---------------------------------------------------------------- small pieces */
export const pane = (w, h) => face(blank(), [[-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, h, 0], [-w / 2, h, 0]]);
// A bar or board on a wall: a box that spends nothing on the face nobody sees (back: it does).
export function slat(w, h, d, back = false) {
  const m = blank(), x = w / 2, z = d / 2;
  face(m, [[-x, 0, z], [x, 0, z], [x, h, z], [-x, h, z]]); if (back) face(m, [[x, 0, -z], [-x, 0, -z], [-x, h, -z], [x, h, -z]]);
  face(m, [[x, 0, z], [x, 0, -z], [x, h, -z], [x, h, z]]); face(m, [[-x, 0, -z], [-x, 0, z], [-x, h, z], [-x, h, -z]]);
  face(m, [[-x, h, z], [x, h, z], [x, h, -z], [-x, h, -z]]); face(m, [[-x, 0, -z], [x, 0, -z], [x, 0, z], [-x, 0, z]]); return m;
}
// A frame round an opening w x h, f wide and d deep: its front, and what one sees of it inside the opening.
export function framed(w, h, f, d, back = false) {
  const m = blank(), x = w / 2, a = x - f, z = d / 2, O = [[-x, 0], [x, 0], [x, h], [-x, h]], I = [[-a, f], [a, f], [a, h - f], [-a, h - f]];
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, [o0, o1, i0, i1] = [O[k], O[j], I[k], I[j]]; face(m, [[...o0, z], [...o1, z], [...i1, z], [...i0, z]], [0, 1, 0]); face(m, [[...i0, z], [...i1, z], [...i1, -z], [...i0, -z]]); if (back) face(m, [[...o1, -z], [...o0, -z], [...i0, -z], [...i1, -z]], [0, 1, 0]); }
  return m;
}
// The same picture turned a quarter: bricks stood on end, boards laid flat.
export const turned = m => ({ ...m, uv: m.uv.map((v, i) => i % 2 ? m.uv[i - 1] : m.uv[i + 1]) });
// One board lying along x (a slat or a box), cut out of a single plank of the picture: its seams run across a board otherwise.
const BOARD = 2 / 14;                    // (metres: fourteen boards a repeat, see planks in surfaces.mjs)
export function plank(m, k = 0) {
  let h = 0; for (let i = 1; i < m.p.length; i += 3) h = Math.max(h, m.p[i]); const n = Math.floor(Math.abs(k * 97)) % 14, a = n * BOARD + .007, b = (n + 1) * BOARD - .007;
  return { ...m, uv: m.uv.map((v, i) => i % 2 ? m.p[(i >> 1) * 3] + k * 7 : a + (b - a) * (m.p[(i >> 1) * 3 + 1] / h + m.p[(i >> 1) * 3 + 2]) / (1 + .04)) };
}
// A moulding along x: a profile [[z, y], ...] from its back over the top to its front, drawn from x0 to x1 in n pieces. bend(x) -> metres lower there.
export function rail(profile, x0, x1, n = 1, bend = null) {
  const m = blank(), b = bend || (() => 0);
  for (let i = 0; i < n; i++) for (let k = 0; k + 1 < profile.length; k++) { const a = lerp(x0, x1, i / n), c = lerp(x0, x1, (i + 1) / n), [z0, y0] = profile[k], [z1, y1] = profile[k + 1]; face(m, [[a, y0 - b(a), z0], [a, y1 - b(a), z1], [c, y1 - b(c), z1], [c, y0 - b(c), z0]], Math.abs(y1 - y0) > Math.abs(z1 - z0) ? [0, 1, 0] : [0, 0, -1]); }
  return m;
}

/* ---------------------------------------------------------------- walls */
// The skin of a wall on one side, cut round its holes. The wall runs along `axis` at `at`, from a to b, from y0 to y1; side
// +1: the face that looks to the larger x or z. off: metres from its middle line. cell: the longest edge (for paint and shade).
// cuts: { u: [...], y: [...] }: more lines to cut it along, where its paint changes quickly.
// A cell below 0: floor by floor, each cut only by its own windows, not every wall by all of them (a third of the triangles);
// what lies between two floors is sewn to both, corner to corner, so that nothing shows through.
export function skin(axis, at, a, b, y0, y1, side, off, holes = [], cell = 1.5, cuts = {}) {
  if (cell < 0) {
    const m = blank(), rows = [], flip = (axis === 'x') !== (side > 0), W = at + side * off, tri = (p, q, r) => flip ? m.i.push(p, r, q) : m.i.push(p, q, r);
    const cols = l => { const v = [...new Set([a, b, ...l.flatMap(h => [h[0] - h[1] / 2, h[0] + h[1] / 2]).filter(q => q > a + .01 && q < b - .01)].map(q => +q.toFixed(4)))].sort((p, q) => p - q), o = [v[0]]; for (let k = 1; k < v.length; k++) { const n = Math.max(1, Math.ceil((v[k] - v[k - 1]) / -cell)); for (let c = 1; c <= n; c++) o.push(v[k - 1] + (v[k] - v[k - 1]) * c / n); } return o; };
    const line = (us, y) => { const k = m.p.length / 3; for (const u of us) { if (axis === 'x') { m.p.push(u, y, W); m.n.push(0, 0, side); } else { m.p.push(W, y, u); m.n.push(side, 0, 0); } m.uv.push((axis === 'x') === (side > 0) ? u : -u, y); } return k; };
    const sew = (p, q, U, V) => { const k = line(U, p), g = line(V, q); for (let i = 0, j = 0; i < U.length - 1 || j < V.length - 1;) if (j === V.length - 1 || i < U.length - 1 && U[i + 1] <= V[j + 1]) { tri(k + i, k + i + 1, g + j); i++; } else { tri(k + i, g + j + 1, g + j); j++; } };
    for (const o of holes.filter(h => h[0] + h[1] / 2 > a && h[0] - h[1] / 2 < b).sort((p, q) => p[2] - q[2])) { const w = rows[rows.length - 1], q = Math.min(o[3], y1), p = Math.max(o[2], y0); if (q <= p) continue; if (w && p < w[1] + .05) { w[1] = Math.max(w[1], q); w[2].push(o); } else rows.push([p, q, [o]]); }
    let y = y0, U = cols([]); for (const [p, q, l] of rows) { const V = cols(l); if (p > y + .01) sew(y, p, U, V); const g = skin(axis, at, a, b, p > y + .01 ? p : y, q, side, off, l, -cell), k = m.p.length / 3; for (const f of ['p', 'n', 'uv']) for (const v of g[f]) m[f].push(v); for (const v of g.i) m.i.push(v + k); y = q; U = V; }
    if (y < y1 - .01) sew(y, y1, U, cols([])); return m;
  }
  const m = blank(), cut = (lo, hi, list) => { const v = [...new Set([lo, hi, ...list.filter(q => q > lo + .01 && q < hi - .01)].map(q => +q.toFixed(4)))].sort((p, q) => p - q), o = [v[0]]; for (let k = 1; k < v.length; k++) { const n = Math.max(1, Math.ceil((v[k] - v[k - 1]) / cell)); for (let j = 1; j <= n; j++) o.push(v[k - 1] + (v[k] - v[k - 1]) * j / n); } return o; };
  const us = cut(a, b, [...holes.flatMap(h => [h[0] - h[1] / 2, h[0] + h[1] / 2]), ...(cuts.u || [])]), vs = cut(y0, y1, [...holes.flatMap(h => [h[2], h[3]]), ...(cuts.y || [])]), W = at + side * off, id = new Map();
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
  const m = blank(), u0 = mid - w / 2, u1 = mid + w / 2, P = (u, y, o) => axis === 'x' ? [u, y, at + o] : [at + o, y, u], flip = axis === 'z';
  const quad = (a, b, c, d) => face(m, flip ? [d, c, b, a] : [a, b, c, d]);
  quad(P(u0, sill, w1), P(u0, sill, w0), P(u0, head, w0), P(u0, head, w1)); quad(P(u1, sill, w0), P(u1, sill, w1), P(u1, head, w1), P(u1, head, w0));
  quad(P(u0, head, w0), P(u1, head, w0), P(u1, head, w1), P(u0, head, w1)); if (floor && sill > .02) quad(P(u0, sill, w1), P(u1, sill, w1), P(u1, sill, w0), P(u0, sill, w0));
  return m;
}
// A place on a wall as { at, rot }: u along it, y up, o metres out of its middle line toward `side`; +z of a mesh put there looks out.
export const onWall = (axis, at, u, y, side, o) => axis === 'x' ? { at: [u, y, at + side * o], rot: [0, side > 0 ? 0 : Math.PI, 0] } : { at: [at + side * o, y, u], rot: [0, side * Math.PI / 2, 0] };

// Rain, soot and damp, by where on a wall a point is: use it as a tint. holes (with the wall's axis): water has run from their
// sills for eighty years and left the wall under them dark; soot sits over their heads.
export const weathered = (tint, { h = 5.5, seed = 1, foot = .55, soot = .3, holes = [], axis = null, streaks = .42 } = {}) => {
  const runs = axis ? holes.filter(o => o[2] > .3) : [];
  return (x, y, z) => {
    const n = fbm(x * .5 + z * .37, y * .35, z * .5 - x * .21, seed, 3), streak = fbm((x + z) * 2.6, y * .12, seed * 3.1, seed + 4, 2), damp = 1 - smooth(0, .9, y + n * .5);
    let k = 1 - foot * damp * .6 - soot * smooth(h * .55, h, y) * (.5 + .5 * streak); k *= 1 + n * .16 + streak * .08;
    if (runs.length) { const u = axis === 'x' ? x : z; let d = 0; for (const [m, w, sill] of runs) { const e = Math.abs(u - m), f = sill - .03 - y; if (f < -.06 || f > 1.9 || e > w / 2 + .3) continue; d = Math.max(d, (1 - smooth(.3, 1.9, f)) * (.35 + .65 * smooth(w * .2, w / 2, e)) * (1 - smooth(w / 2 + .06, w / 2 + .3, e))); } k *= 1 - streaks * d; }
    return [tint[0] * k * (1 - .12 * damp), tint[1] * k * (1 + .04 * damp), tint[2] * k * (1 + .03 * n - .08 * damp)];
  };
};
// Where such a wall must be cut so that its streaks show: beside every sill, and a little under it.
const streakCuts = holes => { const l = holes.filter(o => o[2] > .3); return { u: l.flatMap(([m, w]) => [m - w / 2 - .26, m + w / 2 + .26]), y: l.flatMap(o => [o[2] - .06, o[2] - .75]) }; };

/* ---------------------------------------------------------------- windows and doorways, from outside */
// A window's wood: frame, sashes or bars (one way only), and its glass. on(u, y, o): places from the frame's own middle, o out of it.
function casement(s, look, on, w, y0, H, { back = false, glass = true, tint = null } = {}) {
  const T = look.trim, G = look.glass, f = .055, bar = (bw, bh, u, y, o = 0, d = .05) => s.add(slat(bw, bh, d, back), T.layer, { ...on(u, y, o), tint: T.tint }), sash = look.sash && H > .8, L = { tint: tint || G.tint };
  s.add(framed(w, H, f, .05, back), T.layer, { ...on(0, y0, 0), tint: T.tint });
  if (sash) { const m = y0 + H * .52; bar(w - f * 2, .055, 0, m - .03, -.012, .075); bar(w - f * 2, .05, 0, y0 + f, -.035, .04); if (glass) { s.add(pane(w - .06, y0 + H - m), G.layer, { ...on(0, m, 0), ...L }); s.add(pane(w - .06, m - y0), G.layer, { ...on(0, y0, -.04), ...L }); } return; }
  const n = H > .6 || look.bars < 0 ? look.bars : 0; if (n > 0) for (let i = 1; i <= n; i++) bar(.035, H - f * 2, -w / 2 + w * i / (n + 1), y0 + f, 0, .04); else for (let i = 1; i <= -n; i++) bar(w - f * 2, .04, 0, y0 + H * i / (1 - n), 0, .045);
  if (glass) s.add(pane(w - .04, H - .04), G.layer, { ...on(0, y0 + .02, -.02), ...L });
}
const shards = (s, look, on, w, y0, H, r) => { for (let i = 0; i < 7; i++) { const u = (r() - .5) * (w - .15), up = r() < .55, l = .1 + r() * .3, g = [[-.09 - r() * .06, 0, 0], [.08 + r() * .08, 0, 0]], p = [(r() - .5) * .1, up ? l : -l, 0], f = up ? [g[0], g[1], p] : [g[1], g[0], p]; for (const m of [face(blank(), f), face(blank(), f.slice().reverse())]) s.add(m, look.glass.layer, { ...on(u, up ? y0 + .05 : y0 + H - .05, 0), tint: [2, 2.1, 2.2] }); } };
function lintel(s, look, on, w, head, t, q) {
  const N = look.lintel, h = N.h ?? (N.kind === 'bricks' ? .215 : .2), at = { ...on(0, head, t / 2 + (N.kind === 'bricks' ? .004 : .012)), tint: N.tint };
  if (N.kind === 'bricks') s.add(turned(slat(w + .22, h, .03)), N.layer, at); else if (N.kind === 'wedge' && q === 0) { s.add(extrude([[-w / 2 - .06, 0], [w / 2 + .06, 0], [w / 2 + .2, h], [-w / 2 - .2, h]], .06), N.layer, at); s.add(extrude([[-.08, -.02], [.08, -.02], [.12, h + .05], [-.12, h + .05]], .1), N.layer, at); } else s.add(slat(w + .3, h, .05), N.layer, at);
}
// side: +1 when the outside is toward larger x or z.
function window3(s, look, axis, at, side, t, hole, q, r) {
  if (hole[5]) look = { ...look, ...hole[5] };
  const [mid, w, sill, head, kind] = hole, H = head - sill, deep = t / 2 - (look.deep || .1), T = look.trim, G = look.glass, on = (u, y, o) => onWall(axis, at, mid + u, y, side, o), frame = (u, y, o) => on(u, y, deep + o);
  const open = kind === 'open' || kind === 'broken';
  if (look.bare) { if (q < 2) s.add(reveal(axis, at, hole, -t / 2, t / 2, false), look.trim.layer, { tint: times(look.trim.tint, .8) }); return; }          // (only the opening: a bay stands before it)
  if (q === 2) { s.add(pane(w + .16, H + .16), G.layer, { ...on(0, sill - .08, deep - .02), tint: G.tint }); return; }
  if (look.lintel) lintel(s, look, on, w, head, t, q);
  s.add(q ? slat(w + .16, .07, .1) : (look.crisp ? slat : box)(w + .16, .07, .16, look.crisp ? false : .012), look.sill.layer, { ...on(0, sill - .06, t / 2 + .03), tint: look.sill.tint });
  s.add(reveal(axis, at, hole, side > 0 ? deep - .05 : -t / 2, side > 0 ? t / 2 : -deep + .05), look.wall.layer, { tint: times(look.wall.tint, .8) });
  if (kind === 'boards') {
    const n = Math.max(3, Math.round(H / .22)), B = look.boards, turn = on(0, 0, 0).rot[1];
    if (q) s.add(pane(w + .1, H + .06), B.layer, { ...on(0, sill - .02, t / 2 + .03), tint: times(B.tint, .8) });
    else for (let i = 0; i < n; i++) { const d = .75 + r() * .5; s.add(plank(slat(w + .14 + r() * .2, H / n - (r() < .2 ? .06 : .022), .028, true), d), B.layer, { at: on((r() - .5) * .06, sill + i * H / n, t / 2 + .022 + (i % 2) * .012).at, rot: [0, turn, (r() - .5) * .07], tint: times(B.tint, d) }); }
    s.add(pane(w, H), G.layer, { ...on(0, sill, deep - .02), tint: [.3, .3, .3] }); return;
  }
  // (from afar: the white of the frame round dark glass, in six triangles)
  if (q) { const f = .06, m = H * .5; if (!open) s.add(pane(w, H), T.layer, { ...frame(0, sill, -.03), tint: times(T.tint, .85) }); else { for (const e of [-1, 1]) s.add(pane(f, H), T.layer, { ...frame(e * (w - f) / 2, sill, 0), tint: T.tint }); s.add(pane(w, f), T.layer, { ...frame(0, head - f, 0), tint: T.tint }); } if (!open) { if (look.sash) { s.add(pane(w - f * 2, m - f * 1.5), G.layer, { ...frame(0, sill + f, -.01), tint: G.tint }); s.add(pane(w - f * 2, m - f * 1.5), G.layer, { ...frame(0, sill + m + f * .5, -.01), tint: G.tint }); } else s.add(pane(w - f * 2, H - f * 2), G.layer, { ...frame(0, sill + f, -.01), tint: G.tint }); } return; }
  casement(s, look, frame, w, sill, H, { back: open, glass: !open }); if (kind === 'broken') shards(s, look, frame, w, sill, H, r);
}
function doorway(s, look, axis, at, side, t, hole, q) {
  const [mid, w, , head, kind] = hole, T = look.door || look.trim, on = (u, y, o) => onWall(axis, at, mid + u, y, side, o);
  if (q === 2) { s.add(pane(w + .16, head + .08), T.layer, { ...on(0, 0, t / 2 - .12), tint: times(T.tint, .5) }); return; }
  s.add(reveal(axis, at, hole, -t / 2, t / 2), look.wall.layer, { tint: times(look.wall.tint, .75) });
  if (look.lintel && look.lintel.doors !== false) lintel(s, look, on, w, head, t, q);
  if (kind === 'door') { const F = look.frame || look.trim; for (const e of [-1, 1]) s.add(slat(.07, head, .12, true), F.layer, { ...on(e * (w / 2 - .035), 0, t / 2 - .08), tint: F.tint }); s.add(slat(w, .08, .12, true), F.layer, { ...on(0, head - .08, t / 2 - .08), tint: F.tint }); }
  s.add(q ? slat(w + .1, .045, t + .24) : (look.crisp ? slat : box)(w + .1, .045, t + .24, look.crisp ? false : .01), look.sill.layer, { ...on(0, 0, .06), tint: look.sill.tint });
}

/* ---------------------------------------------------------------- what hangs on a wall */
// The pipe that brings the gutter's water down: { x, z: where it stands, y0, y1, nx, nz: the way out of its wall }, a hopper at its
// head, collars, a shoe at its foot.
export function downpipe(s, { x, z, y0 = .06, y1, nx = 0, nz = 1, r = .036, tint = [.42, .42, .4], shoe = true, eave = .22 }, q = 0) {
  if (q === 2) return; const o = r + .035, X = x + nx * o, Z = z + nz * o, n = q ? 3 : 6, at = (d, y) => [x + nx * d, y, z + nz * d, r];
  const pts = [at(eave, y1), at(eave * .55 + o * .45, y1 - .14), [X, y1 - .3, Z, r], [X, y0 + .1, Z, r], ...(shoe ? [at(.17, y0)] : [])]; s.add(tube(q ? pts.slice(2, 4) : pts, n, { cap: !q }), 'iron', { tint });
  if (!q) for (let y = y1 - .75; y > y0 + .3; y -= 1.75) s.add(cylinder(r + .013, .06, 6), 'iron', { at: [X, y, Z], tint: times(tint, 1.15) });
}
// A television aerial of the seventies. (Its arm reaches one way only and its rods stand upright on it: no cross.)
export function aerial(s, { x, y, z, h = 1.7, yaw = .6, tilt = .06 }, q = 0) {
  if (q === 2) return; const c = Math.cos(yaw), n = -Math.sin(yaw), top = [x + tilt * h, y + h, z], n2 = q ? 3 : 4, T = { tint: [.62, .64, .66] };
  s.add(tube([[x, y, z, .017], [...top, .014]], n2, { cap: false }), 'iron', T); s.add(tube([[...top, .011], [top[0] + c * .85, top[1] + .02, top[2] + n * .85, .009]], n2, { cap: false }), 'iron', T);
  if (!q) for (let i = 0; i < 6; i++) { const d = .1 + i * .145, l = .3 - i * .024; s.add(tube([[top[0] + c * d, top[1], top[2] + n * d, .006], [top[0] + c * d, top[1] + l, top[2] + n * d, .005]], 3, { cap: false }), 'iron', T); }
}
// A course of stone, brick or paint along the plan's wall number i, standing `out` metres proud of it: from y, h metres high.
export function band(s, plan, i, { y, h = .16, out = .05, layer = 'stone', tint = [.62, .6, .56], from = null, to = null, stand = false }, q = 0) {
  const w = plan.out[i], [axis, at, a, b, t] = w, side = outward(w), u0 = from ?? a, u1 = to ?? b; if (q === 2 && h < .3) return;
  const m = slat(u1 - u0, h, out); s.add(stand ? turned(m) : m, layer, { ...onWall(axis, at, (u0 + u1) / 2, y, side, t / 2 + out / 2 - .002), tint });
}
// A doorstep worn hollow by three generations.
export function doorstep(s, { x, z, w = 1.15, d = .36, h = .14, tint = [.62, .6, .55], yaw = 0 }, q = 0) {
  if (q === 2) return; const m = q ? slat(w, h, d) : split(box(w, h, d, .02), .3);
  if (!q) for (let v = 0; v < m.p.length; v += 3) if (m.p[v + 1] > h * .6) m.p[v + 1] -= .025 * Math.max(0, 1 - (m.p[v] / (w * .36)) ** 2);
  s.add(q ? m : normals(m, 35), 'stone', { at: [x, 0, z], rot: [0, yaw, 0], tint: (px, py, pz) => times(tint, .85 + .25 * fbm(px * 3, 0, pz * 3, 3, 2)) });
}
// A hood over a door on two brackets: { x, z (the wall's face), y (its underside), w, out }; pitched: a little slate roof instead of a slab.
export function hoodOver(s, { x, z, y = 2.45, w = 1.5, out = .55, tint = [.6, .58, .54], layer = 'stone', pitched = false }, q = 0) {
  if (q === 2) return;
  if (pitched) { const g = .34; for (const e of [-1, 1]) { const f = [[e * (w / 2 + .06), y, z], [e * (w / 2 + .06), y, z + out], [0, y + g, z + out], [0, y + g, z]]; const m = blank(); face(m, e > 0 ? f.slice().reverse() : f, [0, 1, 0]); s.add(m, 'slate', { at: [x, 0, 0], tint: [.6, .6, .64] }); const u = blank(), d = f.map(p => [p[0], p[1] - .05, p[2]]); face(u, e > 0 ? d : d.slice().reverse(), [0, 1, 0]); s.add(u, 'paint', { at: [x, 0, 0], tint: times(tint, .5) }); } s.add(extrude([[-w / 2, 0], [w / 2, 0], [0, g - .03]], .05), 'paint', { at: [x, y, z + out - .05], tint }); }
  else { s.add(q ? slat(w, .1, out) : box(w, .1, out, .02), layer, { at: [x, y, z + out / 2], tint }); if (!q) s.add(slat(w - .16, .07, out - .1), layer, { at: [x, y - .07, z + out / 2 - .05], tint: times(tint, .85) }); }
  if (q) return; for (const e of [-1, 1]) s.add(extrude([[0, 0], [.09, .02], [out * .3, .16], [out * .72, .27], [out * .74, .36], [0, .36]], .09), layer, { at: [x + e * (w / 2 - .16), y - .36, z], rot: [0, -Math.PI / 2, 0], tint: times(tint, .95) });
}

/* ---------------------------------------------------------------- bay windows */
// A bay on the plan's wall number i, over a hole of kind 'open' as wide as the bay is inside: o { mid, w (at the wall), out, cant
// (how much narrower its front is on either side), sill, head, roof: metres it rises, top: for a second storey's bay }. Put
// baySolids(o, z) into the plan's `extra` with z the wall's outer face. bay() goes into the shell, bayInside() into the rooms.
const bayWalls = o => { const a = o.w / 2, c = o.cant ?? .5; return [[[-a, 0], [-a + c, o.out]], [[-a + c, o.out], [a - c, o.out]], [[a - c, o.out], [a, 0]]]; };
export const baySolids = (o, z) => bayWalls(o).map(([p, q]) => ({ x: o.mid + (p[0] + q[0]) / 2, z: z + (p[1] + q[1]) / 2 - .06, hx: Math.hypot(q[0] - p[0], q[1] - p[1]) / 2, hz: .08, yaw: -Math.atan2(q[1] - p[1], q[0] - p[0]), h: o.sill }));
export function bay(s, plan, i, own, o, q = 0) {
  const look = lookOf(own), w = plan.out[i], [axis, at, , , t] = w, side = outward(w), y0 = o.y0 ?? 0, { sill, head } = o, over = .1, rise = o.roof ?? .5, B = new Shape(), T = look.trim, S = look.sill, W = asList(look.wall)[0], glass = q === 2 || o.glass;
  for (const [p, r] of bayWalls(o)) {
    const l = Math.hypot(r[0] - p[0], r[1] - p[1]), a = { at: [(p[0] + r[0]) / 2, 0, (p[1] + r[1]) / 2], rot: [0, -Math.atan2(r[1] - p[1], r[0] - p[0]), 0] }, on = (u, y, d) => { const c = Math.cos(a.rot[1]), n = Math.sin(a.rot[1]); return { at: [a.at[0] + u * c + d * n, y, a.at[2] - u * n + d * c], rot: a.rot }; };
    const m = skin('x', 0, -l / 2, l / 2, y0, sill, 1, 0, [], q ? 9 : .6); s.add(put(m, { at: [0, 0, 0] }), W.layer, { ...place(on(0, 0, 0)), tint: q === 2 ? times(W.tint, .8) : weathered(W.tint, { h: 5, seed: look.seed + 3, soot: 0 }) });
    B.add(q ? slat(l + .12, .1, .12) : box(l + .12, .1, .16, .015), S.layer, { ...on(0, sill - .04, 0), tint: S.tint });
    B.add(slat(l + .1, .26, .1, true), T.layer, { ...on(0, head, -.02), tint: T.tint }); if (!q) B.add(slat(l + .2, .06, .2, true), T.layer, { ...on(0, head + .22, .03), tint: times(T.tint, 1.05) });
    if (glass) B.add(pane(l, head - sill), look.glass.layer, { ...on(0, sill, -.05), tint: look.glass.tint });
    if (q < 2) for (const e of [-1, 1]) B.add(slat(.1, head - sill, .1, true), T.layer, { ...on(e * (l / 2 - .04), sill, -.03), tint: T.tint });
    if (!q) { B.add(slat(l - .12, .05, .05, true), T.layer, { ...on(0, sill + .06, -.04), tint: T.tint }); const n = Math.round(l / .62) - 1; for (let k = 1; k <= n; k++) B.add(slat(.045, head - sill - .1, .05, true), T.layer, { ...on(-l / 2 + l * k / (n + 1), sill + .08, -.04), tint: T.tint }); }      // (uprights only: a rail across would make a cross of every corner post)
    // its roof: a slope from over this side up to the wall
    const f = 1 + over / o.out, P = v => [v[0] * (1 + over / (o.w / 2)), head + .27, v[1] * f], C = blank(), ra = o.w / 2 - (o.cant ?? .5) * .7, up = v => [Math.max(-ra, Math.min(ra, v[0])), head + .27 + rise, 0], c = [P(p), P(r), up(r), up(p)];
    face(C, c, [0, 1, 0]); B.add(C, look.roof.layer, { tint: times(look.roof.tint, .95) });
  }
  // the ceiling of it, seen from the street and from the sofa
  const L = blank(), a = o.w / 2, c = o.cant ?? .5; face(L, [[a, head + .02, 0], [a - c, head + .02, o.out], [-a + c, head + .02, o.out], [-a, head + .02, 0]].reverse()); B.add(normals(L, 10), 'render', { tint: [.5, .47, .4] });
  s.join(B, place({ at: [0, 0, 0], rot: [0, 0, 0] }));
  function place(p) { const e = onWall(axis, at, o.mid, 0, side, t / 2), c1 = Math.cos(e.rot[1]), n1 = Math.sin(e.rot[1]); return { at: [e.at[0] + p.at[0] * c1 + p.at[2] * n1, p.at[1], e.at[2] - p.at[0] * n1 + p.at[2] * c1], rot: [0, e.rot[1] + p.rot[1], 0] }; }
}
export function bayInside(s, plan, i, own, o, q = 0) {
  if (q === 2) return; const look = lookOf(own), w = plan.out[i], [axis, at, , , t] = w, side = outward(w), B = new Shape(), a = o.w / 2 - .02, c = o.cant ?? .5, M = blank(), N = blank();
  for (const [p, r] of bayWalls({ ...o, w: o.w - .16, out: o.out - .1 })) face(M, [[r[0], .03, r[1]], [p[0], .03, p[1]], [p[0], o.sill, p[1]], [r[0], o.sill, r[1]]]);
  face(N, [[-a, o.sill + .02, 0], [-a + c, o.sill + .02, o.out - .04], [a - c, o.sill + .02, o.out - .04], [a, o.sill + .02, 0]]); const F = blank(); face(F, [[-a, .03, -t], [-a, .03, 0], [-a + c, .03, o.out - .1], [a - c, .03, o.out - .1], [a, .03, 0], [a, .03, -t]]);
  B.add(M, look.trim.layer, { tint: times(look.trim.tint, .75) }); if (o.seat !== false) B.add(N, look.trim.layer, { tint: look.trim.tint }); B.add(F, look.floor.layer, { tint: look.floor.tint });
  const e = onWall(axis, at, o.mid, 0, side, t / 2); s.join(B, e);
}

/* ---------------------------------------------------------------- roofs */
// Over a w x d box whose walls end at y; ridge along x (gable), along z (front), hipped, or flat behind a parapet.
export function roof(s, look, { w, d, y, x = 0, z = 0 }, q = 0) {
  const R = look.roof, o = q === 2 ? .12 : R.over, along = R.kind === 'front', A = along ? d : w, B = along ? w : d, rise = B / 2 * R.pitch, add = (m, layer, opt) => s.add(m, layer, { ...opt, at: [x, 0, z], rot: [0, along ? Math.PI / 2 : 0, 0] });
  const n = q === 0 ? Math.ceil(A / 1.6) : 1, k = q === 0 ? Math.ceil(B / 3) : 1, sag = q === 0 ? R.sag || 0 : 0, hang = (u, v) => sag * Math.sin(Math.PI * clamp(u / A + .5)) * v;
  const quads = (P00, P10, P11, P01) => { const m = blank(), L = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const c = (u, v) => { const p = L(L(P00, P10, u), L(P01, P11, u), v); p[1] -= hang(p[0], v); return p; }; face(m, [c(i / n, j / k), c((i + 1) / n, j / k), c((i + 1) / n, (j + 1) / k), c(i / n, (j + 1) / k)], [0, 1, 0]); } return normals(m, 25); };
  const paint = R.paint || weathered(R.tint, { h: y + rise, seed: look.seed + 9, foot: 0, soot: .15 }), top = y + rise, e = R.kind === 'hip' ? Math.min(A / 2 - .4, B / 2) : 0, low = y - o * R.pitch, G = R.kind === 'hip' ? 0 : R.gable ?? .06;
  if (R.kind === 'flat') { const h = R.parapet ?? .6; for (const [bw, bd, bx, bz] of [[w, .22, 0, d / 2 - .11], [w, .22, 0, -d / 2 + .11], [.22, d - .44, w / 2 - .11, 0], [.22, d - .44, -w / 2 + .11, 0]]) { s.add(box(bw, h, bd), look.wall.layer, { at: [x + bx, y, z + bz], tint: look.wall.tint }); if (q < 2) s.add(slat(bw + .08, .07, bd + .08), look.sill.layer, { at: [x + bx, y + h, z + bz], tint: times(look.sill.tint, .9) }); } s.add(put(pane(w - .4, d - .4), { at: [0, 0, (d - .4) / 2], rot: [-Math.PI / 2, 0, 0] }), R.layer, { at: [x, y + .12, z], tint: R.tint }); return top; }
  const a = A / 2 + G, b = B / 2 + o, ex = R.kind === 'hip' ? A / 2 + o : a, r = A / 2 - e + (e ? 0 : G);
  add(quads([-ex, low, b], [ex, low, b], [r, top, 0], [-r, top, 0]), R.layer, { tint: paint }); add(quads([ex, low, -b], [-ex, low, -b], [-r, top, 0], [r, top, 0]), R.layer, { tint: paint });
  if (R.kind === 'hip') { add(quads([ex, low, b], [ex, low, -b], [r, top, 0], [r, top, 0]), R.layer, { tint: paint }); add(quads([-ex, low, -b], [-ex, low, b], [-r, top, 0], [-r, top, 0]), R.layer, { tint: paint }); }
  else for (const g of [-1, 1]) { const m = blank(), X = g * A / 2; face(m, g > 0 ? [[X, y, B / 2], [X, y, -B / 2], [X, top, 0]] : [[X, y, -B / 2], [X, y, B / 2], [X, top, 0]]); add(q ? m : split(m, 2.6), look.wall.layer, { tint: look.gables && look.gables[g] || look.wall.tint }); }
  // Party walls that stand up through the slates, with their coping: what divides a row's one long roof.
  for (const c of R.coping || []) for (const g of [-1, 1]) { const l = Math.hypot(B / 2 + o * .6, (B / 2 + o * .6) * R.pitch), t = Math.atan(R.pitch); add(put(slat(q === 2 ? .3 : .26, .2, l), { at: [c, y - o * .6 * R.pitch + (l / 2) * Math.sin(t) - .02, g * (B / 2 + o * .6 - (l / 2) * Math.cos(t))], rot: [g * t, 0, 0] }), look.sill.layer, { tint: times(look.sill.tint, .72) }); }
  if (q === 2) return top;
  // Its underside at the eaves, a gutter, a ridge.
  for (const g of [-1, 1]) { const m = blank(), c = [[-ex, low - .04, g * b], [ex, low - .04, g * b], [ex, y, g * (B / 2 - .02)], [-ex, y, g * (B / 2 - .02)]]; face(m, g > 0 ? c.slice().reverse() : c); add(m, look.trim.layer, { tint: times(look.trim.tint, .6) }); const f = blank(), v = [[-ex, low - .15, g * (b - .01)], [ex, low - .15, g * (b - .01)], [ex, low + .01, g * (b - .01)], [-ex, low + .01, g * (b - .01)]]; face(f, g > 0 ? v : v.slice().reverse()); add(f, look.trim.layer, { tint: times(look.trim.tint, .8) });
    if (!q && R.gutter !== false) { const h = .055, Z = b + h, arc = []; for (let i = 0; i <= 4; i++) { const u = Math.PI * i / 4; arc.push([Z - Math.cos(u) * h, low - .03 - Math.sin(u) * h]); } const m2 = rail(arc.slice().reverse(), -ex, ex), m3 = rail(arc, -ex, ex); for (const q2 of [m2, m3]) add(g > 0 ? q2 : put(q2, { rot: [0, Math.PI, 0] }), 'iron', { tint: q2 === m3 ? [.2, .21, .21] : [.5, .52, .52] }); } }
  if (!q) add(rail([[-.15, top - .1], [-.075, top + .035], [.075, top + .035], [.15, top - .1]], -r, r, n, X => hang(X, 1)), R.layer, { tint: mul(R.tint, [.8, .72, .68]) });
  return top;
}
// { x, z, w, d: its stack; y0, y1: from and to; pots, caps: how many wear a cowl }
export function chimney(s, { x, z, w = 1.1, d = .55, y0, y1, pots = 3, tint = [.7, .55, .5], layer = 'brick', seed = 3 }, q = 0) {
  const r = rng(Math.round(Math.abs(x) * 100) + seed * 131 + pots), sooty = (px, py) => times(tint, 1 - .55 * smooth(y1 - 1.3, y1, py));
  s.add(box(w, y1 - y0, d), layer, { at: [x, y0, z], tint: sooty }); if (q === 2) { if (pots) s.add(box(w >= d ? w * .7 : .16, .32, w >= d ? .16 : d * .7), layer, { at: [x, y1, z], tint: [.55, .36, .28] }); return; }
  s.add(slat(w + .12, .09, d + .12, true), layer, { at: [x, y1 - .3, z], tint: times(tint, .6) }); s.add(slat(w + .2, .16, d + .2, true), layer, { at: [x, y1 - .15, z], tint: times(tint, .5) });
  for (let i = 0; i < pots; i++) { const h = .34 + r() * .3, u = (i - (pots - 1) / 2) * (Math.max(w, d) / pots), X = w >= d ? x + u : x, Z = w >= d ? z : z + u, R = .1 + r() * .025, c = r() < .5 ? [.78, .46, .34] : [.72, .6, .44]; if (r() < .1) continue;
    if (q) { s.add(cylinder(R, h, 4, { caps: false }), 'brick', { at: [X, y1, Z], tint: c }); continue; }
    s.add(lathe([[R + .015, 0], [R * .86, h - .07], [R + .015, h - .05], [R + .015, h], [R * .62, h - .02]], 6), 'brick', { at: [X, y1, Z], tint: (px, py) => times(c, .9 - .4 * smooth(y1 + h - .2, y1 + h, py)) }); }
}

/* ---------------------------------------------------------------- a whole shell */
// A wall's ends as the outside sees them: run on to the outer face of the wall it meets, so that no corner stands open.
function ends(plan, w) { const [axis, at, a, b] = w; return [a, b].map(e => { for (const o of plan.out) if (o[0] !== axis && Math.abs(o[1] - e) < .4 && at > o[2] - .5 && at < o[3] + .5) { const f = o[1] + outward(o) * o[4] / 2; if (Math.abs(f) > Math.abs(e) && Math.sign(f) === Math.sign(e)) return f; } return e; }); }
export function shell(plan, own = {}) {
  const look = lookOf(own), h = plan.h ?? 2.6, storeys = plan.storeys ?? 2, top = plan.eaves ?? h * storeys, r = rng(look.seed * 77 + 5);
  return [0, 1, 2].map(q => {
    const s = new Shape(), gables = {}, C = look.core;
    plan.out.forEach((w, i) => {
      const [axis, at, , , t, holes = [], more = {}] = w, side = outward(w), [a, b] = ends(plan, w), high = (more.top ?? top) - (axis === 'x' && !more.top && look.roof.kind !== 'none' ? .04 : 0),      // (a wall under eaves ends a hand below the slates, or its edge shows through a roof that sags)
         up = (plan.up || []).filter(u => u[0] === i).map(u => [u[1], u[2], u[3], u[4], u[5] || 'pane', u[6]]), all = [...holes, ...up];
      const wall = asList(look.walls ? look.walls[i] || look.wall : look.wall)[0], paint = wall.paint || weathered(wall.tint, { h: high, seed: look.seed + i, holes: all, axis }); if (axis === 'z') gables[side] = paint;
      s.add(skin(axis, at, a, b, 0, high, side, t / 2, all, q === 0 ? plan.cell ?? 1.4 : plan.cell < 0 ? -9 : 9, q === 0 && !plan.cell ? streakCuts(all) : {}), wall.layer, { tint: q === 2 ? times(wall.tint, .82) : paint });
      if (q === 0) { const f = look.foot; if (f) for (const [u0, u1] of between(a, b, holes.filter(o => o[2] < f.h))) s.add(slat(u1 - u0, f.h, .04), f.layer, { ...onWall(axis, at, (u0 + u1) / 2, 0, side, t / 2 + .02), tint: f.tint }); }
      // (what stands behind an open door when its rooms are too far off to be drawn: the walls' other side, plain and dark)
      if (q < 2 && C) s.add(skin(axis, at, a, b, 0, h, -side, 0, holes.filter(o => !SHUT[o[4]]), 99), 'render', { tint: C });
      for (const o of all) if (WAY[o[4]]) doorway(s, { ...look, wall }, axis, at, side, t, o, q); else window3(s, { ...look, wall }, axis, at, side, t, o, q, r);
    });
    // (at every level: pack.mjs measures how far a level strays, and a missing floor would keep the finer one for hundreds of metres)
    if (C) { const X = plan.w / 2 - .1, Z = plan.d / 2 - .1, m = blank(); face(m, [[-X, .015, Z], [X, .015, Z], [X, .015, -Z], [-X, .015, -Z]]); face(m, [[-X, h + .012, -Z], [X, h + .012, -Z], [X, h + .012, Z], [-X, h + .012, Z]]); 
      // and a sheet half a metre over the ceiling that nobody sees: the moon's shadow is only sure of what lies well behind the thing that casts it, and without this one a pale line ran along the top of every wall
      const U = plan.w / 2 - .02, V = plan.d / 2 - .02, y = h + .5; if ((plan.eaves ?? h * storeys) > y + .3) face(m, [[-U, y, -V], [U, y, -V], [U, y, V], [-U, y, V]]); s.add(m, 'render', { tint: times(C, .8) }); }
    const ridge = look.roof.kind === 'none' ? top : roof(s, { ...look, gables: q === 2 ? { [-1]: times(asList(look.wall)[0].tint, .7), 1: times(asList(look.wall)[0].tint, .7) } : gables, wall: asList(look.wall)[0] }, { w: plan.w, d: plan.d, y: top, ...(plan.roofBox || {}) }, q);
    for (const c of look.chimneys) chimney(s, { y0: top + (c.sunk ?? 0), y1: ridge + (c.h ?? .9), ...c }, q);
    return s;
  });
}
// The pieces of [a, b] left between the holes.
export function between(a, b, holes) { const out = []; let u = a; for (const [m, w] of holes.slice().sort((p, q) => p[0] - q[0])) { if (m - w / 2 > u + .02) out.push([u, m - w / 2]); u = Math.max(u, m + w / 2); } if (b > u + .02) out.push([u, b]); return out; }

/* ---------------------------------------------------------------- the rooms */
// Old paper and paint: darker under the ceiling and at the foot, brown where the roof has let water in.
export const aged = (tint, h = 2.6, seed = 1, damp = .5) => (x, y, z) => { const n = fbm(x * .8, y * .6, z * .8, seed + 2, 3), k = 1 - .35 * smooth(h - .7, h, y + n * .5) - .3 * (1 - smooth(0, .6, y)) + n * .1, d = damp * smooth(.12, .42, fbm(x * .55, y * .3, z * .55, seed + 21, 2) + (y / h - .5) * .35); return [tint[0] * k * (1 - .28 * d), tint[1] * k * (1 - .4 * d), tint[2] * k * .97 * (1 - .55 * d)]; };
export function rooms(plan, own = {}, furnish = null) {
  const look = lookOf(own), h = plan.h ?? 2.6, linings = asList(look.lining); let n = 0;
  const zones = plan.zones || [['', -plan.w / 2, -plan.d / 2, plan.w / 2, plan.d / 2]], zoned = !!plan.zones, wear = id => ({ dado: look.dado, floor: look.floor, ceiling: look.ceiling, skirting: look.skirting, ...(look.papers && look.papers[id]) });
  return [0, 1, 2].map(q => {
    const s = new Shape(); n = 0; const cell = q ? 9 : plan.cell ?? 1.25, X = plan.w / 2 - .02, Z = plan.d / 2 - .02;
    // One face of a wall, room by room.
    const line = (axis, at, a, b, t, holes, side) => {
      const fallback = linings[n++ % linings.length], W = at + side * (t / 2 + .05), edge = zoned ? zones.filter(([, x0, z0, x1, z1]) => axis === 'x' ? W > z0 && W < z1 : W > x0 && W < x1).map(z => axis === 'x' ? [z[1], z[3], z[0]] : [z[2], z[4], z[0]]) : [[a, b, '']];
      for (const [e0, e1, id] of edge) {
        const u0 = Math.max(a, e0), u1 = Math.min(b, e1); if (u1 - u0 < .04) continue; const R = wear(id), L = asList(R.lining || fallback)[0], D = R.dado, mine = holes.filter(o => o[0] > u0 && o[0] < u1), split0 = D ? D.h : 0;
        const tint = q === 2 ? times(L.tint, .75) : L.paint || aged(L.tint, h, n + (L.seed || 0), L.damp ?? .5);
        s.add(skin(axis, at, u0, u1, split0, h, side, t / 2, mine, cell), L.layer, { tint });
        if (D) { s.add(skin(axis, at, u0, u1, 0, split0, side, t / 2, mine, q ? 9 : 2.4), D.layer, { tint: q === 2 ? times(D.tint, .75) : aged(D.tint, 9, n, .2) }); if (!q) for (const [v0, v1] of between(u0, u1, mine.filter(o => o[2] < split0 && o[3] > split0))) s.add(slat(v1 - v0, .05, .025), look.trim.layer, { ...onWall(axis, at, (v0 + v1) / 2, split0 - .02, side, t / 2 + .012), tint: D.rail || times(D.tint, 1.2) }); }
        if (q === 0 && R.skirting) for (const [v0, v1] of between(u0, u1, mine.filter(o => o[2] < .1))) s.add(slat(v1 - v0, .14, .022), R.skirting.layer, { ...onWall(axis, at, (v0 + v1) / 2, 0, side, t / 2 + .011), tint: R.skirting.tint });
      }
    };
    for (const w of plan.out) {
      const [axis, at, a, b, t, holes = []] = w, out = outward(w), side = -out, deep = t / 2 - (look.deep || .1); line(axis, at, a, b, t, holes, side);
      for (const o of holes) {
        const [mid, ow, sill, head, kind] = o, H = head - sill, on = (u, y, d) => onWall(axis, at, mid + u, y, side, d - deep);
        if (WAY[kind]) continue;
        if (q === 2) { if (SHUT[kind]) s.add(pane(ow, H), look.glass.layer, { ...on(0, sill, .05), tint: [.4, .45, .5] }); continue; }
        s.add(reveal(axis, at, o, out > 0 ? -t / 2 : -deep, out > 0 ? deep : t / 2), look.trim.layer, { tint: times(look.trim.tint, .85) });
        if (kind === 'boards') { s.add(pane(ow, H), look.glass.layer, { ...on(0, sill, .03), tint: [.5, .56, .6] }); const k = q ? 1 : Math.max(3, Math.round(H / .26)), r = rng(Math.round(mid * 50) + 999); for (let i = 0; i < k; i++) s.add(plank(slat(ow + (q ? 0 : .1 + r() * .2), H / k - (q ? .05 : .02 + r() * .05), .03), mid + i * .31), look.boards.layer, { at: onWall(axis, at, mid + (r() - .5) * .08, sill + i * H / k, side, t / 2 + .05 + (i % 2) * .012).at, rot: [0, on(0, 0, 0).rot[1], q ? 0 : (r() - .5) * .08], tint: times(look.boards.tint, .55 + r() * .4) }); continue; }
        if (!q) { s.add(slat(ow + .16, .035, .12), look.trim.layer, { ...onWall(axis, at, mid, sill - .035, side, t / 2 + .04), tint: look.trim.tint }); for (const e of [-1, 1]) s.add(slat(.08, H + .12, .02), look.trim.layer, { ...onWall(axis, at, mid + e * (ow / 2 + .04), sill, side, t / 2 + .01), tint: look.trim.tint }); s.add(slat(ow + .16, .1, .025), look.trim.layer, { ...onWall(axis, at, mid, head, side, t / 2 + .012), tint: look.trim.tint }); }
        if (kind === 'pane') { if (q) s.add(pane(ow, H), look.glass.layer, { ...on(0, sill, .01), tint: [.7, .8, .9] }); else casement(s, look, on, ow, sill, H, { tint: [.7, .8, .9] }); }
      }
    }
    for (const [axis, at, a, b, t, holes = []] of plan.in || []) {
      line(axis, at, a, b, t, holes, 1); line(axis, at, a, b, t, holes, -1);
      for (const o of holes) { s.add(reveal(axis, at, o, -t / 2 - (q ? 0 : .02), t / 2 + (q ? 0 : .02)), look.trim.layer, { tint: times(look.trim.tint, .9) }); if (!q) for (const e of [-1, 1]) for (const [bw, bh, u, y] of [[.08, o[3] - o[2] + .08, o[0] - o[1] / 2 - .035, o[2]], [.08, o[3] - o[2] + .08, o[0] + o[1] / 2 + .035, o[2]], [o[1] + .15, .08, o[0], o[3]]]) s.add(slat(bw, bh, .02), look.trim.layer, { ...onWall(axis, at, u, y, e, t / 2 + .01), tint: look.trim.tint }); }
      // (an end that meets no wall is closed)
      for (const u of [a, b]) if (!plan.out.concat(plan.in).some(v => v[0] !== axis && Math.abs(v[1] - u) <= v[4] / 2 + .03 && at > v[2] - .1 && at < v[3] + .1)) s.add(put(pane(t, h), {}), linings[0].layer, { at: axis === 'x' ? [u, 0, at] : [at, 0, u], rot: [0, axis === 'x' ? (u === a ? -1 : 1) * Math.PI / 2 : u === a ? Math.PI : 0, 0], tint: linings[0].tint });
    }
    const flat = (r, y, up, L, c) => { const m = blank(), [x0, z0, x1, z1] = [Math.max(-X, r[1]), Math.max(-Z, r[2]), Math.min(X, r[3]), Math.min(Z, r[4])], nx = q ? 1 : Math.ceil((x1 - x0) / Math.abs(plan.cell ?? 1.7)), nz = q ? 1 : Math.ceil((z1 - z0) / Math.abs(plan.cell ?? 1.7)); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = lerp(x0, x1, i / nx), b = lerp(x0, x1, (i + 1) / nx), e = lerp(z0, z1, j / nz), g = lerp(z0, z1, (j + 1) / nz), f = [[a, y, g], [b, y, g], [b, y, e], [a, y, e]]; face(m, up ? f : f.reverse(), [0, 0, 1]); } if (L.scale) m.uv = m.uv.map(v => v * L.scale); s.add(L.across ? turned(m) : m, L.layer, { tint: c }); };
    if (plan.floor !== false) for (const r of zones) { const R = wear(r[0]), F = R.floor, C = R.ceiling; flat(r, .03, true, F, (x, y, z) => times(F.tint, .85 + fbm(x * .9, 0, z * .9, 5, 2) * .3)); flat(r, h, false, C, C.paint || ((x, y, z) => { const v = fbm(x * .7, 3, z * .7, 8 + look.seed, 3), d = smooth(.1, .4, fbm(x * .5, 9, z * .5, 31 + look.seed, 2)) * .5; return mul(times(C.tint, .9 + v * .4), [1 - d * .35, 1 - d * .5, 1 - d * .7]); })); }
    if (furnish) furnish(s, plan, q); return s;
  });
}

// What glows in the windows: curtains drawn and shining through, blinds half down over a dim room, nets, a bare bulb, a
// television's blue (tv: the chance of one); some with somebody standing behind them (stands: the chance of that).
// which(i, hole, upstairs) -> true to light that window, or a kind of window: 'curtains' 'blind' 'net' 'bare' 'tv'.
export function lit(plan, own = {}, { which = null, tint = [1, .62, .26], stands = .12, tv = .08, seed = 1 } = {}) {
  const r = rng(seed * 31 + 7), near = new Shape(), far = new Shape(); let i = 0;
  const CLOTH = [[1, .95, .8], [1, .7, .45], [1, .5, .34], [.85, .9, .5], [1, .82, .5]];
  const one = (w, o, up) => {
    const [axis, at, , , t] = w, side = outward(w), [mid, ow, sill, head, kind] = o, H = head - sill, on = (u, y, d) => onWall(axis, at, mid + u, y, side, t / 2 - (own.deep || .1) + .015 + d), k = i++, dice = [r(), r(), r(), r(), r(), r()]; if (WAY[kind] || kind === 'boards') return;
    let how = which ? which(k, o, up) : !(up && dice[0] < .45); if (!how) return; const c = times(tint, .8 + dice[1] * .4), W = ow - .06;
    if (how === true) how = H < .55 ? 'bare' : dice[2] < tv ? 'tv' : dice[2] < .5 ? 'curtains' : dice[2] < .72 ? 'blind' : dice[2] < .9 ? 'net' : 'bare';
    // cloth in folds, brighter where the lamp is behind it and where the light shines through between two folds
    const cloth = (u0, u1, y0, y1, col, g = 1) => { const m = Math.max(2, Math.round((u1 - u0) / .075)), q = blank(); for (let a = 0; a < m; a++) { const p = lerp(u0, u1, a / m), e = lerp(u0, u1, (a + 1) / m); face(q, [[p, y0, 0], [e, y0, 0], [e, y1, 0], [p, y1, 0]]); } near.add(q, 'carpet', { ...on(0, 0, 0), tint: col, glow: (x, y, z) => { const u = axis === 'x' ? x : z; return g * (.62 + .22 * Math.sin(u * 41) + .16 * Math.sin(u * 23 + 1)) * (.55 + .45 * smooth(0, 1, (y - sill) / H)); } }); };
    const plain = (u0, u1, y0, y1, col, g) => near.add(pane(u1 - u0, y1 - y0), 'paint', { ...on((u0 + u1) / 2, y0, -.004), tint: col, glow: g });
    let mean = c, shine = .7; const dye = mul(c, CLOTH[Math.floor(dice[3] * 5)]);
    if (kind === 'open' || kind === 'broken') { const g = W * (.12 + dice[4] * .08); cloth(-W / 2, -W / 2 + g, sill, head, dye); cloth(W / 2 - g, W / 2, sill, head, dye); shine = .35; }
    else if (how === 'tv') { mean = [.3, .52, .8]; plain(-W / 2, W / 2, sill, head, mean, (x, y) => .25 + .4 * (1 - smooth(0, 1, (y - sill) / H))); cloth(-W / 2, -W / 2 + W * .2, sill, head, times(mean, .5)); cloth(W / 2 - W * .2, W / 2, sill, head, times(mean, .5)); shine = .4; }
    else if (how === 'curtains') { const g = dice[4] < .4 ? .015 : .05 + dice[4] * .12, m = (dice[5] - .5) * W * .2; cloth(-W / 2, m - g, sill, head, dye, .8); cloth(m + g, W / 2, sill, head, dye, .8); plain(m - g, m + g, sill, head, times(c, 1.3), 1); mean = dye; }
    else if (how === 'blind') { const d = sill + H * (.12 + dice[4] * .4); plain(-W / 2 + .03, W / 2 - .03, d, head, times(c, .95), (x, y) => .55 + .35 * smooth(d, head, y)); plain(-W / 2, W / 2, sill, d, times(c, .4), .3); }
    else if (how === 'net') { cloth(-W / 2, W / 2, sill, sill + H * .55, times(c, .75), .75); plain(-W / 2, W / 2, sill + H * .55, head, times(c, .9), (x, y) => .3 + .6 * smooth(sill + H * .5, head, y)); }
    else { plain(-W / 2, W / 2, sill, head, c, (x, y) => H < .55 ? .7 : .3 + .5 * smooth(sill, head, y)); if (H > .8) near.add(lathe([[0, 0], [.05, .03], [.055, .08], [.02, .13], [0, .14]], 6), 'paint', { ...on((dice[4] - .5) * W * .4, head - H * .3, .01), tint: times(c, 2), glow: 1 }); }
    far.add(pane(W, H), 'paint', { ...on(0, sill, 0), tint: mean, glow: shine });
    if (dice[5] < stands && H > .9) { const u = (dice[4] - .5) * W * .4, k2 = Math.min(1, H / .98), B = [[-.21, 0], [.21, 0], [.23, .55], [.12, .66], [.1, .7], [.115, .84], [.06, .94], [-.06, .94], [-.115, .84], [-.1, .7], [-.12, .66], [-.23, .55]]; near.add(extrude(B.map(([a, b]) => [a, b * k2]), .006), 'glass', { ...on(u, sill + .03, .008), tint: [.2, .2, .2] }); }
  };
  plan.out.forEach((w, n) => { for (const o of w[5] || []) one(w, o, false); for (const u of plan.up || []) if (u[0] === n) one(w, [u[1], u[2], u[3], u[4], u[5] || 'pane'], true); });
  return [near, near, far];
}
// panels: one over the other (never side by side as well: that would draw a cross); glass: how many of them, from the top, are glazed.
export function leafShape({ w = .9, h = 2.05, t = .045, layer = 'paint', tint = [.3, .12, .1], panels = 2, glass = 0, knob = true, letterbox = false, number = 0, kick = false } = {}) {
  const s = new Shape(); s.add(box(w - .02, h, t, .004), layer, { at: [w / 2, 0, 0], tint: (x, y) => mul(tint, Array(3).fill((.7 + .3 * smooth(0, .5, y)) * (1 + .12 * fbm(x * 3, y * 2, 1, 5, 2)))) });
  for (const e of [-1, 1]) for (let i = 0; i < panels; i++) { const y0 = .16 + i * (h - .2) / panels, ph = (h - .2) / panels - .14, g = i >= panels - glass; s.add(put(box(w - .26, ph, .012, .004), {}), g ? 'glass' : layer, { at: [w / 2, y0, e * (t / 2 + .003)], tint: g ? [1.2, 1.2, 1.2] : times(tint, .7) }); }
  if (letterbox) s.add(box(.24, .06, .014, .004), 'iron', { at: [w / 2, .98, t / 2 + .012], tint: [1.4, 1.15, .6] });
  if (number) for (let i = 0; i < number; i++) s.add(box(.03, .09, .01), 'iron', { at: [w / 2 - (number - 1) * .035 + i * .07, 1.62, t / 2 + .012], tint: [1.4, 1.2, .7] });
  if (kick) s.add(slat(w - .14, .18, .01), 'iron', { at: [w / 2, .05, t / 2 + .006], tint: [1, .85, .5] });
  if (knob) for (const e of [-1, 1]) s.add(lathe([[0, 0], [.03, .005], [.034, .03], [0, .05]], 8), 'iron', { at: [w - .09, 1, e * t / 2], rot: [e * Math.PI / 2, 0, 0], tint: [1.3, 1.1, .6] });
  return s;
}
export function done(list, { reach = 1.6, dark = .32, rays = 32, ground = true } = {}) { return (Array.isArray(list) ? list : [list]).map((s, i) => i === 2 ? s : s.shade({ rays: i ? 16 : rays, reach, dark, ground })); }
