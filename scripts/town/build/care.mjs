// The Folded Town's clinic and school. Plans: public/town/places-care.js (P.CARE). Tools: ../house.mjs; furniture: ../stuff.mjs.
//   PLAIN_REALM=town node scripts/town/build/care.mjs [care_clinic 'care_school*' ...]
// Every room is drawn from the numbers its walls are solid by. What is made here by hand is what these two houses alone have:
// the operating lamp, the cooler's nine doors, the light boxes, a shadow on a ring of screens; the stage and its curtain,
// lanterns, a blackboard full of strokes, the painted yard.
import { Shape, box, put, face, extrude, tube, cylinder, lathe, normals, split, build, rng, fbm, smooth, lerp, clamp } from '../../plain/kit.mjs';
import { Town, shell, rooms, lit, done, skin, onWall, weathered, slat, pane, turned, rail, roof, chimney, downpipe, band, doorstep, framed } from '../house.mjs';
import { furnish } from '../stuff.mjs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url), P = Town(); require('../../../public/town/parts-stuff.js'); require('../../../public/town/places-care.js');
const { clinic, school } = P.CARE, PI = Math.PI, E = PI / 2, times = (a, k) => a.map(v => v * k), mix = (a, b, k) => a.map((v, i) => lerp(v, b[i], k)), blank = () => ({ p: [], n: [], uv: [], i: [] });

/* ================================================================ tools */
// A box standing on y without the faces nobody sees (no: b, t, k its back, f its front, l, r), at (x, y, z).
function cr(s, w, h, d, x, y, z, layer, tint, { no = 'b', rot, glow, along } = {}) {
  const m = blank(), a = w / 2, c = d / 2, F = { f: [[-a, 0, c], [a, 0, c], [a, h, c], [-a, h, c]], k: [[a, 0, -c], [-a, 0, -c], [-a, h, -c], [a, h, -c]], r: [[a, 0, c], [a, 0, -c], [a, h, -c], [a, h, c]], l: [[-a, 0, -c], [-a, 0, c], [-a, h, c], [-a, h, -c]], t: [[-a, h, c], [a, h, c], [a, h, -c], [-a, h, -c]], b: [[-a, 0, -c], [a, 0, -c], [a, 0, c], [-a, 0, c]] };
  for (const k of 'fkrltb') if (!no.includes(k)) face(m, F[k], along); s.add(m, layer, { at: [x, y, z], rot, tint, glow }); return s;
}
const rod = (s, a, b, r, layer, tint, seg = 4, o = {}) => s.add(tube([[...a, r], [...b, o.r1 ?? r]], seg, { cap: !!o.cap }), layer, { tint, glow: o.glow, sway: o.sway });
const pipe = (s, pts, r, layer, tint, seg = 5) => s.add(tube(pts.map(p => [...p, r]), seg, { cap: false }), layer, { tint });
const turn = (s, profile, seg, x, y, z, layer, tint, o = {}) => s.add(lathe(profile, seg, { hard: o.hard ?? 50 }), layer, { at: [x, y, z], rot: o.rot, scale: o.scale, tint, glow: o.glow });
const both = m => { const k = m.p.length / 3, o = { p: [...m.p, ...m.p], n: [...m.n, ...m.n.map(v => -v)], uv: [...m.uv, ...m.uv], i: m.i.slice() }; for (let q = 0; q < m.i.length; q += 3) o.i.push(m.i[q] + k, m.i[q + 2] + k, m.i[q + 1] + k); return o; };
const poly = pts => face(blank(), pts.map(([x, y]) => [x, y, 0])), oval = (rx, ry, n = 10, x = 0, y = 0) => poly(Array.from({ length: n }, (_, i) => { const a = i / n * PI * 2; return [x + Math.cos(a) * rx, y + Math.sin(a) * ry]; }));
const flat = (w, d) => face(blank(), [[-w / 2, 0, d / 2], [w / 2, 0, d / 2], [w / 2, 0, -d / 2], [-w / 2, 0, -d / 2]]);
// A strip along [[x, y, half its width], ...] in the plane one looks at: ribs, a snake, a chalk line.
function ribbon(pts) { const m = blank(); for (let i = 0; i < pts.length; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, ny = (b[0] - a[0]) / l, [x, y, w] = pts[i]; m.p.push(x - nx * w, y - ny * w, 0, x + nx * w, y + ny * w, 0); m.n.push(0, 0, 1, 0, 0, 1); m.uv.push(x - nx * w, y - ny * w, x + nx * w, y + ny * w); if (i) { const k = i * 2; m.i.push(k - 2, k, k + 1, k - 2, k + 1, k - 1); } } return m; }
const ringOf = (r, w, n, from = 0, to = PI * 2) => ribbon(Array.from({ length: n + 1 }, (_, i) => { const a = lerp(from, to, i / n); return [Math.cos(a) * r, Math.sin(a) * r, w]; }));
const FLOOR = { rot: [-E, 0, 0] };
// Cloth over a grid: fn(u, v) -> [x, y, z].
function cloth(fn, nu, nv, w = 1, h = 1) { const m = blank(); for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { m.p.push(...fn(i / nu, j / nv)); m.n.push(0, 1, 0); m.uv.push(i / nu * w, j / nv * h); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1; m.i.push(a, b, c + 1, a, c + 1, c); } return normals(m, 80); }

// The rooms of one set: the plan with only the walls, holes and zones that belong to them, and their own ceiling.
function part(plan, set) {
  const { h, zones: ids } = plan.sets[set], zones = plan.zones.filter(z => ids.includes(z[0])), on = (axis, at, t, u, side) => zones.some(([, x0, z0, x1, z1]) => { const v = at + side * (t / 2 + .05); return axis === 'x' ? v > z0 && v < z1 && u > x0 && u < x1 : v > x0 && v < x1 && u > z0 && u < z1; });
  const cut = w => { const [axis, at, a, b, t, holes = [], more] = w, keep = holes.filter(o => on(axis, at, t, o[0], 1) || on(axis, at, t, o[0], -1)); let near = keep.length > 0; for (let i = 0; i <= 12 && !near; i++) { const u = lerp(a + .1, b - .1, i / 12); near = on(axis, at, t, u, 1) || on(axis, at, t, u, -1); } return near ? [axis, at, a, b, t, keep, more] : null; };
  return { ...plan, id: `care_${plan.id}_${set}`, h, zones, out: plan.out.map(cut).filter(Boolean), in: plan.in.map(cut).filter(Boolean), insides: { a: plan.insides[set] }, lamps: [] };
}
{ const say = (plan) => { for (const l of P.cramped({ ...plan, insides: { a: Object.values(plan.insides).flat().concat(plan.loose) } })) console.warn(plan.id, l); }; say(clinic); say(school); }

// From far off: walls as plain boxes with their windows laid on, no holes. walls: [w, h, d, x, z, tint, layer].
function farPanes(s, plan, glass, frame) {
  for (const [axis, at, , , t, holes = []] of plan.out) for (const [u, w, y0, y1, kind] of holes) { const side = Math.sign(at); s.add(pane(w + .1, y1 - y0 + .1), kind === 'door' ? 'paint' : 'glass', { ...onWall(axis, at, u, Math.max(0, y0 - .05), side, t / 2 + .03), tint: kind === 'door' ? frame : glass }); }
  for (const [i, u, w, y0, y1] of plan.up) { const [axis, at, , , t] = plan.out[i], side = Math.sign(at); s.add(pane(w + .1, y1 - y0 + .1), 'glass', { ...onWall(axis, at, u, y0 - .05, side, t / 2 + .03), tint: glass }); }
}

/* ================================================================ the clinic */
const TILE = [.92, .93, .84], BRICK = [.78, .56, .44], STEEL = [.40, .47, .43], CONC = [.72, .71, .66], IVORY = [.66, .64, .52], SAGE = [.20, .33, .27], CHROME = [1.5, 1.6, 1.7], ENAMEL = [.74, .75, .70], OPAL = [.95, .93, .86], DARK = [.05, .05, .05], LINEN = [1.3, 1.3, 1.25];
// (two windows upstairs have burnt out: the bricks over them are black)
const brickwork = weathered(BRICK, { h: 6.6, seed: 61 }), burnt = (x, y, z) => { const k = Math.max(...[-15, -11.9].map(u => smooth(1.9, .5, Math.abs(x - u)) * smooth(3.9, 5.3, y))); return mix(brickwork(x, y, z), [.035, .03, .03], .92 * k); };
function clinicShell() {
  const look = { wall: { layer: 'brick', tint: BRICK }, foot: { layer: 'concrete', tint: [.42, .42, .4], h: .3 }, trim: { layer: 'paint', tint: STEEL }, sill: { layer: 'concrete', tint: times(CONC, .9) }, glass: { layer: 'glass', tint: [.8, .9, .95] }, boards: { layer: 'planks', tint: [.5, .44, .36] }, bars: -2, lintel: null, roof: { kind: 'flat', parapet: .55, layer: 'concrete', tint: [.3, .3, .3] }, chimneys: [], core: [.14, .16, .14], seed: 61, walls: [{ layer: 'brick', tint: BRICK, paint: burnt }] };
  const T = 6.6, near = shell({ ...clinic, up: clinic.up.filter(o => !o[0]), storeys: 2, eaves: T, cell: 2.4 }, look).slice(0, 2), l = [...near, new Shape()];
  { const s = l[2]; s.add(slat(34, 7.1, 24, true), 'brick', { tint: times(BRICK, .8) }); cr(s, 34.08, 2.75, 24.08, 0, 0, 0, 'lino', times(TILE, .62), { no: 'bt' }); farPanes(s, clinic, [.8, .9, 1], [.12, .14, .13]); }
  l.forEach((s, q) => {
    // Below, white tile gone grey, cut round the same windows; between the storeys and over the windows, bands of concrete that run right round.
    if (q < 2) for (const [axis, at, a, b, t, holes = []] of clinic.out) { const side = Math.sign(at), runs = holes.filter(h => h[2] > .3); s.add(skin(axis, at, a - .02 * 1, b + .02, .3, 2.78, side, t / 2 + .022, holes.map(h => [h[0], h[1] + .02, h[2] - .08, h[3] + .01]), q ? 9 : 1.5, {}), 'lino', { tint: q ? times(TILE, .74) : weathered(TILE, { h: 3.6, seed: 5, foot: .7, soot: .35, holes: runs, axis, streaks: .55 }) }); }
    if (q < 2) for (const [i, u, w, y0, y1] of clinic.up) if (i) { const [axis, at, , , t] = clinic.out[i], side = Math.sign(at), on = (y, o) => onWall(axis, at, u, y, side, t / 2 + o); s.add(framed(w + .12, y1 - y0 + .12, .08, .07), 'paint', { ...on(y0 - .06, .035), tint: STEEL }); s.add(pane(w, y1 - y0), 'glass', { ...on(y0, .012), tint: [.8, .9, .95] }); for (const k of [1, 2]) s.add(pane(w, .045), 'paint', { ...on(lerp(y0, y1, k / 3), .03), tint: STEEL }); }
    const ringed = (y, h, out, tint) => { cr(s, 34 + out * 2, h, out, 0, y, 12 + out / 2, 'concrete', tint, { no: q === 2 ? 'btklr' : 'kb' }); cr(s, 34 + out * 2, h, out, 0, y, -12 - out / 2, 'concrete', tint, { no: q === 2 ? 'btflr' : 'fb' }); for (const e of [-1, 1]) cr(s, out, h, 24, e * (17 + out / 2), y, 0, 'concrete', tint, { no: 'fkb' }); };
    const stain = q ? times(CONC, .82) : (x, y, z) => times(CONC, .62 + .42 * smooth(-.5, .6, fbm(x * .5, y * 1.5, z * .5, 7, 3)));
    ringed(2.78, .34, .07, stain); ringed(3.72, .2, .09, stain); ringed(5.36, .22, .09, stain); if (q < 2) ringed(7.02, .16, .14, stain);
    // The stairs' tall window over the door, in a frame of concrete that stands proud of the front.
    if (q < 2) { for (const e of [-1, 1]) cr(s, .26, 3.1, .3, e * 1.45, 3.12, 12.12, 'concrete', stain, { no: 'bk' }); cr(s, 3.4, .28, .42, 0, 6.12, 12.16, 'concrete', stain, { no: 'k' }); }
    // Porch: a slab with a round nose on two columns, letting water through where it has cracked; the globe is a part of its own.
    if (q < 2) { const nose = [[-2.9, 0], [2.9, 0], [2.9, 2.1]], n = q ? 3 : 8; for (let i = 1; i < n; i++) { const a = i / n * PI; nose.push([Math.cos(a) * 2.9, 2.1 + Math.sin(a) * .85]); } nose.push([-2.9, 2.1]); s.add(extrude(nose, .22), 'concrete', { at: [0, 2.93, 11.98], rot: [E, 0, 0], scale: [1, 1, 1], tint: stain }); }
    else cr(s, 5.8, .22, 2.9, 0, 2.82, 13.4, 'concrete', times(CONC, .8), { no: 'k' });
    for (const e of [-1, 1]) q === 2 ? cr(s, .24, 2.82, .24, e * 2.45, 0, 14.3, 'paint', [.5, .5, .44], { no: 'bt' }) : turn(s, [[.17, 0], [.17, .12], [.115, .16], [.115, 2.84]], q ? 6 : 12, e * 2.45, 0, 14.3, 'paint', (x, y) => times([.62, .62, .55], .6 + .4 * smooth(0, .9, y)));
    if (q < 2) { rod(s, [0, 2.82, 14], [0, 2.5, 14], .02, 'paint', DARK, 4); turn(s, [[.03, .1], [.09, .06], [.1, 0]], 8, 0, 2.5, 14, 'paint', [.2, .22, .2]); s.add(q ? slat(5.2, .07, 2.7) : box(5.2, .07, 2.7, .012), 'concrete', { at: [0, 0, 13.4], tint: [.62, .61, .57] }); }
    // The ambulances' bay: a thinner slab, longer than it need be, on two steel posts, a strip of light under it that is dead.
    cr(s, 5.5, .24, 8.8, 19.8, 3.12, 2.35, 'concrete', stain, { no: q === 2 ? 'l' : 'l' }); if (q < 2) { cr(s, 5.6, .07, 8.9, 19.8, 3.36, 2.35, 'slate', [.36, .36, .36], { no: 'b' }); cr(s, .14, .07, 4.6, 19.6, 3.05, 2.35, 'paint', [.4, .42, .4], { no: 't' }); }
    for (const v of [-1.5, 6.2]) q === 2 ? cr(s, .14, 3.12, .14, 22.3, 0, v, 'iron', [.5, .5, .5], { no: 'bt' }) : (cr(s, .13, 3.12, .13, 22.3, 0, v, 'iron', [.62, .66, .62], { no: 'bt' }), cr(s, .34, .9, .34, 22.3, 0, v, 'paint', (x, y) => Math.floor(y * 5) % 2 ? [.55, .42, .06] : DARK, { no: 'b' }));
    if (q < 2) for (const v of [1, 3.6]) cr(s, .18, .22, .12, 17.16, .5, v, 'paint', DARK, { rot: [0, E, 0] });          // (rubber where the trolleys hit the wall)
    // On its roof: the stairs' head, a water tank on legs, vents that smoke no more, a lift's housing with its door open on nothing.
    cr(s, 6.4, 2.3, 5, 1.2, 7, 3.2, 'brick', times(BRICK, .72)); cr(s, 6.8, .18, 5.4, 1.2, 9.3, 3.2, 'concrete', times(CONC, .7)); cr(s, 4.4, 1.6, 3, -10, 7.55, -4, 'iron', [.62, .66, .66]); if (q < 2) { cr(s, .9, 1.9, .05, 2.6, 7.05, 5.73, 'paint', DARK, { no: 'kb' }); for (const [x, z] of [[-11.9, -5.2], [-8.1, -5.2], [-11.9, -2.8], [-8.1, -2.8]]) cr(s, .16, .5, .16, x, 7.1, z, 'iron', [.5, .5, .5], { no: 'bt' }); }
    for (const [x, z] of [[8, -6], [9.6, -6], [12.6, 2], [-4.4, 6.5]]) if (q < 2) turn(s, [[.16, 0], [.16, .9], [.3, .92], [.3, 1.02], [0, 1.22]], q ? 5 : 8, x, 7.05, z, 'iron', [.6, .6, .6]);
    turn(s, q === 2 ? [[.5, 0], [.42, 4.6]] : [[.52, 0], [.42, 4.2], [.52, 4.25], [.5, 4.6], [.3, 4.6]], q === 2 ? 4 : 9, 13.8, 6.9, -9.4, 'brick', (x, y) => times([.6, .42, .34], 1 - .6 * smooth(9.5, 11.5, y)));      // the boiler's flue
    // Pipes, the coal hole, air bricks; what has burnt out of one window upstairs.
    if (q < 2) { for (const [x, z, nz] of [[-16.6, 12.08, 1], [10.2, 12.08, 1], [-12, -12.08, -1], [1.4, -12.08, -1], [10.4, -12.08, -1]]) downpipe(s, { x, z, nz, y1: 6.95, eave: .16, r: .05, tint: [.36, .38, .36] }, nz > 0 ? q : 1); }
    if (!q) { for (let i = 0; i < 10; i++) { const x = -15.6 + i * 3.4; if (Math.abs(x) > 2) cr(s, .24, .1, .02, x, .4, 12.2, 'paint', DARK, { no: 'kb' }); } }
    // A low wall to the street, gone in two places, between piers.
    for (const e of [-1, 1]) { const n = q ? 1 : 6, L = 15.3 / n; for (let i = 0; i < n; i++) { const gone = !q && (e < 0 ? i === 2 : i === 5), h = gone ? .55 : .8, x = e * (1.95 + (i + .5) * L); if (q === 2) { cr(s, 15.3, .9, .24, x, 0, 26.8, 'brick', times(BRICK, .8), { no: 'blr' }); continue; } s.add(gone ? split(slat(L, h, .22, true), 1) : slat(L, h, .22, true), 'brick', { at: [x, 0, 26.8], tint: weathered(times(BRICK, .92), { h: 3, seed: 9 }) }); if (!gone) cr(s, L + .002, .1, .32, x, .8, 26.8, 'concrete', stain, { no: 'lr' }); } }
    for (const x of [-1.75, 1.75, 17.1, 22.9]) { cr(s, .46, 1.25, .46, x, 0, 26.8, 'brick', times(BRICK, .9)); cr(s, .58, .14, .58, x, 1.25, 26.8, 'concrete', times(CONC, .9), { no: '' }); }
  });
  return done(l, { reach: 1.8 });
}

