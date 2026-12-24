// The Folded Town's old courts: the houses. Plans: public/town/parts-court.js. Tools: ../house.mjs. Walls, vaults and what is
// found in the middle of a court: court-things.mjs (built by this file too).
//   PLAIN_REALM=town node scripts/town/build/court.mjs [cour_a 'cour_b*' ...]
// These houses are two hundred years older than the rest of the town: nothing in them is straight. crook() leans and bellies
// a whole shell above the reach of a hand, its lit windows with it, so that the rules' walls stay true where one touches them.
import { Shape, box, put, face, extrude, tube, lathe, normals, build, rng, fbm, smooth, lerp } from '../../plain/kit.mjs';
import { shell as flatShell, rooms, lit, done as dressed, slat, pane, plank, rail, doorstep, hoodOver } from '../house.mjs';
import { furnish, glowShades } from '../stuff.mjs';
import { P, PI, blank, times, levels, lean, LIME, TAR, OAK, IRON } from './court-kit.mjs';
import { own, fire } from './court-rooms.mjs';
import { things } from './court-things.mjs';
// (A gable's wall goes on a finger's breadth into the gable: the two are cut differently, and a leaning house would open there.)
const shell = (plan, look) => { const p = look.roof.kind === 'hip' || look.roof.kind === 'none' ? plan : { ...plan, out: plan.out.map(w => w[0] === 'z' && !w[6] ? [...w.slice(0, 5), w[5] || [], { top: plan.eaves + .035 }] : w) }, l = flatShell(p, look); return look.lintel ? [l[0], flatShell(p, { ...look, lintel: null })[1], l[2]] : l; };      // (from afar no stone over a window)
const done = (l, o) => dressed(l.map((s, q) => q === 2 ? s : lean(s)), o), H = id => P.HOUSES.get(id), gloss = t => ({ layer: 'paint', tint: t }), stone = t => ({ layer: 'stone', tint: t }), render = t => ({ layer: 'render', tint: t });

/* ---------------------------------------------------------------- what they have in common */
const OLD = { deep: .2, crisp: true, bars: 1, sash: false, lintel: null, sill: stone([.50, .48, .43]), trim: gloss([.44, .41, .34]), glass: { layer: 'glass', tint: [.7, .8, .85] }, core: [.12, .095, .07], foot: { layer: 'paint', tint: TAR, h: .62 }, boards: { layer: 'planks', tint: [.4, .34, .27] } };
const TILES = [.92, .50, .37], SLATES = [.46, .48, .52], STONES = [.62, .60, .52];                      // roofs: clay tiles gone brown, slates, stone flags
// Leans a shape as a whole and lets it belly: x and z metres at its eaves, `by` how much its walls wander.
function crook(list, { x = .1, z = .06, by = .07, seed = 1, top = 5 } = {}) {
  for (const s of new Set(list)) for (const g of s.groups.values()) for (let v = 0; v < g.p.length; v += 3) {
    const [a, y, c] = [g.p[v], g.p[v + 1], g.p[v + 2]]; if (y < .5) continue; const k = (y / top) ** 1.6, w = by * smooth(1.2, 4, y);
    g.p[v] = a + x * k + w * fbm(a * .16, y * .3, c * .2, seed, 2); g.p[v + 1] = y + w * 1.1 * fbm(a * .22, 7, c * .22, seed + 3, 2) * smooth(2.6, 4.2, y); g.p[v + 2] = c + z * k + w * fbm(a * .2, y * .3, c * .16, seed + 7, 2);
  }
  return list;
}
// Render that has come away in two coats, first the lime, then the rough one under it down to the brick: [u, y, w, h] on
// the plane z. (Fans from their middles: a ragged outline cut from its first point would fold over itself.)
function patches(s, z, list, seed, q, tint = [.74, .57, .47], layer = 'brick') {
  if (q === 2) return; const r = rng(seed), e = Math.sign(z);
  for (const [u, y, w, h] of list) {
    const n = q ? 7 : 12, a0 = r() * 6, a1 = r() * 6, k = Array.from({ length: n }, (_, i) => .8 + .16 * Math.sin(i / n * PI * 4 + a0) + .1 * Math.sin(i / n * PI * 6 + a1) + (r() - .5) * .2);
    const coat = (by, out, l, c) => { const p = i => { const a = (i % n) / n * PI * 2, f = by * k[i % n] * (by < 1 ? .9 + .2 * ((i * 5) % n) / n : 1); return [u + Math.cos(a) * w * .5 * f, y + Math.sin(a) * h * .5 * f, z + e * out]; }, m = blank(); for (let i = 0; i < n; i++) face(m, e > 0 ? [[u, y, z + e * out], p(i), p(i + 1)] : [[u, y, z + e * out], p(i + 1), p(i)]); s.add(m, l, { tint: c }); };
    if (!q) coat(1.2, .006, 'render', [.40, .37, .31]); coat(q ? 1 : .86, q ? .019 : .012, layer, tint);
  }
}
// A crooked wall leans in over its ceiling: the edges of the ceilings end inside the wall, or they would show as a line outside.
const tucked = (l, { w, d, h }) => { for (const s of new Set(l)) for (const { p } of s.groups.values()) for (let v = 0; v < p.length; v += 3) if (p[v + 1] > h - .02) { p[v] = Math.max(.16 - w / 2, Math.min(w / 2 - .16, p[v])); p[v + 2] = Math.max(.16 - d / 2, Math.min(d / 2 - .16, p[v + 2])); } return l; };
// A plank shutter folded back beside a window (e: -1 its left side, 1 its right), some on one hinge.
function shutters(s, q, z, list, tint) {
  if (q === 2) return; for (const [u, w, y0, h, sides = [-1, 1], drop = 0] of list) for (const e of sides) { const k = e > 0 ? drop : 0, at = [u + e * (w * .75 + .05), y0, z + .035]; s.add(q ? slat(w * .5, h, .03) : plank(slat(w * .5, h, .035), u * .37 + e), 'planks', { at, rot: [0, 0, -e * k], tint: times(tint, .85 + .3 * Math.abs(Math.sin(u * 7 + e))) }); if (!q) for (const y of [.14, .8]) s.add(slat(w * .46, .045, .012), 'iron', { at: [at[0], y0 + h * y, z + .056], rot: [0, 0, -e * k], tint: IRON }); }
}
// The back door, thrown back flat against the wall outside; e: to which side of its doorway.
function thrown(s, q, mid, z, e = 1, tint = [.34, .27, .2], w = .92, h = 2.02) {
  if (q === 2) return; const at = [mid + e * w * 1.03, .04, z - .03]; s.add(q ? slat(w, h, .045) : slat(w, h, .05), 'planks', { at, rot: [0, PI, 0], tint: (x, y) => times(tint, .75 + .4 * smooth(0, .7, y)) }); if (!q) for (const y of [.35, 1.6]) s.add(slat(w * .86, .06, .012), 'iron', { at: [at[0] - e * w * .05, y, z - .06], rot: [0, PI, 0], tint: IRON });
}
// A little window in the roof: its front w x h at z, its foot at y; the roof falls by `pitch` from the eaves (at zw, y0). door: planks and a hoist.
function dormer(s, q, { x, z, y, w = .95, h = .95, zw, y0, pitch, wall, roof, trim = OLD.trim.tint, door = false }) {
  const top = y + h, back = zw - (top - y0) / pitch - .05, foot = y0 + (zw - z) * pitch - .05, W = w / 2 + .09;
  s.add(slat(W * 2, top - foot, .08), 'render', { at: [x, foot, z - .05], tint: wall }); s.add(pane(w - .1, h - .1), door ? 'planks' : 'glass', { at: [x, y + .05, z + .004 - (q ? 0 : 0)], tint: door ? [.26, .2, .15] : OLD.glass.tint });
  for (const e of [-1, 1]) { const m = blank(), f = [[x + e * W, foot, z], [x + e * W, top, z], [x + e * W, top, back]]; face(m, e > 0 ? [f[0], f[2], f[1]] : f); s.add(m, 'render', { tint: times(wall, .75) }); }
  const R = W + .14, rise = R * .85, fr = z + .16, rb = back - rise / pitch, m = blank(); for (const e of [-1, 1]) { const f = [[x + e * R, top - .08, fr], [x + e * R, top - .08, back - .02], [x, top + rise - .08, rb], [x, top + rise - .08, fr]]; face(m, e > 0 ? f : f.slice().reverse(), [0, 1, 0]); } s.add(m, 'slate', { tint: roof });
  if (q === 2) return; s.add(extrude([[-R + .02, 0], [R - .02, 0], [0, rise - .06]], .05), 'render', { at: [x, top - .06, z + .02], tint: times(wall, .9) }); for (const e of [-1, 1]) s.add(slat(.07, h, .07), 'paint', { at: [x + e * (w / 2 - .02), y, z + .01], tint: trim });
  if (q) return; if (!door) s.add(slat(.04, h - .1, .03), 'paint', { at: [x, y + .05, z + .015], tint: trim }); s.add(slat(w + .1, .07, .12), 'paint', { at: [x, y - .04, z + .03], tint: trim }); s.add(slat(w + .06, .08, .07), 'paint', { at: [x, top - .08, z + .01], tint: trim });
}
// The arch of a passage in a wall: spandrels, a ring of cut stones on its face, stones up its sides. At (x, z), looking along dir (1: +z).
const curve = (u, a, foot, rise) => foot + rise * Math.sqrt(Math.max(0, 1 - (u / a) ** 2));
function arch(s, q, { x, z, dir = 1, a = 1.35, foot = 1.72, rise = .62, head = 2.44, t = .4, wall, layer = 'render', tint = [.52, .49, .42] }) {
  if (q === 2) { s.add(slat(a * 2, .3, t), layer, { at: [x, head - .3, z], tint: wall }); return; } const n = q ? 3 : 7;
  for (const e of [-1, 1]) { const o = [[e * a, foot]]; for (let i = 1; i <= n; i++) { const u = a * Math.cos(PI / 2 * i / n); o.push([e * u, curve(u, a, foot, rise)]); } o.push([0, head + .02], [e * a, head + .02]); s.add(extrude(e > 0 ? o : o.slice().reverse(), t), layer, { at: [x, 0, z], tint: times(wall, .9) }); }
  if (q) return; const N = 7, Z = z + dir * (t / 2 + .012); for (let i = 0; i < N; i++) { const p = k => { const f = PI * k / N; return [Math.cos(f), Math.sin(f)]; }, g = .045, [c0, s0] = p(i + g), [c1, s1] = p(i + 1 - g), k = i === 3 ? .4 : .27 + (i % 2) * .05; s.add(extrude([[c1 * a, foot + s1 * rise], [c0 * a, foot + s0 * rise], [c0 * (a + k), foot + s0 * (rise + k)], [c1 * (a + k), foot + s1 * (rise + k)]], .05), 'stone', { at: [x, 0, Z], tint: times(tint, .8 + .35 * ((i * 7) % 5) / 5) }); }
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const w = i % 2 ? .24 : .38; s.add(slat(w, .415, .05), 'stone', { at: [x + e * (a + w / 2), .02 + i * .43, Z], rot: [0, dir > 0 ? 0 : PI, 0], tint: times(tint, .75 + .35 * ((i * 5 + (e > 0 ? 2 : 0)) % 4) / 4) }); }
}
// The low vault between two such arches, seen from under it.
function barrel(s, q, { x, z0, z1, a = 1.35, foot = 1.72, rise = .62, tint }) {
  if (q === 2) return; const n = q ? 4 : 9, k = q ? 1 : 3, m = blank(); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { const p = (u, w) => { const f = PI * u / n, X = Math.cos(f) * a; return [x + X, foot + Math.sin(f) * rise, lerp(z0, z1, w / k)]; }; face(m, [p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j)], [0, 0, 1]); }
  const g = normals(m, 60); if (g.n.reduce((v, c, i) => i % 3 === 1 ? v + c : v, 0) > 0) { for (let i = 0; i < g.i.length; i += 3) [g.i[i + 1], g.i[i + 2]] = [g.i[i + 2], g.i[i + 1]]; g.n = g.n.map(v => -v); } s.add(g, 'render', { tint: (X, y) => times(tint, .5 + .35 * smooth(2.4, 1.7, y)) });
}
// Something hung out over a door on one iron arm: a board, a boot, a barrel, a bell.
function sign(s, q, { x, z, y = 2.9, kind = 'board', tint = [.28, .08, .05] }) {
  if (q === 2) return; s.add(tube([[x, y + .62, z, .018], [x, y + .66, z + .95, .014]], q ? 3 : 5), 'iron', { tint: IRON }); if (!q) s.add(tube([[x, y + .1, z, .014], [x, y + .28, z + .3, .012], [x, y + .63, z + .62, .012]], 4), 'iron', { tint: IRON });
  const C = [x, y - .1, z + .58], outline = { board: [[-.36, 0], [.36, 0], [.36, .52], [.2, .6], [-.2, .6], [-.36, .52]], boot: [[-.3, 0], [.34, 0], [.34, .1], [.12, .2], [.02, .3], [.02, .62], [-.26, .62], [-.26, .2]], barrel: [[-.17, 0], [.17, 0], [.23, .16], [.23, .4], [.17, .56], [-.17, .56], [-.23, .4], [-.23, .16]], bell: [[-.28, 0], [.28, 0], [.2, .12], [.17, .38], [.08, .54], [-.08, .54], [-.17, .38], [-.2, .12]] }[kind];
  s.add(extrude(outline, kind === 'board' ? .05 : .09), kind === 'board' ? 'planks' : 'paint', { at: C, rot: [0, PI / 2, 0], tint }); if (q) return; if (kind === 'board') for (const e of [-1, 1]) s.add(extrude(outline.map(([a, b]) => [a * .84, .05 + b * .84]), .012), 'paint', { at: [x + e * .03, C[1], C[2]], rot: [0, PI / 2, 0], tint: times(tint, .6) });
  for (const e of [-1, 1]) s.add(tube([[x, y + .64, C[2] + e * .16, .008], [x, y + .44, C[2] + e * .16, .008]], 3), 'iron', { tint: IRON });
}
// A little window high up in a gable, for whoever sleeps under the roof. x: the wall's outer face; up: [[y, z, w, h]].
function lofts(s, q, x, list, trim) {
  if (q === 2) return; for (const [y, z, w = .5, h = .62] of list) { const e = Math.sign(x), rot = [0, e * PI / 2, 0]; s.add(pane(w + .14, h + .12), 'paint', { at: [x + e * .012, y - .05, z], rot, tint: trim }); if (q) { s.add(pane(w, h), 'glass', { at: [x + e * .03, y, z], rot, tint: OLD.glass.tint }); continue; } for (const u of [-1, 1]) s.add(pane(w / 2 - .02, h), 'glass', { at: [x + e * .018, y, z + u * w / 4], rot, tint: OLD.glass.tint }); s.add(slat(w + .2, .06, .1), 'stone', { at: [x + e * .03, y - .08, z], rot, tint: [.5, .48, .43] }); }
}
const stack = (x, o = {}) => ({ x, z: 0, w: .75, d: 1.35, h: 1.1, pots: 2, sunk: -.2, tint: [.62, .50, .44], ...o });
// A doorstep worn hollow; a rainwater pipe down a wall (nz: which way it looks).
const steps = (s, q, list, z) => { if (q < 2) for (const x of list) s.add(q ? slat(1.2, .11, .4) : put(extrude([[-.6, 0], [.6, 0], [.6, .12], [.25, .095], [-.25, .095], [-.6, .12]], .4), {}), 'stone', { at: [x, 0, z + .17], tint: [.50, .48, .42] }); };
const spout = (s, q, { x, z, nz = 1, y1, eave = .3, tint = [.24, .25, .25] }) => { if (q === 2) return; const Z = z + nz * .08; s.add(tube(q ? [[x, y1, Z, .04], [x, .05, Z, .04]] : [[x, y1 + .02, z + nz * eave, .04], [x, y1 - .34, Z, .04], [x, .05, Z, .04]], q ? 3 : 5, { cap: false }), 'iron', { tint }); if (!q) for (const y of [1.0, y1 - .8]) s.add(slat(.15, .05, .1), 'iron', { at: [x, y, z + nz * .07], tint: times(tint, 1.2) }); };
// A shell of two boxes, the upper one standing out over the lane: the plan's jetty { y, h, out }. holes: [front, back] of the upper floors.
function upper(plan, { front, back = [], left = [], right = [] }) {
  const J = plan.jetty, w = plan.w + .1, d = plan.d + J.out, t = .3, X = w / 2 - t / 2, Z = d / 2 - t / 2; const more = plan.w < plan.d ? [{ top: J.h + .03 }] : [];      // (under a gable a wall goes on into it)
  return { w, d, h: 2.2, cell: plan.cell, storeys: 2, eaves: J.h, up: [], lamps: plan.lamps, out: [['x', Z, -w / 2, w / 2, t, front, ...more], ['x', -Z, -w / 2, w / 2, t, back, ...more], ['z', -X, t - d / 2, d / 2 - t, t, left], ['z', X, t - d / 2, d / 2 - t, t, right]] };
}
function jettied(plan, low, high, over) {
  const J = plan.jetty, up = upper(plan, over), A = shell({ ...plan, up: [], eaves: J.y + .06 }, { ...low, roof: { kind: 'none' }, chimneys: [] }), B = shell(up, { ...high, foot: null, core: null });
  A.forEach((s, q) => {
    s.join(B[q], { at: [0, J.y, J.out / 2] }); const m = blank(), x = up.w / 2, z0 = plan.d / 2 - .1, z1 = plan.d / 2 + J.out; face(m, [[-x, J.y, z0], [x, J.y, z0], [x, J.y, z1], [-x, J.y, z1]]); face(m, [[-x + .1, J.y + .5, -plan.d / 2 + .1], [x - .1, J.y + .5, -plan.d / 2 + .1], [x - .1, J.y + .5, z0], [-x + .1, J.y + .5, z0]]); s.add(m, 'planks', { tint: times(OAK, .7) }); if (q === 2) return;
    s.add(q ? slat(up.w, .24, .14) : box(up.w + .04, .26, .16, .02), 'planks', { at: [0, J.y - .1, z1 - .02], tint: OAK }); if (!q) for (let i = 0; i < Math.round(up.w / .62); i++) s.add(slat(.13, .15, J.out - .05), 'planks', { at: [-x + .3 + i * .62, J.y - .15, z0 + J.out / 2 + .05], tint: times(OAK, .85 + (i % 3) * .1) });
  });
  return A;
}