/* ---------------------------------------------------------------- its rooms */
const gloss = t => ({ layer: 'paint', tint: t }), tiled = (t, seed = 1, damp = .5) => ({ layer: 'lino', tint: t, seed, damp }), CEIL = { layer: 'paint', tint: [.60, .60, .53] }, floorOf = (t, layer = 'lino') => ({ layer, tint: t }), low = (t, h = 1.45, layer = 'paint') => ({ h, layer, tint: t, rail: times(t, .35) }), SKIRT = { layer: 'paint', tint: [.08, .09, .08] };
const wards = { lining: gloss(IVORY), dado: low(SAGE), floor: floorOf([.40, .36, .28]), ceiling: CEIL, skirting: SKIRT }, corridor = { lining: gloss([.60, .60, .48]), dado: low([.24, .36, .29]), floor: floorOf([.46, .44, .36]), ceiling: CEIL, skirting: SKIRT }, white = { lining: tiled([.80, .86, .80]), floor: floorOf([.52, .54, .50]), ceiling: CEIL, skirting: null };
const CLINIC = { bars: -2, trim: gloss(STEEL), glass: { layer: 'glass', tint: [.8, .9, .95] }, boards: { layer: 'planks', tint: [.5, .44, .36] }, seed: 62, papers: {
  ward: wards, wait: { ...wards, lining: gloss([.68, .62, .46]), dado: low([.36, .25, .14]) }, disp: { ...wards, dado: low([.7, .72, .62], 1.45, 'lino') }, xray: { ...wards, lining: gloss([.26, .32, .33]), dado: low([.10, .14, .15]) }, corr: corridor, corr2: corridor, corr3: corridor, theatre: white, mort: { ...white, lining: tiled([.66, .74, .72], 4, 1) },
  dark: { ...wards, lining: gloss([.50, .56, .50]) }, laundry: { lining: gloss([.52, .54, .47]), dado: low([.76, .78, .70], 1.6, 'lino'), floor: floorOf([.40, .40, .36], 'concrete'), ceiling: CEIL, skirting: null }, pass: corridor, plant: { lining: { layer: 'brick', tint: [.62, .54, .46] }, floor: floorOf([.34, .33, .31], 'concrete'), ceiling: { layer: 'concrete', tint: [.4, .39, .36] }, skirting: null }, desk: { ...wards, lining: gloss([.62, .56, .40]) }
} };
// (Shelves of files, stoves, crates in a dark corner: what few will bend over is drawn a level coarser even near by.)
const DULL = /^(filing|bookcase|shelves_(files|tins|bare)|crates?|workbench|barrel|larder|lockers|table_long|basin|bucket|box|cups|sacks|shoes|mangle|sink|bench|wheelchair|wardrobe|suitcase|mattress|cupboard_wall|safe|screen|desk_office|boxes|chair_office|cabinet_glass)$/;
const inside = (plan, look, set, more) => () => {
  const p = part(plan, set), seen = {}, dull = e => { const n = seen[e.stuff] = (seen[e.stuff] || 0) + 1; return DULL.test(e.stuff) && !(e.stuff === 'desk_office' && set === 'front' && n === 1) || n > 1 && /^(cabinet_glass|cooker|plates|pans|bottles)$/.test(e.stuff) || set === 'hall' && e.stuff === 'piano'; }, all = p.insides.a, plain = all.filter(dull), fine = all.filter(e => !plain.includes(e)); p.cell = 2.5; p.insides = { a: all, fine, plain };
  // (from afar a room is one colour from floor to ceiling: a dado is as many triangles again)
  const far = { ...look, papers: Object.fromEntries(Object.entries(look.papers).map(([k, v]) => [k, v.dado ? { ...v, dado: null, lining: { ...v.lining, tint: mix(v.lining.tint, v.dado.tint, .4) } } : v])) };
  const draw = (s, pl, q) => { if (q) furnish(s, pl, q, 'a', { lights: false }); else { furnish(s, pl, 0, 'fine', { lights: false }); furnish(s, pl, 1, 'plain', { lights: false }); } more(s, q); };
  return done([...rooms(p, look, (s, pl, q) => q < 2 && draw(s, pl, q)).slice(0, 2), rooms(p, far, (s, pl, q) => q === 2 && draw(s, pl, q))[2]], { reach: 1.1, dark: .42 });
};
// An opal globe under the ceiling; dead ones are part of the room.
const globe = (s, q, x, z, y = 2.45, top = 3) => { if (q === 2) return; if (!q) rod(s, [x, top, z], [x, y + .16, z], .012, 'paint', [.3, .3, .28], 3); turn(s, [[.06, .17], [.07, .13], [.16, .08], [.18, 0], [.14, -.11], [0, -.17]].reverse(), q ? 5 : 8, x, y, z, 'paint', [.52, .52, .46], { hard: 80 }); };

function bones(s, q, x, y, z, w, h, kind, on) {        // one X-ray on its box: the film dark, what it shows pale. Never a whole body.
  const at = dz => ({ at: [x, y, z - dz * 2], rot: [0, PI, 0] }), B = on ? [.62, .86, 1] : [.26, .3, .32], add = (m, d = .012, t = B, g = .2) => s.add(m, 'paint', { ...at(d), tint: t, glow: on ? g : 0 }), r = rng(kind * 7 + 3), H = h / 2; add(poly([[-w / 2, -H], [w / 2, -H], [w / 2, H], [-w / 2, H]]), .006, on ? [.05, .10, .14] : [.03, .035, .04], .10); if (q === 2) return; if (q) { add(oval(w * .3, H * .7, 8), .01, times(B, .5), .4); return; }
  if (kind === 0) {                                       // a chest: more ribs than there should be
    for (let i = 0; i < 12; i++) add(poly([[-.022, H * .86 - i * h * .072], [-.018, H * .86 - i * h * .072 - .03], [.018, H * .86 - i * h * .072 - .03], [.022, H * .86 - i * h * .072]].reverse().map(p => [-p[0], p[1]])));
    for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { const y0 = H * .76 - i * h * .085, k = w * (.27 + .13 * Math.sin((i + 1.4) / 10 * PI)), pts = Array.from({ length: 6 }, (_, j) => { const t = j / 5; return [e * (.03 + k * Math.sin(t * 1.75)), y0 + .02 * Math.sin(t * 3) - .13 * t * t, .008 * (1 - t * .45)]; }); add(ribbon(e > 0 ? pts : pts.reverse()), .012, times(B, .72 + r() * .3)); }
  } else if (kind === 1) for (const e of [-1, 1]) {        // two hands, held up; the fingers have a joint too many
    const cx = e * w * .24; for (let i = 0; i < 6; i++) add(oval(.013, .011, 5, cx + (i % 3 - 1) * .026, -H * .62 + (i > 2 ? .026 : 0))); for (let f = 0; f < 5; f++) { const a = (f - 2) * .2 + (f === 0 ? -.25 : 0) * 1, l = [.2, .29, .32, .3, .24][e > 0 ? f : 4 - f]; let px = cx + (f - 2) * .021, py = -H * .46; for (let j = 0; j < 5; j++) { const d = l * [.36, .22, .17, .14, .1][j], qx = px + Math.sin(a) * d, qy = py + Math.cos(a) * d; add(ribbon([[px, py + .004, .009 - j * .001], [(px + qx) / 2, (py + qy) / 2, .005], [qx, qy - .004, .008 - j * .001]])); px = qx + Math.sin(a) * .007; py = qy + Math.cos(a) * .007; } } for (const o of [-.018, .018]) add(ribbon([[cx + o, -H * .72, .011], [cx + o * 1.2, -H * .97, .009]]), .012, times(B, .8)); }
  else if (kind === 2) {                                   // a head from the front, its mouth wider open than a mouth goes
    add(oval(w * .27, H * .42, 14, 0, H * .34), .009, times(B, .62)); add(oval(w * .2, H * .3, 12, 0, H * .42), .012, times(B, .82)); for (const e of [-1, 1]) { add(oval(w * .072, H * .1, 8, e * w * .105, H * .2), .016, [.02, .04, .06], .1); add(ribbon([[e * w * .2, H * .02, .012], [e * w * .19, -H * .42, .014], [e * w * .1, -H * .74, .018]].sort((a, b) => e * (b[1] - a[1]))), .012, times(B, .8)); } add(ribbon([[-w * .11, -H * .74, .018], [w * .11, -H * .74, .018]]), .012, times(B, .85)); add(oval(.018, .03, 5, 0, H * .06), .016, [.02, .04, .06], .1);
    for (let i = 0; i < 8; i++) for (const [ty, th] of [[-H * .1, .035], [-H * .66, .03]]) add(poly([[(i - 4) * .021 + .003, ty], [(i - 3) * .021 - .003, ty], [(i - 3) * .021 - .004, ty + th], [(i - 4) * .021 + .004, ty + th]]), .016, B, .28);
  } else { for (const [o, k, b] of [[-.05, 1, 0], [.045, .62, .5]]) for (const [y0, y1] of b ? [[-.86, .04], [.12, .86]] : [[-.86, .86]]) { const sh = y0 > 0 ? .035 : 0; add(ribbon([[o + sh, y0 * H, .03 * k], [o + sh, (y0 + .1) * H, .018 * k], [o + sh * 1.3, (y0 + y1) / 2 * H, .015 * k], [o + sh * 1.8, (y1 - .1) * H, .019 * k], [o + sh * 2, y1 * H, .032 * k]])); } }      // two long bones, one broken and not set
}
const BOXES = [[11.75, 3], [12.8, 0], [13.85, 2], [14.9, 1]], FILM = [.96, 1.2], BOX_Y = 1.62;
function lightBoxes(s, q, on) { for (const [x, kind] of BOXES) { if (!on) { cr(s, 1.04, 1.32, .1, x, BOX_Y - .66, 11.65, 'paint', ENAMEL, { no: 'k' }); } s.add(poly([[-.48, -.6], [.48, -.6], [.48, .6], [-.48, .6]]), 'paint', { at: [x, BOX_Y, 11.594 - (on ? .035 : 0)], rot: [0, PI, 0], tint: on ? [.5, .8, 1] : [.4, .46, .48], glow: on ? .2 : 0 }); bones(s, on ? q : 1, x, BOX_Y, 11.592 - (on ? .037 : 0), FILM[0] - .16, FILM[1] - .06, kind, on); } }