/* ---------------------------------------------------------------- A: cottages */
const As = {
  cour_a: { wall: render(LIME), roof: { tint: TILES, sag: .2 }, x: .08, z: .05, shut: [.16, .24, .22], seed: 3 },
  cour_a2: { wall: { layer: 'planks', tint: [.17, .165, .17] }, trim: gloss([.66, .64, .55]), foot: { layer: 'brick', tint: [.42, .36, .33], h: .5 }, roof: { tint: STONES, sag: .13 }, x: -.12, z: .07, shut: null, seed: 11 },
  cour_a3: { wall: { layer: 'brick', tint: [.80, .52, .44] }, lintel: { ...stone([.62, .59, .50]), kind: 'stone', h: .2 }, trim: gloss([.60, .57, .48]), foot: { layer: 'stone', tint: [.55, .53, .47], h: .5 }, roof: { tint: SLATES, sag: .08 }, x: .03, z: .03, by: .04, shut: null, seed: 19 }
};
const ROOF_A = { gable: .1, pitch: 1.02, over: .34 }, dormersA = id => (id === 'cour_a3' ? [-2.6, 2.6] : id === 'cour_a2' ? [1.5] : [-1.9, 2.7]).map(x => ({ x, z: 2.72, y: 3.42, zw: 3.2, y0: 3.05, pitch: 1.02, w: id === 'cour_a2' ? 1.5 : .95, h: .8 }));
function shellA(id) {
  const plan = H(id), L = As[id], look = { ...OLD, ...L, roof: { ...ROOF_A, ...L.roof }, chimneys: id === 'cour_a3' ? [stack(-4.7, { w: .62, d: .62, h: 1.7, pots: 1, z: .1 }), stack(4.7, { w: .62, d: .62, h: 1.7, pots: 1, z: .1 })] : [stack(-4.6, { w: .95, d: 1.5, h: .95, pots: 1, tint: id === 'cour_a' ? [.72, .66, .58] : [.4, .34, .31] })] };
  const l = shell(plan, look); l.forEach((s, q) => {
    for (const d of dormersA(id)) dormer(s, q, { ...d, wall: id === 'cour_a2' ? [.2, .19, .19] : id === 'cour_a3' ? [.55, .52, .45] : LIME, roof: L.roof.tint, trim: look.trim.tint });
    lofts(s, q, -5.2, [[3.35, 1.15]], look.trim.tint); lofts(s, q, 5.2, [[3.5, -.5, .62, .7]], look.trim.tint);
    steps(s, q, [-.7], 3.2); thrown(s, q, 1.45, -3.2, id === 'cour_a2' ? 1 : -1); spout(s, q, { x: 5.02, z: 3.2, y1: 3.05, eave: .38, tint: [.26, .27, .27] });
    if (L.shut) shutters(s, q, 3.2, [[-3.1, 1, .78, 1.1], [2.6, 1, .78, 1.1, [-1, 1], .16]], L.shut);
    if (id === 'cour_a') patches(s, 3.2, [[-4.7, .95, .55, .8], [4.35, 2.5, .8, .5], [.75, 1.0, .6, .75], [-1.9, 2.65, .7, .36]], 5, q);
    if (id === 'cour_a2') { if (!q) for (const u of [-4.85, 1.0, 4.85]) s.add(slat(.14, 3, .05), 'planks', { at: [u, 0, 3.22], tint: [.10, .10, .105] }); sign(s, q, { x: .55, z: 3.2, kind: 'bell', y: 2.35, tint: [.32, .25, .12] }); }
    if (id === 'cour_a3') { hoodOver(s, { x: -.7, z: 3.2, y: 2.28, w: 1.5, out: .6, pitched: true, tint: [.5, .47, .4] }, q); if (!q) { s.add(box(.72, .5, .06, .01), 'stone', { at: [1.0, 2.3, 3.21], tint: [.58, .55, .47] }); for (let i = 0; i < 3; i++) s.add(slat(.46 - i * .08, .035, .012), 'stone', { at: [1, 2.42 + i * .11, 3.245], tint: [.3, .28, .25] }); } }
  });
  return done(crook(l, { ...L, top: 6 }));
}