function clinicFront(s, q) {
  // The dispensary's hatch has a grille of upright bars, let down to a hand's height; over it the box that calls the next number: blank.
  if (!q) { for (let i = 0; i < 13; i++) rod(s, [5.2, 1.22, 6.6 + i * .133], [5.2, 2.05, 6.6 + i * .133], .008, 'paint', CHROME, 3); cr(s, .05, .04, 1.7, 5.2, 1.2, 7.4, 'paint', CHROME, { no: '' }); }
  if (q < 2) { cr(s, .12, .34, 1.1, 5.06, 2.2, 7.4, 'paint', [.16, .17, .15], { no: 'r' }); for (const v of [7.13, 7.67]) s.add(pane(.44, .24), 'glass', { at: [4.996, 2.25, v], rot: [0, -E, 0], tint: [.3, .12, .08] }); }
  // Numbered tickets with no numbers: the drum they are drawn from, one hanging out, and those people let fall.
  turn(s, [[.17, 0], [.16, .03], [.03, .05], [.03, .98]], q ? 5 : 8, 3.75, .03, 10.2, 'paint', [.16, .18, .16]); if (q < 2) { cr(s, .24, .22, .16, 3.75, 1, 10.2, 'paint', [.40, .07, .05], { no: '' }); cr(s, .07, .14, .006, 3.67, .92, 10.18, 'paper', [1.1, 1.05, .9], { no: '', rot: [0, -E, .1] }); }
  if (!q) { const r = rng(5); for (let i = 0; i < 26; i++) { const x = -5 + r() * 9.4, z = 4 + r() * 7.4; s.add(flat(.055, .1), 'paint', { at: [x, .042, z], rot: [0, r() * 6, 0], tint: times([.9, .86, .72], .7 + r() * .4) }); } }
  // Rails over the beds, a curtain drawn half round the one that is taken; temperature boards at each bed's foot, their lines all falling.
  if (q < 2) { pipe(s, [[-16.6, 2.3, 9.4], [-9.4, 2.3, 9.4], [-9.2, 2.3, 9.6], [-9.2, 2.3, 11.6]], .014, 'paint', CHROME, q ? 3 : 5); s.add(both(cloth((u, v) => [-11.95 + .06 * Math.sin(u * 31), .5 + v * 1.78, 9.45 + u * 1.5], q ? 4 : 16, 1, 2, 1.8)), 'cloth', { tint: (x, y) => times([.62, .82, .74], .7 + .3 * smooth(.4, 1.6, y)) }); }
  if (!q) for (const [x, z, e] of [[-15.7, 5.78, 1], [-13.2, 5.78, 1], [-10.7, 5.78, 1], [-15.7, 9.6, -1], [-13.2, 9.6, -1], [-10.6, 9.6, -1]]) { const o = { at: [x, .52, z + e * .03], rot: [-e * .12, e > 0 ? 0 : PI, 0] }; s.add(slat(.26, .34, .012, true), 'planks', { ...o, tint: [.9, .66, .44] }); s.add(pane(.23, .29), 'paint', { at: [x, .54, z + e * .042], rot: o.rot, tint: [.82, .8, .72] }); s.add(ribbon([[-.1, .22, .004], [-.05, .24, .004], [-.01, .17, .004], [.04, .19, .004], [.1, .03, .004]]), 'paint', { at: [x, .55, z + e * .056], rot: o.rot, tint: [.4, .03, .02] }); }
  // The X-ray room: a couch, the tube on its arm looking down at it, a lead screen with a slot, the light boxes on the end wall.
  cr(s, .72, .06, 2, 13.7, .78, 8.6, 'paint', [.12, .13, .12], { no: '' }); cr(s, .34, .78, 1.3, 13.7, 0, 8.6, 'paint', ENAMEL, { no: 'bt' }); turn(s, [[.26, 0], [.24, .06], [.06, .08], [.06, 2.75]], q ? 5 : 8, 11.5, .02, 10.1, 'paint', [.5, .52, .48]); if (q < 2) { rod(s, [11.5, 1.9, 10.1], [13.5, 1.95, 8.8], .045, 'paint', [.5, .52, .48], q ? 4 : 6, { cap: true }); turn(s, [[0, 0], [.13, .02], [.16, .1], [.16, .34], [.1, .42], [0, .42]], q ? 5 : 9, 13.55, 1.62, 8.75, 'paint', [.12, .13, .13]); turn(s, [[.09, -.12], [.13, 0]], q ? 5 : 8, 13.55, 1.62, 8.75, 'paint', [.5, .42, .2]); }
  lightBoxes(s, q, false);
}
function clinicHall(s, q) {
  for (const x of [-7.8, 3.6, 8, 15.4]) globe(s, q, x, 2.3); if (q === 0) for (const x of [-1, 13]) rod(s, [x, 3, 2.3], [x, 2.6, 2.3], .012, 'paint', [.3, .3, .28], 3);
  // The theatre. A lamp a metre across hangs so low over the table that nobody could work under it.
  const X = -13.5, Z = 2.05, n = q === 2 ? 6 : q ? 8 : 18; if (q < 2) pipe(s, [[X - .2, 3, Z - .7], [X - .2, 2.5, Z - .7], [X, 2.2, Z - .1], [X, 1.98, Z]], .035, 'paint', CHROME, q ? 4 : 6);
  turn(s, q === 2 ? [[.58, 0], [0, .32]] : [[.56, 0], [.58, .05], [.5, .2], [.2, .3], [0, .32]], n, X, 1.7, Z, 'paint', [.5, .54, .52]); s.add(put(oval(.55, .55, n), { rot: [E, 0, 0] }), 'paint', { at: [X, 1.71, Z], tint: [.1, .12, .12] });
  if (q < 2) turn(s, [[.3, 0], [.28, .06], [.12, .1], [.1, .6], [.2, .66]], q ? 5 : 9, X, .03, Z, 'paint', [.42, .45, .43]); cr(s, 1.95, .1, .56, X, .84, Z, 'paint', [.07, .09, .08], { no: '' }); cr(s, .36, .08, .4, X - .78, .94, Z, 'paint', [.07, .09, .08]); if (q < 2) { s.add(cloth((u, v) => { const x = -.55 + u * 1.5, z = (.5 - v) * .74, d = Math.max(0, Math.abs(z) - .29); return [X + x, .955 - d * 3.4 + .012 * Math.sin(u * 17 + v * 5), Z + z * (1 - d * .8)]; }, q ? 3 : 12, 6), 'cloth', { tint: (x, y, z) => mix([.42, .66, .54], [.18, .05, .04], .85 * smooth(.32, .1, Math.hypot((x - X - .1) * .8, z - Z))) }); for (const [u, e] of [[-.5, 1], [-.1, -1], [.5, 1]]) s.add(ribbon([[0, 0, .022], [.02, -.2, .022], [-.01, -.42, .02]]), 'cloth', { at: [X + u, .86, Z + e * .3], rot: [0, e > 0 ? 0 : PI, 0], tint: [.5, .32, .2] }); }
  // white overalls on their hooks, and gowns that hang as if there were shoulders in them
  if (q < 2) { cr(s, 2, .09, .03, -12.2, 1.72, -3.5, 'planks', [.8, .56, .36], { no: 'kb' }); for (const [x, k] of [[-12.95, 1], [-12.4, .92], [-11.75, 1.04]]) s.add(cloth((u, v) => { const a = (u - .5) * PI, w = lerp(.21, .17, v) * k * (v > .93 ? .55 : 1); return [x + Math.sin(a) * w, 1.72 - (1 - v) * 1.12 * k, -3.48 + Math.cos(a) * .13 + .012 * Math.sin(u * 20)]; }, q ? 4 : 9, 4), 'cloth', { tint: (px, y) => times([.58, .82, .72], .62 + .4 * smooth(.5, 1.4, y)) }); }
  // The cooler: nine square doors in steel frames; the one in the middle of the lowest row has been opened, from whichever side.
  const K = [-16.7, -7.7], D = 1, W3 = .92, H3 = .66; cr(s, D, 2.18, W3 * 3 + .1, K[0] + D / 2, .02, K[1], 'paint', [.62, .66, .64], { no: 'bl' });
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    const z = K[1] + (i - 1) * W3, y = .12 + j * (H3 + .03), F = K[0] + D, ajar = i === 1 && j === 1; if (q === 2) { s.add(pane(W3 - .12, H3 - .08), 'paint', { at: [F + .02, y, z], rot: [0, E, 0], tint: ajar ? DARK : [.8, .84, .82] }); continue; }
    if (ajar) { s.add(pane(W3 - .12, H3 - .06), 'paint', { at: [F + .006, y, z], rot: [0, E, 0], tint: [.012, .014, .014] }); const m = new Shape(); m.add(q ? slat(W3 - .1, H3 - .06, .07, true) : box(W3 - .1, H3 - .06, .07, .014), 'paint', { at: [(W3 - .1) / 2, 0, 0], tint: [.86, .9, .88] }); s.join(m, { at: [F + .05, y, z + (W3 - .1) / 2], rot: [0, E - .75, 0] }); cr(s, .5, .03, .56, F + .2, y + .06, z, 'paint', [.56, .6, .58], { no: '' }); if (!q) s.add(both(cloth((u, v) => [F + .03 + v * .4, y + .1 + .015 * Math.sin(u * 9) - (v > .85 ? (v - .85) * 1.5 : 0), z + .26 - u * .5], 6, 6)), 'cloth', { tint: LINEN }); continue; }
    s.add(q ? slat(W3 - .1, H3 - .06, .07) : box(W3 - .1, H3 - .06, .07, .014), 'paint', { at: [F + .03, y, z], rot: [0, E, 0], tint: (a, b, c) => times([.86, .9, .88], .78 + .3 * smooth(-.3, .4, fbm(a * 2, b * 3, c * 3, 5 + i + j * 3, 2))) }); if (q) continue;
    rod(s, [F + .1, y + .2, z - W3 * .34], [F + .1, y + .42, z - W3 * .34], .016, 'paint', CHROME, 5, { cap: true }); for (const o of [.12, .46]) cr(s, .1, .03, .1, F + .08, y + o, z + W3 * .37, 'paint', CHROME, { no: 'l' }); cr(s, .01, .07, .16, F + .072, y + H3 - .17, z, 'paint', [.5, .4, .16], { no: 'l' }); s.add(pane(.13, .05), 'paint', { at: [F + .079, y + H3 - .16, z], rot: [0, E, 0], tint: [.85, .82, .72] });
  }
  // the slab: glazed, hollowed, a drain at its foot; what lay on it left its wet outline
  if (q < 2) turn(s, [[.22, 0], [.2, .1], [.17, .7]], q ? 5 : 8, -12.9, .02, -7.6, 'lino', [.8, .84, .8]); s.add(q ? slat(.86, .14, 2.05, true) : box(.86, .14, 2.05, .03), 'lino', { at: [-12.9, .72, -7.6], tint: [.86, .9, .86] }); if (q < 2) { s.add(put(poly([[-.05, -.9], [.05, -.9], [.13, -.86], [.15, -.3], [.19, .05], [.3, .1], [.27, .42], [.2, .55], [.07, .6], [.1, .74], [.07, .88], [-.07, .88], [-.1, .74], [-.07, .6], [-.2, .55], [-.27, .42], [-.3, .1], [-.19, .05], [-.15, -.3], [-.13, -.86]]), FLOOR), 'lino', { at: [-12.9, .865, -7.6], tint: [.34, .37, .33] }); s.add(put(oval(.16, .16, 8), FLOOR), 'paint', { at: [-12.4, .036, -9.3], tint: DARK }); pendantOf(s, q, -12.9, -7.6, 3, 1.95); }
}
const RING = [-1.25, -2.75, 1.42], PANELS = 7;         // the ring of screens in the dark ward: middle and radius
function ringOfScreens(s, q, on) {
  for (let i = 0; i < PANELS; i++) {
    const a = (i + .5) / PANELS * PI * 2 + .5, gap = i === 3, r = RING[2] * (gap ? 1.12 : 1), x = RING[0] + Math.sin(a) * r, z = RING[1] + Math.cos(a) * r, W = 1.14, yaw = a + (gap ? .5 : 0), c = Math.cos(yaw), n = Math.sin(yaw), at = (u, y, o = 0) => [x + u * c + o * n, y, z - u * n + o * c];
    if (!on && q < 2) { for (const e of [-1, 1]) { rod(s, at(e * W / 2, .06), at(e * W / 2, 1.76), .014, 'paint', [.7, .72, .68], q ? 3 : 5); if (!q) turn(s, [[.03, 0], [.03, .05]], 5, ...at(e * W / 2, 0), 'paint', DARK); } for (const y of [.3, 1.74]) rod(s, at(-W / 2, y), at(W / 2, y), .011, 'paint', [.7, .72, .68], 3); }
    const o = on ? .012 : 0, g = (px, y, pz) => .035 + .17 * Math.exp(-(((y - 1.1) / .42) ** 2)); s.add((on ? v => v : both)(cloth((u, v) => at((u - .5) * (W - .06), .32 + v * 1.4, o + .014 * Math.sin(u * 21)), q ? 2 : 8, on ? 5 : 1, W, 1.4)), 'cloth', { tint: on ? [.62, .82, .5] : [.72, .88, .78], glow: on ? g : 0 });
    // The shadow on the two that look to the door: somebody sits there, head down. Walk round, and there is a bed, and a trolley.
    if (on && (i === 1 || i === 4)) { const B = i === 1 ? [[-.05, .34], [.42, .34], [.4, .8], [.36, 1.12], [.3, 1.24], [.16, 1.28], [.12, 1.33], [.14, 1.42], [.08, 1.5], [-.02, 1.5], [-.08, 1.43], [-.07, 1.32], [-.03, 1.26], [-.12, 1.14], [-.14, .92], [-.3, .84], [-.33, .74], [-.1, .7]] : [[-.34, .34], [.3, .34], [.33, .72], [.3, 1.02], [.2, 1.12], [.07, 1.16], [.1, 1.24], [.09, 1.38], [.02, 1.45], [-.07, 1.45], [-.14, 1.38], [-.14, 1.25], [-.1, 1.16], [-.24, 1.1], [-.34, .98], [-.37, .7]]; const mid = [.02, .86]; for (const [k, d, g] of [[1.13, .030, .10], [1.05, .040, .055], [.97, .050, .02]]) s.add(poly(B.map(([u, y]) => [mid[0] + (u - mid[0]) * k, Math.max(.34, mid[1] + (y - mid[1]) * (1 + (k - 1) * .7))])), 'cloth', { at: at(0, 0, d), rot: [0, yaw, 0], tint: [.6, .8, .5], glow: g }); }
  }
}
function clinicBack(s, q) {
  ringOfScreens(s, q, false); for (const [x, z] of [[-7, -2.6], [2.8, -2.6]]) globe(s, q, x, z); globe(s, q, 6.3, -2, 2.45); if (!q) rod(s, [12, 3, -1.6], [12, 2.6, -1.6], .012, 'paint', [.3, .3, .28], 3);
  if (q < 2) {
    for (const [z, x0, x1] of [[-7.75, -9.8, 5], [-9.5, -9.8, 5], [-10.35, -.6, 5]]) rod(s, [x0, 2.22, z], [x1, 2.2, z], .006, 'paint', [.7, .7, .62], 3);
    // the copper, and pipes that run from it to the plant room, wrapped in what was at hand
    turn(s, [[.46, 0], [.46, .78], [.5, .82], [.42, .86], [.38, .62], [0, .5]], q ? 7 : 14, -8.9, .02, -11, 'iron', [1.05, .62, .44]);
    for (const [y, x0, x1] of [[2.74, -9.8, 5], [2.56, -9.8, 5]]) rod(s, [x0, y, -11.55], [x1, y, -11.55], .055, 'cloth', [.8, .74, .6], q ? 4 : 7);
    for (const [y, r, t] of [[2.7, .09, [.8, .74, .62]], [2.42, .06, [.4, .12, .08]], [2.24, .05, [.3, .34, .32]]]) { rod(s, [7.5, y, -11.4 + (2.7 - y)], [16.6, y, -11.4 + (2.7 - y)], r, r > .08 ? 'cloth' : 'paint', t, q ? 4 : 8); if (!q) for (let i = 0; i < 4; i++) cr(s, .05, .3, .34, 8.4 + i * 2.4, 2.38, -11.55, 'iron', [.5, .5, .5], { no: 'k' }); }
    pipe(s, [[14.6, 2.42, -11.1], [14.6, 2.42, -9.6], [14.6, 1.9, -9.4]], .06, 'paint', [.4, .12, .08], q ? 4 : 7); if (!q) for (const [x, y, z] of [[9.4, 2.42, -11.02], [12, 2.24, -10.86]]) { s.add(lathe([[.13, -.015], [.15, 0], [.13, .015], [.11, 0], [.13, -.015]], 12, { hard: 90 }), 'paint', { at: [x, y, z + .14], rot: [E, 0, 0], tint: [.5, .06, .04] }); rod(s, [x - .12, y, z + .14], [x + .12, y, z + .14], .012, 'paint', [.5, .06, .04], 3); rod(s, [x, y, z], [x, y, z + .14], .014, 'paint', CHROME, 4); }
  }
  cr(s, .9, 1.55, .7, 12.4, .02, -10.9, 'paint', [.24, .30, .28]); if (q < 2) { for (let i = 0; i < 3; i++) s.add(oval(.09, .09, q ? 5 : 10), 'paint', { at: [12.14 + i * .26, 1.3, -10.545], tint: [.76, .72, .6] }); if (!q) for (let i = 0; i < 3; i++) s.add(ribbon([[0, 0, .006], [.05 * (i - 1) - .04, .06, .003]]), 'paint', { at: [12.14 + i * .26, 1.3, -10.54], tint: [.4, .02, .02] }); }
}
// What burns: the ward's circuit, and the clinic's own.
function burning(s, x, y, z, r, tint, glow = 1, seg = 9) { turn(s, [[0, -.95 * r], [.72 * r, -.66 * r], [r, 0], [.86 * r, .5 * r], [.38 * r, .86 * r]], seg, x, y, z, 'paint', tint, { glow, hard: 90 }); }
function glowWard() { return [0, 1, 2].map(q => { const s = new Shape(); for (const x of [-13.6, -9.2]) { burning(s, x, 2.42, 7.7, .19, [1.3, .9, .46], .95, q ? 6 : 14); if (!q) rod(s, [x, 3, 7.7], [x, 2.6, 7.7], .012, 'paint', DARK, 3); } return s; }); }
function glowCold() {
  return [0, 1, 2].map(q => {
    const s = new Shape(), n = q ? 6 : 14; for (const [x, z] of [[-1, 2.3], [13, 2.3], [-.6, 8.4], [-14.2, -7.6], [2.6, -9.3], [7.8, 7.4], [12, -1.6]]) if (q === 2) cr(s, .3, .3, .3, x, 2.3, z, 'paint', [1.2, 1, .7], { no: '', glow: .9 }); else burning(s, x, 2.45, z, .18, x < -10 ? [.8, 1.1, 1.2] : x > 7 && z > 4 ? [.7, 1.1, .7] : [1.45, 1.1, .62], .9, n);
    // five lamps in the dish, one of them out; its rim
    const X = -13.5, Z = 2.05; s.add(put(ringOf(.5, .03, q ? 8 : 18), { rot: [E, 0, 0] }), 'paint', { at: [X, 1.703, Z], tint: [.6, .85, 1], glow: .12 }); for (let i = 0; i < 6; i++) if (i !== 4) { const a = i * 1.2566, r = i === 5 ? 0 : .3; s.add(put(oval(.13, .13, q ? 5 : 10), { rot: [E, 0, 0] }), 'paint', { at: [X + Math.cos(a) * r, 1.698, Z + Math.sin(a) * r], tint: [1, 1.35, 1.6], glow: 1 }); }
    s.add(lathe([[.505, .0], [.44, .1]], q ? 8 : 18), 'paint', { at: [X, 1.72, Z], tint: [.4, .6, .7], glow: .10 });
    lightBoxes(s, q, true); ringOfScreens(s, q, true);
    // its boiler's fire doors, and one window upstairs where somebody is standing with his back to the street
    if (q < 2) for (const [y, h] of [[.62, .2]]) s.add(pane(.02, h), 'paint', { at: [11.74, y, -8.5], rot: [0, -E, 0], tint: [1, .3, .06], glow: 1 });
    for (const [u, c] of [[-8.8, [.42, .6, .7]], [-5.7, [.42, .6, .7]], [11.9, [1, .62, .28]]]) { s.add(pane(2.08, 1.3), 'paint', { at: [u, 3.99, 12.055], tint: c, glow: (x, y) => .07 + .16 * smooth(4, 5.3, y) }); if (q === 1) for (let i = 1; i < 3; i++) s.add(pane(2.1, .045), 'paint', { at: [u, 3.98 + i * 1.32 / 3, 12.09], tint: DARK }); }
    if (q < 2) s.add(extrude([[-.24, 0], [.24, 0], [.25, .62], [.12, .76], [.09, .8], [.105, .95], [.06, 1.05], [-.06, 1.05], [-.105, .95], [-.09, .8], [-.12, .76], [-.25, .62]], .004), 'paint', { at: [-6.1, 3.99, 12.064], tint: [.03, .04, .045] });
    return s;
  });
}