/* ---------------------------------------------------------------- B: gable to the lane */
const Bs = {
  cour_b: { wall: render([.70, .62, .44]), roof: { tint: TILES }, x: .16, z: .2, seed: 5, low: render([.66, .60, .46]) },
  cour_b2: { wall: { layer: 'slate', tint: [.40, .42, .46] }, roof: { tint: SLATES }, x: -.2, z: .12, seed: 9, low: render(LIME), trim: gloss([.70, .68, .60]) }
};
const overB = { front: [[-1.45, 1.15, .62, 1.72, 'pane'], [1.45, 1.15, .62, 1.72, 'pane'], [0, 1.9, 2.55, 3.6, 'pane', { bars: 3 }]], back: [[-1.3, .8, .7, 1.7, 'pane'], [1.2, .8, 2.6, 3.5, 'pane']] };
function shellB(id) {
  const plan = H(id), L = Bs[id], J = plan.jetty, base = { ...OLD, ...(L.trim ? { trim: L.trim } : {}), seed: L.seed }, high = { ...base, wall: L.wall, roof: { kind: 'front', pitch: 1.28, over: .28, gable: .16, sag: .12, gutter: false, ...L.roof }, chimneys: [stack(3.0, { z: -1.2, w: .62, d: 1.2, h: .5, pots: 2 })] };
  const l = jettied(plan, { ...base, wall: L.low }, high, overB), Z = plan.d / 2 + J.out; l.forEach((s, q) => {
    // the window under the gable, and the board that hides the roof's ends
    const y = J.y + J.h + .7; if (q < 2) { s.add(slat(1.02, 1.0, .06), 'paint', { at: [0, y, Z], tint: base.trim.tint }); for (const e of q ? [0] : [-1, 1]) s.add(pane(q ? .8 : .36, .8), 'glass', { at: [e * .22, y + .1, Z + .034], tint: OLD.glass.tint }); if (!q) s.add(slat(1.2, .07, .14), 'paint', { at: [0, y - .05, Z + .03], tint: base.trim.tint }); }
    else s.add(pane(.8, .8), 'glass', { at: [0, y, Z + .02], tint: OLD.glass.tint });
    if (!q) for (const e of [-1, 1]) { const a = Math.atan(1.28), len = 3.55 / Math.cos(a) + .1; s.add(slat(.05, len, .2), 'planks', { at: [e * 3.55, J.y + J.h - .42, Z + .17], rot: [0, 0, e * (PI / 2 - a)], tint: OAK }); }
    steps(s, q, [-1.75], 4.2); thrown(s, q, 1.7, -4.2, -1); spout(s, q, { x: 3.0, z: 4.2, y1: 2.36, eave: .06, tint: [.24, .25, .25] }); shutters(s, q, 4.2, [[1.0, 1.0, .75, 1.2, [1]]], [.2, .1, .07]);
    if (id === 'cour_b') patches(s, Z, [[-2.7, 5.2, .5, .9], [.2, 4.6, .9, .4], [2.75, 3.3, .45, .7]], L.seed, q, [.56, .44, .37]); if (id === 'cour_b') sign(s, q, { x: .1, z: Z, y: 2.75, kind: 'board', tint: [.12, .2, .16] });
  });
  return done(crook(l, { ...L, top: 7, by: .1 }));
}

/* ---------------------------------------------------------------- G: the archway */
const Gs = {
  cour_g: { wall: render([.74, .70, .58]), roof: { tint: TILES, sag: .16 }, x: .07, z: .08, seed: 21 }
};
function shellG(id) {
  const plan = H(id), L = Gs[id], look = { ...OLD, ...L, roof: { gable: .06, pitch: .92, over: .32, ...L.roof }, chimneys: [stack(5.6, { w: .85, d: 1.5, h: .9, pots: 3 }), stack(-2.2, { w: .7, d: .7, h: .8, pots: 1 })] }, W = L.wall;
  const l = shell(plan, look); l.forEach((s, q) => {
    for (const d of [1, -1]) arch(s, q, { x: -4.45, z: d * 3, dir: d, wall: W.tint, layer: W.layer }); barrel(s, q, { x: -4.45, z0: -2.8, z1: 2.8, tint: [.62, .58, .48] });
    lofts(s, q, -6.2, [[5.3, .5], [3.2, -1.2, .6, .8]], look.trim.tint); lofts(s, q, 6.2, [[3.2, 1.5, .6, .8]], look.trim.tint);
    steps(s, q, [1.5], 3.2); spout(s, q, { x: -2.75, z: 3.2, y1: 4.9, eave: .38, tint: [.22, .24, .24] }); spout(s, q, { x: 5.9, z: -3.2, nz: -1, y1: 4.9, eave: .38, tint: [.3, .3, .29] });
    patches(s, 3.2, [[-2.4, 3.6, .6, 1.0], [5.6, 1.1, .7, 1.1], [2.6, 2.75, 1.1, .4], [-5.5, 4.4, .8, .5]], 8, q); shutters(s, q, 3.2, [[-1.1, 1, .78, 1.1, [-1, 1], .12], [3.9, 1, .78, 1.1, [1]]], [.22, .10, .07]);
    // the wall-plates' tie irons: round plates, as big as a dish
    if (!q) for (const x of [-2.95, 5.0]) s.add(lathe([[0, .05], [.05, .05], [.16, .02], [.17, 0]], 10), 'iron', { at: [x, 2.7, 3.2], rot: [PI / 2, 0, 0], tint: IRON });
    if (q < 2) s.add(slat(12.4, .13, .05), 'stone', { at: [0, 2.86, 3.22], tint: [.46, .44, .38] });
  });
  return done(crook(l, { ...L, top: 5.5 }));
}