/* ---------------------------------------------------------------- its loose things */
function globeLit() { return [0, 1, 2].map(q => { const s = new Shape(); burning(s, 0, .2, 0, .21, [1.5, 1.2, .78], 1, q ? 6 : 12); return s; }); }
function swing() {                                        // both faces alike: a round window at the height of a face, a plate for the trolleys
  return done([0, 1, 2].map(q => {
    const s = new Shape(), w = 1, h = 2.22, t = .045, C = [.30, .40, .34]; if (q === 2) { cr(s, w - .02, h, t, w / 2, .02, 0, 'paint', times(C, .9), { no: 'b' }); return s; } s.add(q ? slat(w - .02, h, t, true) : box(w - .02, h, t, .006), 'paint', { at: [w / 2, .02, 0], tint: (x, y) => times(C, .72 + .3 * smooth(0, 1.1, y) + .1 * fbm(x * 3, y * 2, 0, 4, 2)) });
    for (const e of [-1, 1]) { const o = { at: [w / 2, 1.52, e * (t / 2 + .003)], rot: [0, e > 0 ? 0 : PI, 0] }; s.add(oval(.19, .19, q ? 8 : 16), 'glass', { ...o, tint: [1.5, 1.6, 1.6] }); s.add(ringOf(.205, .022, q ? 8 : 16), 'paint', { ...o, at: [w / 2, 1.52, e * (t / 2 + .007)], tint: CHROME }); s.add(slat(w - .1, .42, .006), 'paint', { at: [w / 2, .1, e * (t / 2 + .003)], rot: o.rot, tint: (x, y) => times([.52, .55, .54], .7 + .5 * smooth(-.4, .5, fbm(x * 6, y * 5, e, 6, 2))) }); if (!q) { s.add(slat(.08, .32, .005), 'paint', { at: [w - .1, 1, e * (t / 2 + .003)], rot: o.rot, tint: [.7, .56, .24] }); s.add(slat(w - .1, .05, .012), 'paint', { at: [w / 2, .84, e * (t / 2 + .004)], rot: o.rot, tint: DARK }); } } return s;
  }), { reach: .5, dark: .5, rays: 16 });
}
function chairs() {
  return done([0, 1, 2].map(q => {
    const s = new Shape(), r = rng(3); for (const z of [-1.35, 0, 1.35]) {
      if (q === 2) { cr(s, 2.2, .06, .42, 0, .42, z, 'paint', [.36, .16, .08], { no: '' }); cr(s, 2.2, .34, .05, 0, .48, z - .22, 'paint', [.36, .16, .08]); continue; }
      rod(s, [-1.1, .36, z - .02], [1.1, .36, z - .02], .02, 'paint', [.2, .21, .2], q ? 3 : 4); for (const e of [-.95, .95]) { rod(s, [e, .36, z - .02], [e, .01, z - .24], .016, 'paint', [.2, .21, .2], q ? 3 : 4); rod(s, [e, .36, z - .02], [e, .01, z + .22], .016, 'paint', [.2, .21, .2], q ? 3 : 4); }
      for (let i = 0; i < 4; i++) { const x = -.84 + i * .56, C = times([[.42, .17, .08], [.46, .2, .09]][i % 2], .8 + r() * .3), up = z === 0 && i === 2; s.add(cloth((u, v) => { const X = (u - .5) * .47, a = v * 1.02; return up ? [x + X, .42 + v * .42, z - .16 + .03 * (1 - (2 * u - 1) ** 2)] : [x + X, .44 - .025 * (1 - (2 * u - 1) ** 2) * (v < .8 ? 1 : 0) - (v < .12 ? .02 : 0), z + .23 - v * .42]; }, q ? 1 : 4, q ? 1 : 3, .47, .42), 'paint', { tint: C }); if (!q && !up) s.add(put(pane(.45, .4), { rot: [E, 0, 0] }), 'paint', { at: [x, .4, z - .18], tint: times(C, .5) });
        s.add(both(cloth((u, v) => [x + (u - .5) * .45, .52 + v * .3, z - .24 - v * .07 - .035 * (1 - (2 * u - 1) ** 2)], q ? 1 : 4, 1, .45, .3)), 'paint', { tint: C }); if (!q) rod(s, [x, .36, z - .1], [x, .6, z - .28], .012, 'paint', [.2, .21, .2], 3); if (!q && r() < .5 && !up) s.add(flat(.055, .1), 'paint', { at: [x + (r() - .5) * .2, .45, z + (r() - .5) * .2], rot: [0, r() * 6, 0], tint: [.9, .86, .72] }); }
    } return s;
  }), { reach: .5, dark: .5, rays: 16 });
}
function sheets() {                                       // two on a line; from this side the second hangs over a face, from the other there is nothing
  return done([0, 1, 2].map(q => {
    const s = new Shape(); for (const k of [0, 1]) {
      const x0 = -2.5 + k * 2.62, W = 2.38, low = k ? .16 : .34, bump = (x, y) => { if (!k) return 0; const X = x - 1.35; const head = Math.exp(-(((X) / .1) ** 2 + ((y - 1.62) / .13) ** 2)), sh = Math.exp(-((X / .24) ** 4)) * smooth(1.46, 1.3, y) * smooth(.2, 1.2, y); return .13 * head + .15 * sh; };
      const m = cloth((u, v) => { const x = x0 + u * W, y = low + v * (2.16 - low) - .05 * Math.sin(u * PI) * v; return [x, y, (.035 * Math.sin(u * 23 + k * 2) + .02 * Math.sin(u * 51)) * (1 - .6 * v) * (1 - Math.min(1, bump(x, y) * 7)) + bump(x, y)]; }, q === 2 ? 3 : q ? 7 : 26, q === 2 ? 1 : q ? 3 : k ? 14 : 4, W, 1.9);
      s.add(both(m), 'cloth', { tint: (x, y, z) => times([1.12, 1.1, .98], .7 + .32 * smooth(.2, 1.4, y) - (k ? .28 * smooth(.09, 0, Math.hypot(x - 1.35, (y - 1.53) * 1.3)) : 0)), sway: (x, y) => .22 * smooth(2.1, .4, y) }); if (!q) for (let i = 0; i < 4; i++) cr(s, .018, .09, .03, x0 + .1 + i * (W - .2) / 3, 2.12, 0, 'planks', [1.4, 1, .6], { no: '' });
    } return s;
  }), { reach: .5, dark: .55, rays: 16 });
}

/* ================================================================ the school */
const RED = [.80, .50, .40], STONE = [.74, .69, .58], WHITE = [.62, .60, .53], GLAZE = [.30, .13, .08], SLATE = [.50, .53, .60];
const lookOf = (roofs, over = {}) => ({ wall: { layer: 'brick', tint: RED }, trim: { layer: 'paint', tint: WHITE }, sill: { layer: 'stone', tint: STONE }, seed: 71, roof: { layer: 'slate', tint: SLATE, over: .28, ...roofs }, ...over });
// Its roofs: [kind, w, d, x, z, eaves, pitch]. Two gables to the yard with a long roof between, the hall's great one behind, a wing on either side. (Those that lean
// on the hall end short of it: their eaves would come through its walls.)
const ROOFS = [['front', 11, 10.6, -16.5, 9.7, 4.6, .92], ['front', 11, 10.6, 16.5, 9.7, 4.6, .92], ['gable', 22, 10.2, 0, 9.9, 4.6, .76], ['front', 9.4, 5.6, 0, 12.9, 4.62, .92], ['front', 7.4, 19.4, -18.3, -5.3, 4.6, .86], ['front', 11.4, 19.4, 16.3, -5.3, 4.6, .6], ['gable', 24, 19.4, -2, -5.3, 6.1, .5]];
function schoolShell() {
  const look = { wall: { layer: 'brick', tint: RED }, foot: { layer: 'brick', tint: [.34, .28, .28], h: .5 }, trim: { layer: 'paint', tint: WHITE }, sill: { layer: 'stone', tint: STONE }, lintel: { layer: 'stone', tint: STONE, h: .26 }, glass: { layer: 'glass', tint: [.8, .9, .95] }, sash: true, core: null, roof: { kind: 'none' }, chimneys: [], door: { layer: 'paint', tint: [.12, .16, .13] }, seed: 71 };
  const l = [...shell({ ...school, storeys: 1, eaves: 4.6, cell: 2.4 }, look).slice(0, 2), new Shape()], hall = 6.1;
  l.forEach((s, q) => {
    if (q === 2) { s.add(slat(44, 4.6, 30, true), 'brick', { tint: times(RED, .8) }); farPanes(s, school, [.8, .9, 1], [.1, .12, .1]); }
    const stone = q ? times(STONE, .85) : (x, y, z) => times(STONE, .62 + .42 * smooth(-.5, .6, fbm(x * .6, y * 1.4, z * .6, 7, 3))), wall = q ? times(RED, .85) : weathered(RED, { h: 9, seed: 4, foot: .1 });
    ROOFS.forEach(([kind, w, d, x, z, y, pitch], i) => { const R = lookOf({ kind, pitch, gable: .02, gutter: q ? false : i !== 3 }, { gables: { [-1]: wall, 1: wall } }); roof(s, R, { w, d, y, x, z }, q === 0 && i > 2 ? 1 : q); });
    // The moon is kept out by what looks down (shadows are drawn from backs): a lid under each roof. The hall's has two holes, under
    // its roof lights, and through them two squares of moonlight lie on the gym floor. And dark insides, for whoever looks in from afar.
    { const m = blank(), lid = (x0, z0, x1, z1, y) => face(m, [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]]); for (const [x0, z0, x1, z1, y] of [[-21.95, 4.4, 21.95, 14.95, 4.5], [-21.95, -14.95, -14, 4.4, 4.5], [10, -14.95, 21.95, 4.4, 4.5], [-14, -14.95, 10, -5, 6.02], [-14, -3, 10, 4.4, 6.02], [-14, -5, -11, -3, 6.02], [-8, -5, 4, -3, 6.02], [7, -5, 10, -3, 6.02]]) lid(x0, z0, x1, z1, y); face(m, [[-21.9, .015, 14.9], [21.9, .015, 14.9], [21.9, .015, -14.9], [-21.9, .015, -14.9]]); s.add(m, 'render', { tint: [.05, .045, .04] }); }
    if (q < 2) for (const [axis, at, a, b, , holes] of school.out) s.add(skin(axis, at, a, b, 0, 4.56, -Math.sign(at), 0, holes.filter(h => !/pane|boards/.test(h[4])), 99), 'render', { tint: [.07, .06, .05] });
    for (const [axis, at, a, b] of [['x', 4.4, -14, 10], ['x', -14.9, -14, 10], ['z', -14, -14.9, 4.4], ['z', 10, -14.9, 4.4]]) s.add(skin(axis, at, a, b, 4.4, 6.1, at > (axis === 'x' ? -5 : -2) ? -1 : 1, 0, [], 99), 'render', { tint: [.07, .06, .05] });
    // the hall's walls where they stand up out of the roofs round it
    if (q < 2) { s.add(skin('x', 4.4, -14, 10, 4.6, hall, 1, 0, [], q ? 9 : 2.4), 'brick', { tint: wall }); s.add(skin('x', -15, -14, 10, 4.55, hall, -1, 0, [], q ? 9 : 2.4), 'brick', { tint: wall }); for (const [x, e] of [[-14, -1], [10, 1]]) s.add(skin('z', x, -15, 4.4, 4.6, hall, e, 0, [], 9), 'brick', { tint: wall }); }
    else for (const [w, h, d, x, y, z] of [[24, 1.5, 19.4, -2, 4.6, -5.3]]) cr(s, w, h, d, x, y, z, 'brick', times(RED, .75), { no: 'bt' });
    // Its gables: stone along their edges, a band at their foot, a slit of louvres in each; a blank dial over the door.
    for (const [x, half, z, y, pitch, big] of [[-16.5, 5.5, 15, 4.6, .92, 1], [16.5, 5.5, 15, 4.6, .92, 1], [0, 4.7, 15.7, 4.62, .92, 0]]) {
      const top = y + half * pitch, a = Math.atan(pitch), L = half / Math.cos(a) + .3; 
      for (const e of [-1, 1]) { const m = put(slat(L, .24, .34, true), { at: [0, 0, 0], rot: [0, 0, -e * a] }); s.add(m, 'stone', { at: [x + e * half / 2, (y + top) / 2 + .02, z - .1], tint: stone }); }
      if (q < 2) { cr(s, .5, .55, .42, x, top + .02, z - .1, 'stone', stone, { no: 'b' }); for (const e of [-1, 1]) cr(s, .5, .4, .46, x + e * (half + .02), y - .3, z - .1, 'stone', stone, { no: 'k' }); }
      if (big) { cr(s, half * 2, .2, .08, x, y - .12, z + .04, 'stone', stone, { no: 'klr' }); if (q < 2) { cr(s, 1, 2.1, .1, x, 6.2, z + .03, 'stone', stone, { no: 'kb' }); cr(s, .66, 1.75, .05, x, 6.36, z + .065, 'paint', DARK, { no: 'kb' }); for (let i = 0; i < (q ? 4 : 9); i++) cr(s, .64, .04, .12, x, 6.42 + i * 1.7 / (q ? 4 : 9), z + .06, 'paint', times(WHITE, .8), { no: 'k', rot: [.6, 0, 0] }); } }
      else if (q < 2) { s.add(lathe([[.78, 0], [.78, .1], [.62, .14], [.6, .05]], q ? 10 : 22), 'stone', { at: [x, 6.35, z + .01], rot: [E, 0, 0], tint: stone }); s.add(oval(.62, .62, q ? 10 : 20), 'paint', { at: [x, 6.35, z + .065], tint: (px, y) => times([.78, .75, .64], .75 + .25 * fbm(px * 4, y * 4, 1, 3, 2)) }); if (!q) for (let i = 0; i < 12; i++) { const t = i / 12 * PI * 2; s.add(poly([[-.02, .47], [.02, .47], [.02, .56], [-.02, .56]].map(([a, b]) => [a * Math.cos(t) - b * Math.sin(t), a * Math.sin(t) + b * Math.cos(t)])), 'paint', { at: [x, 6.35, z + .085], tint: DARK }); } }
    }
    // The bay that stands out before the entrance: two brick piers, a stone lintel from one to the other.
    for (const e of [-1, 1]) { cr(s, .8, 4.62, .7, e * 4.4, 0, 15.35, 'brick', wall, { no: 'bk' }); if (q < 2) { cr(s, .92, .4, .82, e * 4.4, 0, 15.36, 'stone', stone, { no: 'bk' }); cr(s, .92, .22, .8, e * 4.4, 3.2, 15.36, 'stone', stone, { no: 'k' }); } }
    cr(s, 8, 1.2, .7, 0, 3.42, 15.35, 'brick', wall, { no: 'k' }); cr(s, 8, .34, .78, 0, 3.2, 15.36, 'stone', stone, { no: 'k' }); if (q < 2) { cr(s, 8, .02, .7, 0, 3.19, 15.35, 'render', [.3, .27, .23], { no: 'tfklr' }); let u = -2.3; const r = rng(4); while (u < 2.2) { const w = .14 + r() * .24; s.add(pane(w, .17), 'stone', { at: [u + w / 2, 3.28, 15.766], tint: times(STONE, .42) }); u += w + .08; } s.add(q ? slat(7.9, .1, .9) : box(7.9, .1, .9, .015), 'stone', { at: [0, 0, 15.3], tint: times(STONE, .85) }); }      // (letters cut in it, worn past reading)
    if (q < 2) { band(s, school, 0, { y: 1.02, h: .13, out: .06, tint: times(STONE, .8), from: -22.2, to: -3.8 }, q); band(s, school, 0, { y: 1.02, h: .13, out: .06, tint: times(STONE, .8), from: 3.8, to: 22.2 }, q); for (const i of [2, 3]) band(s, school, i, { y: 1.02, h: .13, out: .05, tint: times(STONE, .75), ...(i === 3 ? { from: -2.6, to: 4.8 } : {}) }, q); }
    // The turret on the front's ridge, over the door: a slated foot, louvres on four sides, a plain cap. The bell's rope still hangs down inside.
    const X = 0, Z = 9.9, y0 = 7.7, S = 2.5; cr(s, S, 2, S, X, y0, Z, q === 2 ? 'paint' : 'slate', q === 2 ? [.3, .32, .35] : times(SLATE, .8), { no: 'bt' });
    if (q < 2) { cr(s, S + .3, .16, S + .3, X, y0 + 2, Z, 'paint', times(WHITE, .85), { no: '' }); cr(s, 1.5, 1.8, 1.5, X, y0 + 2.16, Z, 'paint', [.035, .035, .04], { no: 'bt' }); for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) cr(s, .26, 1.9, .26, X + ex * (S / 2 - .16), y0 + 2.16, Z + ez * (S / 2 - .16), 'paint', times(WHITE, .9), { no: 'bt' }); const n = q ? 4 : 7; for (let k = 0; k < 4; k++) for (let i = 0; i < n; i++) { const a = k * E, d = S / 2 - .17; s.add(put(slat(S - .5, .03, .32), { rot: [.75, 0, 0] }), 'paint', { at: [X + Math.sin(a) * d, y0 + 2.28 + i * 1.72 / n, Z + Math.cos(a) * d], rot: [0, a, 0], tint: times(WHITE, .62 + (i * 7 % 5) * .06) }); } cr(s, S + .5, .18, S + .5, X, y0 + 4.06, Z, 'paint', times(WHITE, .85), { no: '' }); }
    else cr(s, S - .1, 2.1, S - .1, X, y0 + 2, Z, 'paint', times(WHITE, .5), { no: 'bt' });
    s.add(lathe(q === 2 ? [[2.1, 0], [0, 2.2]] : [[2.12, -.04], [1.45, .42], [.7, 1.2], [.1, 2.25], [0, 2.3]], 4, { hard: 20, from: PI / 4 }), 'slate', { at: [X, y0 + 4.22, Z], tint: SLATE }); if (!q) turn(s, [[0, 0], [.13, .06], [.16, .16], [.1, .27], [0, .3]], 8, X, y0 + 6.42, Z, 'iron', [.5, .5, .5], { hard: 90 });
    // What holds up the hall's long back wall.
    for (const x of [-13.6, -8, -2, 4, 9.6]) { cr(s, .62, 4.3, .34, x, 0, -15.2, 'brick', wall, { no: 'bf' }); if (q < 2) s.add(put(slat(.7, .1, .62, true), { rot: [-.9, 0, 0] }), 'stone', { at: [x, 4.45, -15.2], tint: stone }); }
    // Roof lights over the hall, chimneys, the boiler's stack.
    for (const x of [-9.5, 5.5]) { const t = Math.atan(.5), z = -4; cr(s, 3, .16, 2, x, 6.1 + (4.4 - z) * .5, z, 'paint', times(WHITE, .7), { rot: [t, 0, 0] }); s.add(put(flat(2.8, 1.8), { rot: [t, 0, 0] }), 'glass', { at: [x, 6.1 + (4.4 - z) * .5 + .182, z + .08], tint: [1, 1.1, 1.2] }); if (!q) for (let i = 1; i < 5; i++) s.add(put(slat(.04, .02, 1.8), { rot: [t, 0, 0] }), 'paint', { at: [x - 1.4 + i * .56, 6.1 + (4.4 - z) * .5 + .183, z + .08], tint: times(WHITE, .7) }); }
    for (const [x, z, w, d, h0, h1, pots] of [[-11, 7.6, .7, 1.7, 5.5, 10.6, 3], [11, 7.6, .7, 1.7, 5.5, 10.6, 3], [-21, -3, .7, 1.2, 4.8, 9.2, 2]]) chimney(s, { x, z, w, d, y0: h0, y1: h1, pots, tint: times(RED, .8), seed: 5 }, q); chimney(s, { x: 20.2, z: -12.8, w: 1.3, d: 1.3, y0: 4.4, y1: 14.2, pots: 0, tint: times(RED, .72) }, q);
    if (q < 2) { for (const [x, z, nz] of [[-10.9, 15.05, 1], [10.9, 15.05, 1], [-13.8, -15.05, -1], [9.8, -15.05, -1]]) downpipe(s, { x, z, nz, y1: 4.45, eave: .3, r: .05, tint: [.22, .24, .23] }, nz > 0 ? q : 1); }
    // The light over the door, on its bracket.
    if (!q) { pipe(s, [[0, 3.72, 15.7], [0, 3.82, 15.9], [0, 3.6, 15.95]], .018, 'iron', [.4, .4, .4], 4); }
  });
  return done(l, { reach: 1.8 });
}
function schoolYard() {
  const Y = school.yard, at = ([x, z, yaw]) => ({ at: [x, 0, z], rot: [0, yaw || 0, 0] });
  return done([0, 1, 2].map(q => {
    const s = new Shape(), stone = times(STONE, .8), IRON = [.30, .33, .32], r = rng(8);
    // Railings on a brick foot: spears without points, for the look of them, two gone; one long run a side.
    const run = (x0, z0, x1, z1) => {
      const L = Math.hypot(x1 - x0, z1 - z0), R = new Shape(), n = Math.round(L / 2.4); R.add(slat(L, .5, .26, true), 'brick', { tint: q ? times(RED, .7) : weathered(times(RED, .85), { h: 3, seed: 6 }) }); R.add(slat(L, .09, .34, true), 'stone', { at: [0, .5, 0], tint: stone }); for (const y of [.68, 1.52]) cr(R, L, .035, .03, 0, y, 0, 'iron', IRON, { no: q ? 'bk' : '' });
      if (q < 2) for (let i = 0; i <= n; i++) cr(R, .07, 1.2, .07, -L / 2 + i * L / n, .58, 0, 'iron', IRON, { no: 'b' }); const step = q ? .45 : .19; if (q < 2) for (let u = -L / 2 + step; u < L / 2; u += step) { if (!q && r() < .02) continue; if (q) R.add(both(pane(.03, 1.1)), 'iron', { at: [u, .6, 0], tint: IRON }); else R.add(tube([[u, .6, 0, .011], [u + (r() < .03 ? .06 : 0), 1.7, 0, .009]], 3, { cap: false }), 'iron', { tint: IRON }); }
      s.join(R, { at: [(x0 + x1) / 2, 0, (z0 + z1) / 2], rot: [0, -Math.atan2(z1 - z0, x1 - x0), 0] });
    };
    run(-Y.x, Y.z, -2.1, Y.z); run(2.1, Y.z, Y.x, Y.z); run(-Y.x, Y.back, -Y.x, Y.z); run(Y.x, Y.back, Y.x, Y.z);
    for (const e of [-1, 1]) { cr(s, .52, 2.3, .52, e * 1.9, 0, Y.z, 'brick', times(RED, .85)); cr(s, .66, .16, .66, e * 1.9, 2.3, Y.z, 'stone', stone, { no: '' }); if (q < 2) s.add(lathe([[.3, 0], [.22, .1], [0, .3]], 4, { from: PI / 4, hard: 20 }), 'stone', { at: [e * 1.9, 2.46, Y.z], tint: stone }); }
    { const G = new Shape(); for (const y of [.12, .9, 1.72]) cr(G, 1.6, .045, .035, .8, y, 0, 'iron', IRON, { no: '' }); if (q < 2) for (let i = 0; i < (q ? 5 : 11); i++) rod(G, [.04 + i * 1.52 / (q ? 4 : 10), .1, 0], [.04 + i * 1.52 / (q ? 4 : 10), 1.78, 0], .012, 'iron', IRON, 3); s.join(G, { at: [1.62, 0, Y.z - .1], rot: [0, E + .06, 0] }); }
    // Painted on the ground: five rings one in another with stones to throw, and a snake of forty links with something in its throat.
    const paint = (m, x, z, c, yaw = 0) => s.add(m, 'paint', { at: [Y.games[0] + x, .022 + (q ? .006 : 0), Y.games[1] + z], rot: [-E, yaw, 0], tint: q ? times(c, .8) : (px, y, pz) => times(c, clamp(.25 + 1.1 * smooth(-.35, .35, fbm(px * 1.6, 0, pz * 1.6, 6, 3)), .16, 1)) }), YELLOW = [.62, .46, .10], CHALK = [.62, .60, .54], REDP = [.45, .10, .06];
    if (q < 2) {
      for (let i = 0; i < 5; i++) paint(ringOf(.45 + i * .52, .05, q ? 10 : 14 + i * 5), 4.6, -.2, i % 2 ? YELLOW : CHALK); paint(oval(.2, .2, 8), 4.6, -.2, REDP);
      const path = t => { const u = t * 9.4 - 6.4; return [u, 1.6 * Math.sin(t * 9.2) * (1 - .25 * t) - 1.2]; }, n = q ? 14 : 41; let old = null; for (let i = 0; i < n; i++) { const t = i / n, a = path(t), b = path(t + .86 / n), w = (.1 + .3 * Math.sin(PI * clamp(t * 1.15)) ** .7) * (t > .7 && t < .84 ? 1.55 : 1); paint(ribbon([[a[0], a[1], w], [b[0], b[1], w]]), 0, 0, i % 3 === 0 ? REDP : i % 3 === 1 ? YELLOW : CHALK); old = b; } paint(oval(.42, .34, 12), old[0] + .3, -old[1], YELLOW); for (const e of [-1, 1]) paint(oval(.07, .07, 6), old[0] + .42, -old[1] + e * .15, DARK);
    }
    // Hoops to climb through, each a little wider than the last: from the end they are a throat.
    { const H = new Shape(); for (let i = 0; i < 6; i++) { const w = .62 + i * .09, h = 1.2 + i * .13, z = -2.9 + i * 1.16, n = q === 2 ? 3 : q ? 5 : 9, c = [[.30, .06, .04], [.42, .33, .07], [.08, .16, .22]][i % 3]; H.add(tube([[-w, 0, z, .03], ...Array.from({ length: n + 1 }, (_, k) => { const a = PI - k / n * PI; return [Math.cos(a) * w, h + Math.sin(a) * w * .8, z, .03]; }), [w, 0, z, .03]], q ? 3 : 6, { cap: false }), 'iron', { tint: times(c, 2.6) }); } s.join(H, at(Y.hoops)); }
    // The bicycle shed: corrugated iron on a lean, racks.
    { const D = new Shape(), n = q === 2 ? 1 : q ? 8 : 44; const sheet = (y0, z0, y1, z1) => { const m = cloth((u, v) => { const k = q ? 0 : .025 * Math.sin(u * n * PI / 2 * 1); return [-3.65 + u * 7.3, lerp(y0, y1, v) + k * Math.abs(z1 - z0) / 2.3, lerp(z0, z1, v) + k * Math.abs(y1 - y0) / 2]; }, n, 1, 7.3, 2.2); D.add(both(m), 'iron', { tint: (x, y, z) => mix([.5, .55, .56], [.62, .36, .24], smooth(-.2, .4, fbm(x * .9, y, z, 5, 3))) }); }; sheet(.05, -1.08, 2.15, -1.08); sheet(2.46, 1.15, 2.14, -1.14); for (const x of [-3.6, 3.6]) D.add(both(poly([[-1.05, .05], [1.05, .05], [1.05, 2.4], [-1.05, 2.15]])), 'iron', { at: [x, 0, 0], rot: [0, -E, 0], tint: [.55, .5, .46] }); for (const x of [-3.6, 0, 3.6]) cr(D, .08, 2.4, .08, x, 0, 1.02, 'planks', [.5, .4, .3], { no: 'bt' }); if (q < 2) { cr(D, 7.2, .1, .08, 0, 2.32, 1.04, 'planks', [.5, .4, .3], { no: 'k' }); for (let i = 0; i < 9; i++) if (!q || i % 2) D.add(tube([[-3 + i * .75, 0, -.2, .012], [-3 + i * .75, .5, -.35, .012], [-3 + i * .75, .5, -.75, .012], [-3 + i * .75, 0, -.9, .012]], 3, { cap: false }), 'iron', { tint: [.6, .6, .6] }); } s.join(D, at(Y.shed)); }
    // The privies: five doors a hand short of the ground; four are shut, and one is not.
    { const V = new Shape(); cr(V, 7, 2.2, 1.6, 0, 0, -.1, 'brick', q ? times(RED, .7) : weathered(times(RED, .8), { h: 3, seed: 12 }), { no: 'b' }); V.add(put(slat(7.3, .08, 2.1, true), { rot: [.16, 0, 0] }), 'slate', { at: [0, 2.34, 0], tint: times(SLATE, .9) }); if (q < 2) V.add(slat(7, .34, 1.55, true), 'brick', { at: [0, 2.1, -.12], tint: times(RED, .6) });
      for (let i = 0; i < 5; i++) { const x = -2.8 + i * 1.4, ajar = i === 3; V.add(pane(.8, 2), 'paint', { at: [x, .02, .704], tint: DARK }); if (q === 2) continue; for (const e of [-1, 1]) cr(V, .09, 2.06, .06, x + e * .44, 0, .72, 'paint', [.20, .26, .22], { no: 'kb' }); const L = new Shape(); cr(L, .76, 1.62, .04, .38, .24, 0, 'planks', [.36, .48, .40], { no: '' }); for (const y of [.42, 1.6]) cr(L, .7, .1, .03, .38, y, .03, 'planks', [.3, .4, .34], { no: 'k' }); V.join(L, { at: [x - .38, 0, .735], rot: [0, ajar ? -1.2 : 0, 0] }); if (ajar) { cr(V, .7, .42, .2, x, .02, .72, 'planks', [.5, .4, .3], { no: 'kb' }); } }
      s.join(V, at(Y.privies)); }
    return s;
  }), { reach: 1.2 });
}