/* ---------------------------------------------------------------- W: weavers' row */
const Ws = { cour_w: { wall: { layer: 'stone', tint: [.52, .48, .40] }, roof: { tint: STONES, sag: .16 }, x: .05, z: .05, seed: 31, mull: [.60, .57, .49] } };
function shellW(id) {
  const plan = H(id), L = Ws[id], look = { ...OLD, ...L, roof: { gable: .06, pitch: .72, over: .3, ...L.roof }, foot: { layer: 'stone', tint: [.36, .34, .30], h: .4 }, chimneys: [stack(-6.5, { w: .85, d: 1.5, h: .95, pots: 2 }), stack(6.5, { w: .7, d: 1.0, h: .7, pots: 1 })] }, M = L.mull;
  const l = shell(plan, look); l.forEach((s, q) => {
    for (const [mid, w, n] of [[-3.75, 5.4, 9], [2.15, 4.5, 7]]) { if (q === 2) { for (let i = 1; i < n; i += 2) s.add(pane(.16, 1.3), 'stone', { at: [mid - w / 2 + w * i / n, 3, 3.33], tint: M }); continue; }
      for (let i = 0; i <= n; i++) s.add(q ? pane(.14, 1.32) : slat(.13, 1.32, .16), 'stone', { at: [mid - w / 2 + w * i / n, 2.99, q ? 3.26 : 3.18], tint: times(M, .85 + .3 * ((i * 5) % 4) / 4) }); for (const [y, h, o] of [[4.3, .2, .02], [2.86, .14, .07]]) s.add(q ? slat(w + .3, h, .08 + o) : box(w + .3, h, .08 + o, .015), 'stone', { at: [mid, y, 3.3 + o / 2], tint: M }); }
    // stairs of stone up its front, and at their top a door somebody walled up
    if (q === 2) s.add(extrude([[3.5, 0], [7, 0], [7, 2.4], [5.7, 2.4]], 1), 'stone', { at: [0, 0, 3.8], tint: times([.5, .47, .4], .8) });
    else { const N = 11, o = [[3.4, 0], [7, 0], [7, 2.4]]; for (let i = N; i > 0; i--) { const x = 3.4 + 2.35 * i / N, y = 2.4 * i / N; o.push([x, y], [x - 2.35 / N, y]); } s.add(extrude(q ? [[3.5, 0], [7, 0], [7, 2.4], [5.7, 2.4]] : o.slice(0, -1).concat([[3.4, 2.4 / N]]), 1), 'stone', { at: [0, 0, 3.8], tint: (x, y) => times([.52, .49, .42], .7 + .35 * smooth(0, 1.6, y) + .15 * fbm(x * 2, y * 2, 1, 4, 2)) });
      s.add(slat(.92, 1.72, .05), 'brick', { at: [6.25, 2.4, 3.31], tint: [.6, .40, .33] }); for (const e of [-1, 1]) s.add(slat(.16, 1.8, .09), 'stone', { at: [6.25 + e * .54, 2.4, 3.32], tint: M }); s.add(slat(1.3, .2, .09), 'stone', { at: [6.25, 4.14, 3.32], tint: M });
      s.add(slat(.7, .9, .04), 'paint', { at: [6.3, 0, 4.29], tint: [.02, .02, .02] }); for (const [x, y] of [[3.5, .1], [4.6, 1.2], [5.75, 2.4], [6.95, 2.4]]) s.add(tube([[x, y, 4.24, .02], [x, y + .88, 4.24, .018]], q ? 3 : 5), 'iron', { tint: IRON }); s.add(tube([[3.5, .98, 4.24, .02], [5.75, 3.28, 4.24, .02], [6.95, 3.28, 4.24, .02], [6.95, 3.28, 3.35, .02]], q ? 3 : 5), 'iron', { tint: IRON }); }
    lofts(s, q, -7, [[3.1, 1.7, .6, .8]], look.trim.tint); lofts(s, q, 7, [[3.1, -1.6, .6, .8], [5.3, .3]], look.trim.tint);
    steps(s, q, [-1.3], 3.3); thrown(s, q, 3.1, -3.3, -1); spout(s, q, { x: -.75, z: 3.3, y1: 5.0, eave: .36, tint: [.2, .21, .21] });
  });
  return done(crook(l, { ...L, top: 5.6 }));
}

/* ---------------------------------------------------------------- S: workshops */
const Ss = { cour_s: { wall: render([.60, .60, .50]), front: [.10, .16, .13], roof: { tint: TILES, sag: .16 }, x: .08, z: .16, seed: 41, sign: ['board', [.2, .2, .19]] }, cour_s2: { wall: { layer: 'slate', tint: [.62, .44, .36] }, front: [.24, .07, .05], roof: { tint: SLATES, sag: .14 }, x: -.1, z: .12, seed: 48, sign: ['boot', [.3, .2, .08]] } };
const overS = { front: [[-2.9, 1.1, .7, 1.8, 'pane'], [0, 1.9, .7, 1.8, 'pane', { bars: 3 }], [2.9, 1.1, .7, 1.8, 'pane']], back: [[-2.4, .85, .7, 1.7, 'pane'], [2, .85, .7, 1.7, 'pane']] };
function shellS(id) {
  const plan = H(id), L = Ss[id], F = L.front, J = plan.jetty, base = { ...OLD, trim: gloss(times(F, 1.7)), seed: L.seed }, l = jettied(plan, { ...base, wall: render(id === 'cour_s' ? [.62, .59, .48] : LIME) }, { ...base, trim: gloss([.52, .49, .41]), wall: L.wall, roof: { gable: .1, pitch: .95, over: .3, ...L.roof }, chimneys: [stack(4.0, { w: .8, d: 1.2, h: .8, pots: 2 })] }, overS);
  l.forEach((s, q) => {
    // the shop's front: a board under the window, posts beside it, a long blank board over all
    const z = 3.4; if (q === 2) s.add(slat(4.0, .26, .08), 'paint', { at: [1.55, 2.12, z], tint: F }); else { s.add(slat(6.9, .3, .1), 'paint', { at: [.2, 2.12, z + .03], tint: F }); s.add(slat(3.6, .1, .34), 'planks', { at: [1.55, .6, z + .1], tint: OAK }); s.add(slat(3.5, .55, .06), 'paint', { at: [1.55, .06, z + .01], tint: times(F, .8) }); for (const x of [-.12, 3.22]) s.add(slat(.18, 2.1, .1), 'paint', { at: [x, .02, z + .03], tint: times(F, 1.25) });
      if (!q) { const r = rng(L.seed); let u = -.6; while (u < 3) { const w = .1 + r() * .22; s.add(pane(w, .15), 'paint', { at: [u + w / 2, 2.19, z + .082], tint: times([.55, .45, .25], .25 + r() * .5) }); u += w + .06 + (r() < .2 ? .16 : 0); } for (const x of [.4, 2.7]) s.add(tube([[x, .62, z + .02, .02], [x, .25, z + .02, .02], [x, .58, z + .24, .018]].slice(1), 4), 'iron', { tint: IRON }); } }
    steps(s, q, [-2.4], z); thrown(s, q, -2.6, -3.4, 1); sign(s, q, { x: -1.2, z: z + J.out, y: 2.8, kind: L.sign[0], tint: L.sign[1] }); spout(s, q, { x: -4.3, z: -3.4, nz: -1, y1: 4.95, eave: .3, tint: [.3, .3, .3] });
  });
  return done(crook(l, { ...L, top: 6, by: .08 }));
}

/* ---------------------------------------------------------------- F: smithy, cooperage */
const Fs = { cour_f: { wall: { layer: 'stone', tint: [.42, .40, .35] }, roof: { tint: TILES, sag: .24 }, x: .1, z: .04, seed: 51, sign: null }, cour_f2: { wall: { layer: 'planks', tint: [.21, .19, .17] }, trim: gloss([.3, .28, .24]), foot: { layer: 'brick', tint: [.46, .38, .34], h: .7 }, roof: { tint: STONES, sag: .18 }, x: -.14, z: .06, seed: 57, sign: ['barrel', [.3, .18, .08]] } };
const HAY = { x: 1.7, z: 3.02, y: 3.5, w: 1.25, h: 1.15, zw: 3.3, y0: 3.35, pitch: .95 };
function shellF(id) {
  const plan = H(id), L = Fs[id], look = { ...OLD, ...L, roof: { gable: .1, pitch: .95, over: .36, ...L.roof }, chimneys: id === 'cour_f' ? [stack(3.5, { z: -1.6, w: 1.15, d: 1.0, h: .35, pots: 1, tint: [.42, .36, .33] })] : [stack(-4.2, { w: .7, d: .8, h: .6, pots: 1 })] };
  const l = shell(plan, look); l.forEach((s, q) => {
    dormer(s, q, { ...HAY, door: true, wall: id === 'cour_f' ? [.4, .37, .31] : [.2, .19, .17], roof: L.roof.tint });
    if (q < 2) { s.add(q ? slat(.14, .14, 1.5) : box(.14, .15, 1.5, .015), 'planks', { at: [1.7, 4.72, 3.55], tint: OAK }); s.add(tube([[1.7, 4.7, 4.2, .012], [1.7, 2.9, 4.2, .012]], 3), 'cloth', { tint: [.5, .42, .3] }); if (!q) { s.add(lathe([[0, 0], [.09, .01], [.09, .05], [0, .06]], 8), 'iron', { at: [1.73, 4.62, 4.2], rot: [0, 0, PI / 2], tint: IRON }); s.add(tube([[1.7, 2.92, 4.2, .016], [1.7, 2.76, 4.2, .016], [1.78, 2.7, 4.2, .016], [1.82, 2.8, 4.2, .012]], 4), 'iron', { tint: IRON }); } }
    // the wide door: both leaves thrown back against the wall, a beam over the opening
    if (q < 2) for (const e of [-1, 1]) { const x = 1.7 + e * 2.05; s.add(slat(1.32, 2.3, .06), 'planks', { at: [x, .05, 3.34], tint: (u, y) => times(id === 'cour_f' ? [.32, .24, .17] : [.2, .26, .22], .7 + .4 * smooth(0, .8, y)) }); if (!q) for (const y of [.4, 1.95]) s.add(slat(1.22, .07, .015), 'iron', { at: [x - e * .03, y, 3.38], tint: IRON }); }
    if (q < 2) { s.add(slat(3.4, .27, .13), 'planks', { at: [1.7, 2.36, 3.32], tint: OAK }); lofts(s, q, -4.8, [[3.5, -.6]], look.trim.tint); lofts(s, q, 4.8, [[3.6, .9]], look.trim.tint); } thrown(s, q, -2.7, -3.3, -1); if (L.sign) sign(s, q, { x: -1.9, z: 3.3, y: 2.5, kind: L.sign[0], tint: L.sign[1] });
    // horseshoes nailed up, a ring to tie a horse to
    if (!q) { if (id === 'cour_f') for (let i = 0; i < 6; i++) { const p = []; for (let k = 0; k <= 6; k++) { const a = -.7 + (PI + 1.4) * k / 6; p.push([Math.cos(a) * .075, Math.sin(a) * .085, 0, .014]); } s.add(tube(p, 3), 'iron', { at: [-4.45 + (i % 3) * .24, 1.55 + Math.floor(i / 3) * .28, 3.33], rot: [0, 0, PI + (i % 2 ? .15 : -.1)], tint: [.4, .36, .32] }); } s.add(lathe([[.07, 0], [.085, .012], [.07, .024], [.055, .012], [.07, 0]], 10), 'iron', { at: [-1.35, 1.1, 3.34], rot: [PI / 2 - .2, 0, 0], tint: IRON }); }
  });
  return done(crook(l, { ...L, top: 6, by: .09 }));
}

/* ---------------------------------------------------------------- M: the merchant's */
const Ms = { cour_m: { wall: { layer: 'brick', tint: [.78, .48, .38] }, S: [.66, .62, .52], roof: { tint: SLATES }, seed: 61 } };
const ATTIC = [-3.2, 0, 3.2].map(x => ({ x, z: 3.7, y: 8.62, w: .95, h: 1.0, zw: 4.4, y0: 8, pitch: .85 }));
function shellM(id) {
  const plan = H(id), L = Ms[id], S = L.S, look = { ...OLD, deep: .14, ...L, sash: true, bars: 0, trim: gloss([.62, .60, .52]), sill: stone(S), lintel: { ...stone(S), kind: 'stone', h: .22 }, foot: { layer: 'stone', tint: times(S, .8), h: .6 }, roof: { kind: 'hip', pitch: .85, over: .42, ...L.roof }, chimneys: [stack(-4.9, { w: .7, d: 1.6, h: .5, pots: 3 }), stack(4.9, { w: .7, d: 1.6, h: .5, pots: 3 })] };
  const l = shell(plan, look); l.forEach((s, q) => {
    for (const d of ATTIC) dormer(s, q, { ...d, wall: times(S, .9), roof: L.roof.tint, trim: look.trim.tint });
    if (q === 2) { s.add(slat(11, .3, .3), 'stone', { at: [0, 7.72, 4.45], tint: S }); return; }
    // quoins, courses, a cornice on blocks
    for (const e of [-1, 1]) for (let i = 0; i < (q ? 1 : 11); i++) { const h = q ? 7.5 : .682, w = q ? .43 : i % 2 ? .34 : .52; s.add(slat(w, h - .03, .05), 'stone', { at: [e * (5.42 - w / 2), .6 + i * h * (q ? 1 : .99), 4.41], tint: times(S, .85 + .3 * ((i * 7) % 5) / 5) }); }
    for (const [y, h, o] of [[2.95, .14, .06], [5.4, .12, .05]]) s.add(slat(10.9, h, o), 'stone', { at: [0, y, 4.4 + o / 2], tint: times(S, .9) }); s.add(slat(11.2, .16, .3), 'stone', { at: [0, 7.66, 4.5], tint: S }); s.add(slat(11.35, .1, .42), 'stone', { at: [0, 7.82, 4.54], tint: times(S, 1.05) }); if (!q) for (let i = 0; i < 13; i++) s.add(slat(.2, .13, .14), 'stone', { at: [-5.1 + i * .85, 7.53, 4.47], tint: times(S, .85) });
    // its door: two columns, a hood, three steps worn hollow
    for (const e of [-1, 1]) { s.add(q ? slat(.24, 2.35, .22) : lathe([[.17, 0], [.17, .1], [.13, .16], [.12, .8], [.1, 2.1], [.14, 2.16], [.14, 2.24], [.16, 2.35]], 10), 'stone', { at: [e * .78, .18, 4.62], tint: S }); s.add(slat(.42, .18, .5), 'stone', { at: [e * .78, 0, 4.64], tint: times(S, .8) }); }
    s.add(slat(2.2, .2, .66), 'stone', { at: [0, 2.52, 4.7], tint: S }); s.add(extrude([[-1.16, 0], [1.16, 0], [0, .52]], .6), 'stone', { at: [0, 2.72, 4.7], tint: times(S, 1.04) }); s.add(slat(.95, .3, .03), 'glass', { at: [0, 2.12, 4.41], tint: OLD.glass.tint }); s.add(slat(1.3, .12, .5), 'stone', { at: [0, 0, 4.72], tint: times(S, .85) });
    thrown(s, q, .35, -4.4, 1, [.12, .14, .16], .92, 2.04); for (const x of [-1.05, 5.1]) spout(s, q, { x, z: 4.4, y1: 7.6, eave: .1, tint: [.18, .19, .19] });
  });
  return done(crook(l, { x: .05, z: .07, by: .05, seed: L.seed, top: 9 }));
}