/* ---------------------------------------------------------------- its rooms */
const glazed = (t = GLAZE, h = 1.3) => low(t, h, 'lino'), OAK = [.50, .36, .24], CREAM = [.64, .56, .38], klass = (t, d) => ({ lining: gloss(t), dado: low(d, 1.3), floor: floorOf(OAK, 'planks'), ceiling: { layer: 'paint', tint: [.56, .53, .45] }, skirting: { layer: 'paint', tint: [.12, .08, .05] } });
const SCHOOL = { sash: true, bars: 1, trim: gloss([.42, .38, .30]), glass: { layer: 'glass', tint: [.8, .9, .95] }, seed: 72, papers: {
  walls: klass([.54, .56, .46], [.16, .22, .18]), tally: klass([.62, .54, .38], [.30, .20, .12]), lantern: klass([.70, .58, .36], [.22, .30, .22]), shoes: klass([.50, .54, .54], [.14, .20, .24]), head: { ...klass([.58, .42, .26], [.20, .12, .07]), dado: low([.30, .19, .12], 1.5, 'planks') },
  coats: { lining: gloss(CREAM), dado: glazed(), floor: floorOf([.46, .20, .13]), ceiling: { layer: 'paint', tint: [.52, .49, .41] }, skirting: null }, corr: { lining: gloss(CREAM), dado: glazed(), floor: floorOf([.44, .20, .14]), ceiling: { layer: 'paint', tint: [.50, .47, .39] }, skirting: null },
  hall: { lining: gloss([.60, .54, .40]), dado: low([.40, .26, .16], 1.9, 'planks'), floor: floorOf([.66, .46, .28], 'planks'), ceiling: { layer: 'planks', tint: [.34, .27, .20] }, skirting: null }, stage: { lining: gloss([.20, .15, .12]), floor: floorOf(OAK, 'planks'), ceiling: floorOf(DARK, 'paint'), skirting: null }, wing: { lining: { layer: 'brick', tint: [.60, .52, .44] }, floor: floorOf(OAK, 'planks'), ceiling: floorOf([.2, .17, .14], 'planks'), skirting: null },
  kitchen: { lining: gloss([.60, .62, .50]), dado: low([.70, .72, .62], 1.5, 'lino'), floor: floorOf([.40, .22, .16]), ceiling: CEIL, skirting: null }, lobby: { lining: gloss([.46, .46, .38]), dado: glazed(), floor: floorOf([.34, .33, .30], 'concrete'), ceiling: CEIL, skirting: null }, boiler: { lining: { layer: 'brick', tint: [.56, .46, .40] }, floor: floorOf([.28, .27, .26], 'concrete'), ceiling: { layer: 'concrete', tint: [.34, .33, .31] }, skirting: null }
} };
SCHOOL.papers.wing2 = SCHOOL.papers.behind = SCHOOL.papers.wing;
const bench = (s, q, x, z, yaw, c = [.9, .6, .38], y = .03) => {        // a child's chair
  const m = new Shape(); if (q < 2) { cr(m, .32, .025, .3, 0, .33, 0, 'planks', c, { no: q ? 'bk' : 'k' }); cr(m, .3, .12, .02, 0, .52, -.15, 'planks', c, { no: 'blr' }); for (const e of [-1, 1]) { cr(m, .025, .62, .025, e * .14, 0, -.14, 'planks', times(c, .8), { no: q ? 'btkl' : e > 0 ? 'btl' : 'btr' }); cr(m, .025, .33, .025, e * .14, 0, .13, 'planks', times(c, .8), { no: q ? 'btkl' : 'btk' }); } } s.join(m, { at: [x, y, z], rot: [0, yaw, 0] });
};
// A board full of strokes, row under row, none of them struck out. The last one was drawn down to the frame, and off it.
function tally(s, q, x, y, z, w, h, yaw, rows) {
  const at = (m, layer, tint, u = 0, v = 0, d = 0) => { const c = Math.cos(yaw), n = Math.sin(yaw); s.add(m, layer, { at: [x + u * c + d * n, y + v, z - u * n + d * c], rot: [0, yaw, 0], tint }); }; at(slat(w + .16, h + .16, .04), 'planks', [.8, .52, .32], 0, -.08, .02); at(pane(w, h), 'paint', [.020, .034, .029], 0, 0, .056); if (q === 2) { at(pane(w * .9, h * .8), 'paint', [.09, .10, .09], 0, h * .1, .07); return; }
  at(slat(w, .03, .09), 'planks', [.8, .52, .32], 0, -.1, .07); const r = rng(41), n = Math.floor((w - .3) / (q ? .19 : .075)); for (let j = 0; j < rows; j++) { const last = j === rows - 1, H = (h - .24) / rows; for (let i = 0; i < n * (last ? .58 : 1); i++) { const u = -w / 2 + .16 + i * (q ? .19 : .075) + (r() - .5) * .012, v = h - .12 - (j + 1) * H, a = (r() - .5) * .022, l = H * (.62 + r() * .2), t = q ? .013 : .006 + r() * .004; at(poly(i % 2 ? [[-t * 1.5, 0], [t * 1.5, 0], [a, l]] : [[a, 0], [t * 1.5, l], [-t * 1.5, l]]), 'paint', times([.70, .69, .62], .6 + r() * .6), u, v, .074); } if (last) at(poly([[-.008, -v0(h, rows, j)], [.008, -v0(h, rows, j)], [.007, H * .8], [-.006, H * .8]]), 'paint', [.72, .7, .62], -w / 2 + .16 + Math.floor(n * .58 + 1) * (q ? .19 : .075), h - .12 - (j + 1) * H, .076); }
}
const v0 = (h, rows, j) => h - .12 - (j + 1) * (h - .24) / rows;
const pendantOf = (s, q, x, z, top, y) => { if (q === 2) return; rod(s, [x, top, z], [x, y + .16, z], .008, 'paint', DARK, 3); s.add(lathe([[.24, 0], [.19, .07], [.05, .15], [.045, .2]], q ? 5 : 9), 'paint', { at: [x, y, z], tint: [.10, .17, .13] }); s.add(put(oval(.235, .235, q ? 5 : 9), { rot: [E, 0, 0] }), 'paint', { at: [x, y + .015, z], tint: [.3, .3, .26] }); };
function schoolFront(s, q) {
  // The bell's rope, through a hole in the ceiling, with a grip of wool where one takes hold of it. It stirs a little.
  if (q < 2) { const sway = (x, y) => .3 * smooth(4, 1.2, y); s.add(tube([[.4, 4, 9.7, .013], [.42, 2.4, 9.68, .013], [.4, .95, 9.7, .012]], q ? 3 : 5, { cap: false }), 'cloth', { tint: [1, .82, .55], sway }); s.add(tube([[.405, 1.72, 9.69, .014], [.405, 1.66, 9.69, .03], [.4, 1.2, 9.7, .03], [.4, 1.14, 9.7, .014]], q ? 4 : 7, { cap: false }), 'cloth', { tint: (x, y) => Math.floor(y * 9) % 2 ? [.55, .09, .07] : [.75, .68, .52], sway }); s.add(put(oval(.09, .09, 8), { rot: [E, 0, 0] }), 'paint', { at: [.4, 3.99, 9.7], tint: DARK }); }
  for (const [x, z] of [[-19, 11], [-14, 11], [2.2, 10.8], [8, 10.8], [14, 11.6], [-8, 9.4]]) pendantOf(s, q, x, z, 4, 2.95); tally(s, q, 17.6, 1.0, 7.1, 6.4, 1.95, 0, 8);
  // chalk on the floor of the first room: a ring in its middle, where the desks were; in it a pair of prints, turned to the wall
  if (q < 2) { s.add(put(ringOf(.85, .022, q ? 10 : 26, .25, 6.2), FLOOR), 'paint', { at: [-16.4, .038, 10.8], tint: [.5, .5, .46] }); if (!q) for (const e of [-1, 1]) s.add(put(ribbon([[e * .07, -.1, .03], [e * .075, .02, .026], [e * .08, .1, .036]]), FLOOR), 'paint', { at: [-16.4, .039, 10.8], tint: [.42, .42, .4] }); }
  // The headmaster's: what lies on the desk, and its brothers on the wall, all of a length; a child's chair before it.
  if (!q) { s.add(tube([[-8.62, .815, 11.35, .011], [-7.62, .815, 11.6, .009]], 5), 'planks', { tint: [1.5, 1, .55] }); s.add(tube([[-8.62, .815, 11.35, .011], [-8.72, .815, 11.36, .011], [-8.76, .815, 11.44, .011], [-8.7, .815, 11.49, .01]], 5), 'planks', { tint: [1.5, 1, .55] }); }
  if (q < 2) { /* (the laths end them above and below: nothing may stand out past a lath, it would make a row of crosses) */ cr(s, .06, .07, 1.1, -5.13, 1.88, 10.4, 'planks', [.7, .45, .28], { no: 'r' }); cr(s, .06, .07, 1.1, -5.13, .92, 10.4, 'planks', [.7, .45, .28], { no: 'r' }); for (let i = 0; i < 6; i++) if (i !== 2) rod(s, [-5.17, .95, 9.98 + i * .17], [-5.17, 1.92, 9.98 + i * .17], .01, 'planks', [1.4, .95, .5], q ? 3 : 4); } bench(s, q, -8, 10.2, 0);
  // pictures of the years, one after another, faces rubbed out, fewer each year
  if (q < 2) for (let k = 0; k < 4; k++) { cr(s, .5, .36, .02, -10.2 + k * .72, 1.7, 14.55, 'planks', [.5, .34, .22], { no: 'k', rot: [0, PI, 0] }); s.add(pane(.44, .3), 'paint', { at: [-10.2 + k * .72, 1.73, 14.526], rot: [0, PI, 0], tint: [.42, .38, .3] }); if (!q) for (let i = 0; i < 10 - k * 3; i++) s.add(oval(.017, .021, 6), 'paint', { at: [-10.36 + k * .72 + (i % 5) * .08, 1.94 - (i / 5 | 0) * .09, 14.512], rot: [0, PI, 0], tint: i % 4 ? [.75, .7, .58] : [.12, .1, .08] }); }
  cr(s, 1.4, .62, .6, 8, .02, 14.2, 'planks', [.6, .42, .28]); if (!q) { const r = rng(9); for (let i = 0; i < 9; i++) s.add(slat(.14 + r() * .1, .06, .2, true), 'cloth', { at: [7.5 + r(), .64 + (i % 2) * .05, 14.05 + r() * .3], rot: [0, r() * 6, 0], tint: times([[.8, .2, .14], [.3, .42, .6], [.8, .7, .4]][i % 3], .7) }); }      // what nobody came to ask for
}
function schoolSide(s, q) {
  for (const x of [-2, 5]) globe(s, q, x, 5.7, 2.95, 4); for (const [x, z] of [[-18, -7], [-18, -12]]) pendantOf(s, q, x, z, 4, 2.95); if (!q) for (const x of [-9, 12.4]) rod(s, [x, 4, 5.7], [x, 2.8, 5.7], .01, 'paint', DARK, 3);
  // The lit room: strings from wall to wall with paper lanterns on them (dark here; burning, they are drawn over these), and
  // small chairs in a ring, looking in. One has been drawn back, to let somebody through.
  lanterns(s, q, false); school.seats.side.forEach(([x, z, yaw], i) => bench(s, q, x, z, yaw, i % 3 ? [.9, .6, .38] : [.36, .5, .44])); if (q < 2) s.add(put(oval(.3, .3, q ? 6 : 12), FLOOR), 'carpet', { at: [-18.2, .035, 2.2], tint: [.4, .1, .07] }); if (!q) cr(s, .3, .26, .3, -18.2, .035, 2.2, 'paint', [.42, .10, .06], { rot: [0, .4, 0] }), cr(s, .05, .27, .31, -18.2, .035, 2.2, 'paint', [.7, .6, .2], { rot: [0, .4, 0] });      // a present, wrapped
  if (q < 2) for (let i = 0; i < 9; i++) { const y = 1.5 + (i % 2) * .5; if (i > 6) break; s.add(pane(.34, .4), 'paint', { at: [-21.585, y, 5.6 - i * .12 - (i % 2) * .4 - i * .35 + (i > 1 ? -.35 : 0)], rot: [0, E, (i % 3 - 1) * .03], tint: [.72, .68, .56] }); }
}
function schoolBack(s, q) {
  for (const [x, z] of [[12.2, -8], [18.6, -5.6]]) pendantOf(s, q, x, z, 4, 2.95);
  // the scullery's great pots
  if (q < 2) for (const [x, z, k] of [[21.3, 3.2, 1], [21.3, .5, .9], [15.5, .2, 1.1]]) { const y = x > 20 ? .94 : .76; turn(s, [[.17 * k, 0], [.19 * k, .02], [.19 * k, .3 * k], [.2 * k, .31 * k], [.17 * k, .3 * k], [.16 * k, .1]], q ? 7 : 14, x, y, z, 'paint', [.5, .53, .54]); }
  // The boiler room: its pipes, a shovel against the wall.
  if (q < 2) { for (const [y, z, r, t] of [[3.1, -14.2, .1, [.8, .74, .62]], [2.75, -14.3, .07, [.4, .12, .08]]]) rod(s, [14.7, y, z], [21.5, y, z], r, r > .08 ? 'cloth' : 'paint', t, q ? 4 : 8); pipe(s, [[19.4, 3.1, -14.2], [19.4, 3.1, -10], [19.4, 2.4, -9.6]], .09, 'cloth', [.8, .74, .62], q ? 4 : 8); rod(s, [15, .1, -3.4], [15.2, 1.5, -3.2], .016, 'planks', [.9, .65, .4], 4); cr(s, .26, .34, .03, 15, .02, -3.42, 'iron', [.6, .6, .6], { no: '', rot: [.15, 0, .1] }); }
}
const STRINGS = [[-21.5, 3.1, 5.6, -14.2, 3.0, 4.4], [-21.5, 3.15, 2.9, -14.2, 3.2, 1.4], [-21.5, 3.0, .3, -14.2, 3.1, -1.6]], PAPER = [[1, .22, .08], [1, .66, .16], [.42, .72, .26], [1, .84, .52]];
function lanterns(s, q, on) {
  STRINGS.forEach(([x0, y0, z0, x1, y1, z1], k) => {
    const p = t => [lerp(x0, x1, t), lerp(y0, y1, t) - .42 * Math.sin(PI * t), lerp(z0, z1, t)]; if (!on && q < 2) s.add(tube(Array.from({ length: q ? 4 : 9 }, (_, i) => [...p(i / (q ? 3 : 8)), .006]), 3, { cap: false }), 'paint', { tint: DARK }); if (q === 2 && !on) return;
    for (let i = 0; i < 6; i++) { const t = (i + .5) / 6, [x, y, z] = p(t), dead = (i * 5 + k * 3) % 11 === 4, c = PAPER[(i + k * 2) % 4], n = q === 2 ? 3 : q ? 5 : 8, R = on ? 1.04 : 1, plain = q || !on && !dead, tall = (i + k) % 3 === 1; if (on && dead) continue; const pr = []; const m = tall ? 4 : 3; for (let j = 0; j <= m * 2; j++) { const v = j / (m * 2), w = tall ? .115 : .07 + .125 * Math.sin(PI * clamp(v * .9 + .05)); pr.push([(j % 2 ? w * 1.05 : w * .93) * R, -.06 - (1 - v) * (tall ? .36 : .3)]); }
      s.add(lathe(plain ? pr.filter((_, j) => j % (q === 2 ? 4 : 2) === 0) : pr, plain && !q ? 5 : n, { hard: 20 }), 'paint', { at: [x, y, z], tint: on ? times(c, 1.25) : dead ? times(c, .16) : times(c, .5), glow: on ? (a, b) => .10 + .30 * Math.exp(-(((b - y + .24) / .11) ** 2)) : 0 }); if (!q && !on) rod(s, [x, y, z], [x, y - .06, z], .004, 'paint', DARK, 3); }
  });
}
function schoolHall(s, q) {
  const C = school.curtain;
  // Two panes in the ceiling, under the roof lights.
  for (const x of [-9.5, 5.5]) { s.add(put(pane(3, 2), { rot: [E, 0, 0] }), 'glass', { at: [x, 5.58, -5], tint: [2, 2.4, 2.6], glow: .12 }); if (q < 2) for (let i = 0; i < 5; i++) cr(s, i % 4 ? .05 : .12, .06, 2.1, x - 1.5 + i * .75, 5.53, -4, 'paint', [.42, .38, .30], { no: 't' }); }
  // Lines of three games one over another, worn through to the boards at the middle.
  if (q < 2) { const line = (m, x, z, c, a = 0) => s.add(m, 'paint', { at: [x, .036 + (q ? .006 : 0), z], rot: [-E, a, 0], tint: q ? times(c, .7) : (px, y, pz) => times(c, .45 + .6 * smooth(-.3, .3, fbm(px * 1.3, 0, pz * 1.3, 8, 2))) }); line(ringOf(1.8, .025, q ? 12 : 28), -2, -3.4, [.5, .48, .4]); line(ringOf(4.4, .025, q ? 10 : 20, -PI / 2, PI / 2), -13.4, -3.4, [.45, .10, .06]); line(ringOf(4.4, .025, q ? 10 : 20, PI / 2, PI * 1.5), 9.4, -3.4, [.45, .10, .06]); }
  // Chairs set out for whoever was to see it: small ones, in three rows, an aisle down their middle.
  for (const [x, z, yaw] of school.seats.hall) bench(s, q, x, z, yaw);
  // The stage: boards, a step to it, its frame painted once with gold; the curtain, and what shows between.
  cr(s, 16, .95, .06, -2, 0, -11.27, 'planks', [.5, .34, .22], { no: 'kb', along: [1, 0, 0] }); s.add(put(flat(15.7, 1.9), {}), 'planks', { at: [-2, .955, -12.4], tint: [.5, .37, .25] }); if (q < 2) { cr(s, 1.1, .32, .36, -10.2, .02, -11.05, 'planks', [.6, .42, .28]); cr(s, 1.1, .64, .3, -10.2, .02, -11.2, 'planks', [.6, .42, .28]); }
  for (const e of [-1, 1]) cr(s, .34, 3.7, .14, C.x + e * 4.66, .95, -11.19, 'paint', [.30, .22, .09], { no: 'kb' }); cr(s, 9.7, .42, .16, C.x, 4.3, -11.18, 'paint', [.30, .22, .09], { no: 'k' }); if (q < 2) s.add(cloth((u, v) => [C.x + (u - .5) * 9, 3.72 + v * .6 - (v < .3 ? .16 * Math.abs(Math.sin(u * PI * 7)) : 0), -11.36 + .03 * Math.sin(u * 60)], q ? 8 : 35, 2, 9, .6), 'carpet', { tint: [.34, .06, .04] });
  for (const e of [-1, 1]) { const n = q === 2 ? 1 : q ? 9 : 40, a = C.gap / 2, W = C.half - a - .05; s.add(cloth((u, v) => { const g = e > 0 ? u : 1 - u, x = C.x + e * (a + g * W), k = q === 2 ? 0 : .09; return [x, .97 + v * 3.3, C.z + k * Math.sin(g * 58) * (.55 + .45 * (1 - v)) + .03 * Math.sin(g * 13) + (g < .04 ? .07 : 0)]; }, n, q === 2 ? 1 : 4, W, 3.3), 'carpet', { tint: (x, y, z) => times([.44, .075, .05], (.62 + 2.6 * (z - C.z)) * (.75 + .25 * smooth(1, 2.6, y))), sway: (x, y) => .1 * smooth(3.6, 1, y) * smooth(1.4, .2, Math.abs(x - C.x)) }); }
  bench(s, q, C.x + .02, -12.55, 0, [.95, .62, .38], .955);
  // On the front wall the bars one climbs, level, between their posts. Ropes, let down, their ends tied off at a height that serves nothing.
  for (let k = 0; k < 4; k++) { const x0 = -4.3 + k * 1.28; for (const e of [0, 1.16]) cr(s, .05, 2.5, .12, x0 + e, .03, 4.22, 'planks', [.9, .62, .4], { no: 'bkt' }); if (q < 2) for (let i = 0; i < (q ? 5 : 9); i++) cr(s, 1.12, .035, .04, x0 + .58, .3 + i * 2.15 / (q ? 5 : 9), 4.17, 'planks', [1.1, .78, .5], { no: 'klr' }); }
  for (let i = 0; i < 5; i++) { const x = 3.4 + i * 1.05, z = -3.2, tied = i !== 2, end = tied ? 1.55 : .55; if (q === 2) continue; s.add(tube([[x, 5.6, z, .021], [x + .03, 3, z, .021], [x, end, z, .021]], q ? 3 : 5), 'cloth', { tint: [.95, .74, .46], sway: (a, y) => .16 * smooth(5, 1, y) }); if (!q) { turn(s, [[0, -.1], [.045, -.06], [.05, 0], [.03, .06], [.02, .08]], 5, x, end, z, 'cloth', [.8, .6, .36]); if (tied) s.add(lathe([[.06, -.02], [.085, 0], [.06, .02], [.045, 0], [.06, -.02]], 6, { hard: 90 }), 'cloth', { at: [x, end + .12, z], rot: [.3, 0, .3], tint: [.8, .6, .36] }); } } cr(s, 4.8, .12, .09, 5.5, 5.46, -3.2, 'iron', [.5, .5, .5], { no: 't' });
  // the vaulting horse
  if (q < 2) { s.add(q ? slat(1.5, .34, .4, true) : box(1.5, .36, .42, .09), 'carpet', { at: [-10.6, .84, 1.5], tint: [.42, .24, .13] }); for (const a of [-1, 1]) for (const c of [-1, 1]) rod(s, [-10.6 + a * .6, .88, 1.5 + c * .13], [-10.6 + a * .72, .03, 1.5 + c * .3], .03, 'planks', [.9, .62, .4], 4); } else cr(s, 1.5, .5, .4, -10.6, .7, 1.5, 'carpet', [.36, .2, .11]);
}
function glowRoom() { return [0, 1, 2].map(q => { const s = new Shape(); lanterns(s, q, true); return s; }); }
function glowDim() {
  return [0, 1, 2].map(q => {
    const s = new Shape(), n = q ? 5 : 9; if (q < 2) { burning(s, 12.4, 2.7, 5.7, .17, [1.3, .9, .5], .9, n); burning(s, -9, 2.7, 5.7, .17, [1.2, .95, .6], .8, n); for (const [x, z] of [[2.2, 10.8], [-14, 11], [-18, -7]]) burning(s, x, 2.93, z, .1, [1.5, 1.05, .56], 1, n); burning(s, 16.6, 2.7, 1, .14, [1, 1.2, .8], .9, n); if (!q) for (const [x, z] of [[16.6, 1]]) rod(s, [x, 4, z], [x, 2.84, z], .008, 'paint', DARK, 3); }
    // the lamp over the board; the headmaster's; what burns behind the curtain; the boiler's eye; the one over the door
    cr(s, 1.7, .03, .06, 17.6, 3.02, 7.42, 'paint', [1.5, 1.2, .8], { no: 't', glow: 1 }); if (!q) { cr(s, 2, .08, .16, 17.6, 3.06, 7.38, 'paint', [.12, .13, .12], { no: 'b' }); for (const x of [-.8, .8]) rod(s, [17.6 + x, 3.1, 7.12], [17.6 + x, 3.1, 7.38], .012, 'paint', DARK, 3); }
    s.add(put(oval(.07, .07, 8), { rot: [E, 0, 0] }), 'paint', { at: [-7.5, 1.16, 11.76], tint: [1.5, 1.1, .6], glow: 1 }); s.add(cloth((u, v) => [school.curtain.x + (u - .5) * 4, 1 + v * 3, -13.32], q ? 4 : 8, q ? 3 : 7), 'cloth', { tint: [1, .62, .26], glow: (x, y) => .22 * Math.exp(-(((y - 2.1) / .75) ** 2) - ((x - school.curtain.x) / .9) ** 2) });
    s.add(pane(.24, .03), 'paint', { at: [16.44, .74, -9.2], rot: [0, -E, 0], tint: [1, .3, .06], glow: 1 }); s.add(both(lathe([[.05, .16], [.2, 0]], q ? 6 : 12)), 'paint', { at: [0, 3.44, 15.95], tint: [.2, .24, .2] }); burning(s, 0, 3.42, 15.95, .1, [1.6, 1, .42], 1, n);
    return s;
  });
}
function desks() {
  return done([0, 1, 2].map(q => { const s = new Shape(), n = [[-1.47, 0], [-.49, .03], [.49, -.02], [1.47, .04]]; n.forEach(([x, z], i) => { if (q === 2) { cr(s, .6, .14, .42, x, .6, .24, 'planks', [.8, .52, .33], { no: '' }); cr(s, .56, .04, .26, x, .42, -.31, 'planks', [.8, .52, .33], { no: '' }); return; } furnish(s, { id: 'care_desks', w: 9, d: 9, out: [], floor: false, insides: { a: [P.stuff('desk_school', x, z, (i % 3 - 1) * .035, { seed: 3 + i, tint: times([1, .64, .4], .86 + i * .09) })] } }, q, 'a', { lights: false }); }); return s; }), { reach: .5, dark: .5, rays: 16 });
}
function shoes() {
  return done([0, 1, 2].map(q => { const s = new Shape(), r = rng(12); for (const x of [-1.47, -.49, .49, 1.47]) { if (q === 2) { cr(s, .2, .06, .18, x, 0, 0, 'paint', DARK); continue; } const c = r.pick([[.06, .045, .04], [.16, .07, .04], [.20, .04, .03], [.05, .06, .09]]), a = (r() - .5) * .3; for (const e of [-1, 1]) { const m = put(lathe([[.030, 0], [.034, .012], [.031, .035], [.012, .05]], q ? 5 : 8, { squash: 2.3 }), { at: [e * .042, 0, .02] }), k = put(lathe([[.027, 0], [.028, .04], [.026, .062], [.021, .062], [.02, .03]], q ? 5 : 8), { at: [e * .042, 0, -.035] }); for (const g of [m, k]) s.add(g, 'paint', { at: [x, 0, 0], rot: [0, a, 0], tint: c }); if (!q) s.add(slat(.05, .012, .014, true), 'paint', { at: [x + e * .042, .05, -.005], rot: [0, a, 0], tint: times(c, 1.7) }); } } return s; }), { reach: .3, dark: .5, rays: 12 });
}
function rack() {                                         // hooks at the height of a chest of ten years, on both sides; a few coats nobody fetched
  return done([0, 1, 2].map(q => {
    const s = new Shape(), WOOD = [.78, .50, .31], r = rng(6); for (const e of [-1, 1]) { cr(s, .07, 1.28, .07, e * 1.42, 0, 0, 'planks', WOOD); cr(s, .07, .06, .58, e * 1.42, 0, 0, 'planks', WOOD); } cr(s, 2.8, .16, .035, 0, 1.02, 0, 'planks', WOOD, { no: '', along: [1, 0, 0] }); cr(s, 2.8, .03, .5, 0, .34, 0, 'planks', WOOD, { no: '', along: [1, 0, 0] }); if (q < 2) cr(s, 2.8, .025, .46, 0, .1, 0, 'planks', times(WOOD, .8), { no: '', along: [1, 0, 0] });
    if (q === 2) { cr(s, .5, .5, .3, .5, .5, 0, 'carpet', [.2, .2, .22]); return s; }
    for (const e of [-1, 1]) for (let i = 0; i < 9; i++) { const x = -1.24 + i * .31, k = r(); if (!q) s.add(tube([[x, 1.12, e * .018, .006], [x, 1.1, e * .07, .006], [x, 1.14, e * .085, .008]], 3), 'iron', { tint: [.7, .6, .4] });
      if (k < .4) {      // a coat: it hangs by its loop, from narrow shoulders, its sleeves a little forward
        const c = r.pick([[.34, .10, .08], [.12, .16, .26], [.22, .20, .15], [.17, .13, .10], [.10, .17, .13]]), L = .52 + r() * .12, W = v => v > .97 ? .03 : v > .9 ? .115 : lerp(.15, .12, v), dark = (a, y) => times(c, .62 + .5 * smooth(.6, 1.05, y));
        s.add(cloth((u, v0) => { const v = [0, .5, .9, 1][Math.round(v0 * 3)], a = (u - .5) * PI * 1.04, w = W(v); return [x + e * Math.sin(a) * w, 1.1 - (1 - v) * L, e * (.025 + Math.cos(a) * w * .42 + (q ? 0 : .012 * Math.sin(u * 26) * (1 - v)))]; }, q ? 3 : 7, 3), 'carpet', { tint: dark });
        if (!q) for (const o of [-1, 1]) s.add(tube([[x + o * .115, 1.04, e * .05, .034], [x + o * .15, .86, e * .075, .034], [x + o * .145, .72, e * .1, .03]], 4, { cap: false }), 'carpet', { tint: dark });
      }
      if (!q && k > .5) { const c = r.pick([[.06, .045, .04], [.16, .07, .04], [.20, .04, .03]]); for (const o of [-.04, .04]) s.add(slat(.055, .055, .15, true), 'paint', { at: [x + o, .125, e * .14], rot: [0, (r() - .5) * .2, 0], tint: c }); } }
    return s;
  }), { reach: .5, dark: .5, rays: 16 });
}

/* ================================================================ all of them */
await build({
  care_clinic: clinicShell, care_clinic_front: inside(clinic, CLINIC, 'front', clinicFront), care_clinic_hall: inside(clinic, CLINIC, 'hall', clinicHall), care_clinic_back: inside(clinic, CLINIC, 'back', clinicBack), care_clinic_glow_ward: glowWard, care_clinic_glow_cold: glowCold,
  care_globe: globeLit, care_swing: swing, care_chairs: chairs, care_sheets: sheets,
  care_school: schoolShell, care_school_front: inside(school, SCHOOL, 'front', schoolFront), care_school_side: inside(school, SCHOOL, 'side', schoolSide), care_school_back: inside(school, SCHOOL, 'back', schoolBack), care_school_hall: inside(school, SCHOOL, 'hall', schoolHall), care_school_glow_room: glowRoom, care_school_glow_dim: glowDim, care_school_yard: schoolYard,
  care_desks: desks, care_shoes: shoes, care_rack: rack
});