/* ---------------------------------------------------------------- N: the inn */
function shellN() {
  const plan = H('cour_n'), wall = render([.78, .74, .62]), look = { ...OLD, wall, seed: 71, trim: gloss([.13, .16, .13]), roof: { gable: .08, pitch: .86, over: .34, sag: .22, tint: TILES }, chimneys: [stack(-6.9, { w: .95, d: 1.7, h: 1.0, pots: 3 }), stack(2.4, { w: .8, d: 1.1, h: .8, pots: 2 }), stack(7.0, { w: .7, d: 1.3, h: .8, pots: 2 })] };
  const l = shell(plan, look); l.forEach((s, q) => {
    for (const x of [-3.4, 3.3]) dormer(s, q, { x, z: 2.95, y: 5.65, w: 1, h: .85, zw: 3.5, y0: 5.15, pitch: .86, wall: wall.tint, roof: TILES, trim: look.trim.tint });
    // the gallery along its back: posts, floor, boards for a rail, its own bit of roof; the stairs to it end at a wall
    const zf = -3.5, zp = -4.95, G = [.24, .2, .15]; s.add(slat(15, .14, 1.6, true), 'planks', { at: [0, 2.48, -4.27], tint: G }); const R = blank(), f = [[-7.6, 5.32, zf + .1], [7.6, 5.32, zf + .1], [7.6, 4.72, -5.35], [-7.6, 4.72, -5.35]]; face(R, f, [0, 1, 0]); s.add(R, 'slate', { tint: times(TILES, .9) }); const U = blank(); face(U, f.map(p => [p[0], p[1] - .06, p[2]]).reverse(), [0, 1, 0]); s.add(U, 'planks', { tint: times(G, .7) });
    for (const x of [-7.2, -3.6, 0, 3.6]) s.add(slat(.18, 4.8, .18, true), 'planks', { at: [x, 0, zp], tint: OAK }); s.add(slat(11.0, .09, .12, true), 'planks', { at: [-1.75, 3.5, zp], tint: OAK });
    if (q === 2) s.add(pane(11, .85), 'planks', { at: [-1.75, 2.62, zp], rot: [0, PI, 0], tint: times(G, .8) }); else for (let i = 0; i < (q ? 9 : 30); i++) { const w = q ? .6 : .2, x = -7.1 + (i + .5) * 10.8 / (q ? 9 : 30), m = pane(w, .88); for (const a of [0, PI]) s.add(m, 'planks', { at: [x, 2.62, zp], rot: [0, a, 0], tint: times(G, .85 + (i % 3) * .12) }); }
    if (!q) { const N = 11, o = [[7.3, 0], [7.3, 2.5]]; for (let i = N; i > 0; i--) { const x = 7.3 - .9 - 2.6 * (N - i) / N, y = 2.5 * i / N; o.push([x, y], [x, y - 2.5 / N]); } o.push([3.7, 0]); s.add(extrude(o.reverse(), 1.4), 'stone', { at: [0, 0, -4.35], tint: (x, y) => times([.5, .47, .41], .7 + .35 * smooth(0, 1.6, y)) }); } else s.add(extrude([[3.8, 0], [7.3, 0], [7.3, 2.5], [6.4, 2.5]], 1.4), 'stone', { at: [0, 0, -4.35], tint: [.4, .38, .33] });
    s.add(slat(.3, 2.5, 1.5, true), 'brick', { at: [7.42, 2.5, -4.3], tint: [.55, .38, .32] });
    if (q < 2) { s.add(slat(6.5, .32, .1), 'paint', { at: [-1.7, 2.62, 3.53], tint: [.12, .16, .13] }); for (const x of [-5, 1.2, 5.2]) s.add(slat(x === 5.2 ? 1.7 : 2.3, .07, .22), 'planks', { at: [x, .66, 3.58], tint: OAK }); }
    lofts(s, q, -7.5, [[3.3, 1.7, .6, .8], [5.5, .9]], look.trim.tint); lofts(s, q, 7.5, [[3.3, 1.4, .6, .8], [5.6, -.6]], look.trim.tint);
    steps(s, q, [-1.6], 3.5); thrown(s, q, .9, -3.5, -1); sign(s, q, { x: -6.9, z: 3.5, y: 3.25, kind: 'board', tint: [.22, .09, .06] }); sign(s, q, { x: 3.2, z: 3.5, y: 2.6, kind: 'barrel', tint: [.3, .18, .08] }); shutters(s, q, 3.5, [[5.2, 1.4, .73, 1.27, [1], .12]], [.13, .16, .13]); patches(s, 3.5, [[-7.0, 1.4, .5, 1.1], [-3.2, 2.35, .8, .4], [3.1, 4.6, .8, .5]], 13, q); spout(s, q, { x: 7.2, z: 3.5, y1: 5.1, eave: .38, tint: [.2, .2, .2] });
  });
  return done(crook(l, { x: .06, z: .05, by: .1, seed: 73, top: 6 }));
}

/* ---------------------------------------------------------------- the rooms */
const flags = (t = [.44, .41, .36]) => ({ layer: 'stone', tint: t }), boards = (t = [.42, .32, .23]) => ({ layer: 'planks', tint: t }), under = { layer: 'planks', tint: [.34, .27, .2] };
const limed = (t = [.72, .67, .54], seed = 1, damp = .8) => ({ layer: 'render', tint: t, seed, damp }), room = (lining, floor, o = {}) => ({ lining, floor, ceiling: under, skirting: null, ...o }), panelled = (h, t) => ({ h, layer: 'planks', tint: t });
const ROOMS = {
  cour_a: { a: { house: room(limed(), flags()), back: room(limed([.52, .56, .50], 3), boards()) }, b: { house: room(limed([.66, .52, .36], 5), flags([.36, .33, .29])), back: room(limed([.6, .57, .48], 7, 1), boards([.32, .26, .2])) } },
  cour_b: { a: { front: room(limed([.60, .50, .34], 9), boards(), { dado: panelled(1, [.24, .17, .12]) }), back: room(limed([.7, .66, .54], 11), flags()) }, b: { front: room(limed([.44, .48, .46], 13, 1), boards([.3, .25, .2])), back: room(limed([.52, .38, .32], 15, 1), boards([.34, .27, .2])) } },
  cour_g: { a: { way: room(limed([.54, .50, .42], 17, 1), flags([.34, .32, .29])), room: room(limed([.70, .60, .40], 19), boards([.40, .30, .21]), { dado: panelled(.95, [.17, .22, .17]) }) } },
  cour_w: { a: { house: room(limed([.68, .64, .52], 21), flags()), shop: room(limed([.58, .56, .47], 23, 1), boards()) } },
  cour_s: { a: { shop: room(limed([.66, .62, .5], 25), boards([.36, .29, .22])) }, b: { shop: room(limed([.58, .46, .32], 27), boards([.33, .25, .18]), { dado: panelled(1.05, [.19, .14, .1]) }) } },
  cour_f: { a: { shop: room(limed([.36, .33, .29], 29, 1), { layer: 'brick', tint: [.36, .30, .27] }) }, b: { shop: room(limed([.6, .55, .43], 31, 1), flags([.4, .37, .32])) } },
  cour_m: { a: { best: { lining: { layer: 'paper', tint: [.34, .42, .36], seed: 33, damp: .7 }, dado: panelled(1, [.36, .34, .28]), floor: boards([.4, .28, .18]) }, hall: { lining: limed([.62, .58, .48], 35, .4), dado: { h: 1.05, layer: 'paint', tint: [.24, .2, .15] }, floor: flags([.5, .48, .42]) }, dine: { lining: { layer: 'paper', tint: [.56, .20, .16], seed: 37, damp: .6 }, dado: panelled(1, [.2, .13, .085]), floor: boards([.34, .23, .15]) } } },
  cour_n: { a: { tap: room(limed([.70, .56, .32], 39, .6), flags([.40, .36, .31]), { dado: panelled(1.25, [.2, .135, .09]) }), snug: room({ layer: 'paper', tint: [.42, .20, .17], seed: 41, damp: .7 }, boards([.36, .26, .18]), { dado: panelled(1, [.18, .12, .08]) }) } }
};
// Dark beams under the ceiling, all of them one way.
function beams(s, plan, q) {
  if (q === 2 || plan.h > 2.6) return; const X = plan.w / 2 - .4, Z = plan.d - .8, n = Math.round(X * 2 / 1.25), r = rng(plan.w * 10);
  for (let i = 0; i < n; i++) { const x = -X + .55 + i * (2 * X - 1.1) / (n - 1); if (plan.id && plan.id.startsWith('cour_g') && x < -2.8) continue; const h = .15 + r() * .05; s.add(slat(.16, h, Z), 'planks', { at: [x, plan.h - h, 0], tint: times(OAK, .7 + r() * .5) }); }
}
// (The library picks a chair of wood or of steel tube by the house's name: here they are all of wood.)
const OAKEN = (p, v) => { let n = 7; for (const c of p.id) n = (n * 31 + c.charCodeAt(0)) >>> 0; return (n % 9973 + v.charCodeAt(0) * 5) % 2 ? 0 : 1; };
function inside(id, v) {
  const plan = H(id), look = { ...OLD, trim: gloss(id === 'cour_m' ? [.40, .37, .30] : [.17, .13, .1]), papers: ROOMS[id][v], seed: v.charCodeAt(0) + plan.w, ...(id === 'cour_m' ? { ceiling: { layer: 'render', tint: [.6, .57, .48] }, skirting: gloss([.3, .27, .21]), deep: .14 } : {}) };
  return done(tucked(rooms(plan, look, (s, p, q) => { furnish(s, p, q ? 2 : 0, v, { seed: OAKEN(p, v) }); for (const e of plan.insides[v]) if (e.own) { const t = new Shape(); own[e.own](t, e, /hearth|forge|bar/.test(e.own) || !q ? q : 2); s.join(t, { at: [e.x, (e.y || 0) + .03, e.z], rot: [0, e.yaw || 0, 0] }); } beams(s, p, q); }), plan), { reach: 1, dark: .42 });
}

/* ---------------------------------------------------------------- what glows */
// The windows (upstairs in the jetty's own box), the little ones in the roof, the fire on the hearth, the shades of the lamps.
const LEAN = id => As[id] ? { ...As[id], top: 6 } : Bs[id] ? { ...Bs[id], top: 7, by: .1 } : Gs[id] ? { ...Gs[id], top: 5.5 } : Ws[id] ? { ...Ws[id], top: 5.6 } : Ss[id] ? { ...Ss[id], top: 6, by: .08 } : Fs[id] ? { ...Fs[id], top: 6, by: .09 } : Ms[id] ? { x: .05, z: .07, by: .05, seed: Ms[id].seed, top: 9 } : { x: .06, z: .05, by: .1, seed: 73, top: 6 };
// The library's lit curtains hang in folds of a thumb's breadth: k of them made one.
function thrift(s, k) {
  const o = new Shape(); for (const [layer, g] of s.groups) { if (layer !== 'carpet') { o.groups.set(layer, g); continue; } const i = [], touch = (a, b) => Math.hypot(g.p[a * 3] - g.p[b * 3], g.p[a * 3 + 1] - g.p[b * 3 + 1], g.p[a * 3 + 2] - g.p[b * 3 + 2]) < .002, n = g.p.length / 12; for (let a = 0; a < n;) { let b = a; while (b - a < k - 1 && b + 1 < n && touch(b * 4 + 1, b * 4 + 4) && touch(b * 4 + 2, b * 4 + 7)) b++; i.push(a * 4, b * 4 + 1, b * 4 + 2, a * 4, b * 4 + 2, a * 4 + 3); a = b + 1; } o.groups.set(layer, { ...g, i }); }
  return o;
}
function lights(id) {
  const plan = H(id), seed = LEAN(id).seed, odd = rng(seed * 13), deep = Ms[id] ? .14 : .2, l = lit(plan, { deep }, { seed, stands: .16, tint: [1, .58, .22], which: (k, h, up) => up ? odd() < .7 && (h[1] > 3 ? 'net' : true) : true });
  if (plan.jetty) { const up = lit(upper(plan, Bs[id] ? overB : overS), { deep }, { seed: seed + 5, stands: .3, tint: [1, .58, .22], which: () => odd() < .62 }); for (const q of [0, 2]) l[q].join(up[q], { at: [0, plan.jetty.y, plan.jetty.out / 2] }); }
  for (const d of As[id] ? dormersA(id) : Ms[id] ? ATTIC : []) if (odd() < .7) for (const q of [0, 2]) l[q].add(pane(d.w - .14, d.h - .14), 'paint', { at: [d.x, d.y + .07, d.z + .012], tint: [1, .56, .2], glow: q ? .6 : (x, y) => .35 + .45 * smooth(d.y, d.y + d.h, y) });
  crook([l[0], l[2]], LEAN(id)); const v = P.COURT_ROOMS[id]; for (const e of plan.insides[v]) if (e.own === 'hearth' && !e.cold) for (const q of [0, 2]) { const t = new Shape(); fire(t, q); l[q].join(t, { at: [e.x, .03, e.z], rot: [0, e.yaw, 0] }); }
  if (id === 'cour_f') for (const q of [0, 2]) { const t = new Shape(), e = plan.insides.a.find(o => o.own === 'forge'); fire(t, q, 1.5); l[q].join(t, { at: [e.x, .86, e.z + .08] }); }
  const near = thrift(l[0], 2), mid = thrift(l[0], 6); glowShades(near, plan, { variant: v, seed: OAKEN(plan.like ? H(plan.like) : plan, v) }); return [near, mid, l[2]];
}

/* ---------------------------------------------------------------- doors */
const door = (w, h, y0, tint, a = 0) => q => { const s = new Shape(); s.add(q ? slat(w, h, .05, true) : box(w, h, .05, .006), 'planks', { at: [w / 2, y0, 0], tint: (x, y) => times(tint, .65 + .45 * smooth(0, .8, y)) }); if (!q) for (const e of [-1, 1]) for (const k of [.16, .82]) s.add(slat(w * .84, .06, .012), 'iron', { at: [w * .45, y0 + h * k, e * .031], rot: [0, e > 0 ? 0 : PI, 0], tint: IRON }); if (!q) for (const e of [-1, 1]) s.add(tube([[w - .1, y0 + h * .42, e * .03, .012], [w - .1, y0 + h * .42 + .02, e * .07, .012], [w - .1, y0 + h * .42 + .16, e * .07, .012], [w - .1, y0 + h * .42 + .18, e * .03, .012]], 4), 'iron', { tint: IRON }); const o = new Shape(); return o.join(s, { rot: [0, a, 0] }); };
const leaves = {
  cour_leaf: () => levels((s, q) => s.join(door(.91, 2.04, 0, [.30, .23, .17])(q))),
  cour_halves: () => levels((s, q) => { s.join(door(1.02, 1.06, 0, [.17, .24, .21])(q)); s.join(door(1.02, 1.0, 1.08, [.17, .24, .21], -.95)(q)); })
};

/* ---------------------------------------------------------------- */
const parts = {};
for (const [set, make] of [[As, shellA], [Bs, shellB], [Gs, shellG], [Ws, shellW], [Ss, shellS], [Fs, shellF], [Ms, shellM], [{ cour_n: 1 }, shellN]]) for (const id of Object.keys(set)) { parts[id] = () => make(id); parts[id + '_lit_a'] = () => lights(id); }
for (const [id, l] of Object.entries(ROOMS)) for (const v of Object.keys(l)) parts[`${id}_in_${v}`] = () => inside(id, v);
await build({ ...parts, ...leaves, ...things({ arch, barrel, patches, dormer, crook, OLD, TILES }) });
