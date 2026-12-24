// The Folded Town: what is parked in its streets, or was left there: cars, vans, a lorry, a milk float, a caravan, a boat, and
// the bus the survivors came in. About 1965 to 1979, no make: every line of them is our own. How a car is made: ../car.mjs.
import { Shape, box, put, lathe, cylinder, sheet, tube, extrude, normals, warp, build, rng, clamp, lerp, smooth, fbm, face, boxUV } from '../../plain/kit.mjs';
import { vehicle, coat, clean, wheel, curve, chrome, painted, misted, mul, net, sweep, ribbon, both, back, mirror, orient, join2, noseAt, plate, suitcase, sink, lampRound, grille, number, wipers, handle, mirrors, aerial, deckLine, flankAt, glazed, bend, DARK, RUBBER, TYRE, LENS } from '../car.mjs';

const done = (list, o = {}) => list.map((s, i) => i === 2 ? s : s.shade({ rays: i ? 20 : 40, reach: 1.1, dark: .3, ...o }));
const levels = (S, state, more) => done([0, 1, 2].map(q => { const s = vehicle(S, q, state); if (more) more(s, q); return s; }));
const AMBER = [.5, .2, .03], RED = [.34, .025, .02], line = (a, b, n) => Array.from({ length: n + 1 }, (_, i) => a.map((v, j) => lerp(v, b[j], i / n)));

/* ---------------------------------------------------------------- the saloon: four doors, a long bonnet, a waist that kicks up */
const SALOON = {
  front: { z: 2.1, bow: .07, r: .1, low: .27 }, rear: { z: -2.1, bow: .05, r: .1, low: .3 }, low: .2, crease: .72,
  half: curve([[2.1, .765], [1.35, .815], [0, .83], [-1.2, .815], [-2.1, .75]]), belt: curve([[2.1, .775], [1.3, .845], [.8, .875], [-.2, .89], [-1.05, .915], [-1.5, .9], [-2.1, .855]]), sill: curve([[2, .25], [1.6, .2], [-1.5, .2], [-2, .28]]),
  crown: () => .035, lump: (i, z) => z > 0 ? .022 * (1 - smooth(.3, .5, Math.abs(i))) : -.006, bonnet: .76, boot: -1.2, at: [.82, -.2], door: [.82, -.2],
  arches: [{ z: 1.33, y: .285, R: .335, tall: .325, r: .295 }, { z: -1.17, y: .285, R: .335, tall: .315, r: .295 }],
  glass: { a: [.86, .4], c: [-1.32, -.9], top: curve([[.4, .565], [-.2, .59], [-.9, .56]]), cant: curve([[.4, 1.275], [-.2, 1.3], [-.9, 1.27]]), crown: .075, bowA: [.12, .1], bowC: [.1, .07] },
  wins: { side: [{ u0: .05, u1: .475, v0: .05, v1: .86, n: 2 }, { u0: .52, u1: .845, v0: .05, v1: .86, n: 2, lean1: -.01 }], front: [{ u0: .05, u1: .95, v0: .06, v1: .9, r: [.03, .12], n: 6, rows: 2 }], rear: [{ u0: .08, u1: .92, v0: .1, v1: .88, r: [.04, .16], n: 5, rows: 2 }] },
  shuts: [[.82, .24, .86], [-.2, .24, .875], [-1.02, .62, .9]], bumpers: [{ y: .47, over: .36 }, { rear: true, y: .49, over: .4 }],
  dress(k) {
    grille(k, { w: .43, y0: .585, y1: .725, bars: 5 }); lampRound(k, 1, .575, .652, .078); number(k, 1, .37); number(k, -1, .62);
    for (const e of [1, -1]) { const x = (a, b) => e > 0 ? [a, b] : [-b, -a]; if (k.q === 2) { plate(k, -1, ...x(.4, .68), .6, .74, .004, 'paint', RED, 1, false); continue; } plate(k, 1, ...x(.42, .62), .54, .575, .01, 'paint', AMBER, 1, !k.q); plate(k, -1, ...x(.42, .57), .6, .735, .018, 'paint', RED, 1, !k.q); plate(k, -1, ...x(.57, .68), .6, .735, .018, 'paint', AMBER, 1, !k.q); plate(k, -1, ...x(.34, .42), .6, .735, .016, 'paint', LENS, 1, !k.q); }
    wipers(k, [[.3, .02, .62, .1], [.56, .02, .9, .1]]); handle(k, -.08, .76); handle(k, -.9, .78); mirrors(k, 1.42, .86, { arm: .1 }); aerial(k, .95, -.82, .62);
    for (const i of [-.87, .87]) deckLine(k, [[.8, i], [1.2, i], [1.6, i], [1.96, i]]); deckLine(k, [[1.97, -.87], [2.0, -.45], [2.01, 0], [2.0, .45], [1.97, .87]].map(([z, i]) => [z - .02, i]));
    if (!k.T.boot) { for (const i of [-.87, .87]) deckLine(k, [[-1.4, i], [-1.75, i], [-2.0, i]]); }
    if (!k.q) { trimLine(k, 1.62, -1.98, .74); badge(k); exhaust(k, .45); }
  }
};
// A bright line along the flank, broken by the arches' ends and the doors.
function trimLine(k, z0, z1, t, h = .016, tint = chrome(.9)) {
  const y = z => k.S.low + (k.S.belt(z) - k.S.low) * t, run = (a, b, n, e) => { const zs = Array.from({ length: n + 1 }, (_, i) => lerp(a, b, i / n)), P = zs.map(z => flankAt(k.S, z, y(z), .001)), m = orient(sweep(P, P.map(() => [1, 0, 0]), [[0, h], [.012, 0], [0, -h]], 70)); k.s.add(clean(e > 0 ? m : mirror(m)), 'paint', { tint }); };
  run(z0, z1, 6, 1); if (k.T.door) { run(z0, k.S.door[0], 2, -1); run(k.S.door[1], z1, 4, -1); } else run(z0, z1, 6, -1);
}
function badge(k) { plate(k, -1, -.05, .05, .775, .8, .012, 'paint', chrome(.9), 1, false); }
function exhaust(k, x) { const z = k.S.rear.z; k.s.add(tube([[x, .27, z + .5, .022], [x, .255, z + .05, .022], [x, .25, z - .03, .022]], 6), 'iron', { tint: [.24, .2, .18] }); }


/* ---------------------------------------------------------------- the estate: the same front end, a long flat roof, a tailgate */
const ESTATE = {
  ...SALOON, front: { z: 2.14, bow: .06, r: .11, low: .27 }, rear: { z: -2.2, bow: .035, r: .09, low: .3 }, boot: null,
  half: curve([[2.14, .77], [1.35, .82], [0, .835], [-1.3, .825], [-2.2, .775]]), belt: curve([[2.14, .785], [1.3, .85], [.85, .88], [-.2, .895], [-1.2, .905], [-2.2, .9]]), sill: curve([[2, .25], [1.6, .2], [-1.5, .2], [-2.1, .28]]),
  arches: [{ z: 1.36, y: .285, R: .335, tall: .33, r: .295 }, { z: -1.22, y: .285, R: .335, tall: .32, r: .295 }], lump: (i, z) => z > 0 ? .016 * smooth(.3, .45, Math.abs(i)) * (1 - smooth(.6, .8, Math.abs(i))) : 0,
  glass: { a: [.88, .43], c: [-2.17, -1.92], top: curve([[.43, .57], [-.4, .6], [-1.92, .585]]), cant: curve([[.43, 1.29], [-.4, 1.33], [-1.92, 1.31]]), crown: .07, bowA: [.12, .1], bowC: [.035, .03] },
  wins: { side: [{ u0: .035, u1: .345, v0: .05, v1: .85, n: 2 }, { u0: .375, u1: .645, v0: .05, v1: .85, n: 1 }, { u0: .675, u1: .945, v0: .05, v1: .85, n: 1 }], front: SALOON.wins.front, rear: [{ u0: .09, u1: .91, v0: .1, v1: .84, r: [.04, .16], n: 4 }] },
  shuts: [[.82, .24, .86], [-.2, .24, .875], [-1.05, .62, .9]], bumpers: [{ y: .47 }, { rear: true, y: .49 }], trim: 'rubber',
  dress(k) {
    grille(k, { w: .66, y0: .6, y1: .74, bars: 4, tint: [.2, .2, .2] }); lampRound(k, 1, .57, .67, .072); lampRound(k, 1, .4, .67, .06); number(k, 1, .37); number(k, -1, .6);
    for (const e of [1, -1]) { const x = (a, b) => e > 0 ? [a, b] : [-b, -a]; if (k.q === 2) { plate(k, -1, ...x(.56, .68), .56, .86, .004, 'paint', RED, 1, false); continue; } plate(k, 1, ...x(.5, .66), .55, .582, .01, 'paint', AMBER, 1, false); plate(k, -1, ...x(.56, .68), .66, .87, .018, 'paint', RED, 1, !k.q); plate(k, -1, ...x(.56, .68), .57, .655, .018, 'paint', AMBER, 1, !k.q); }
    wipers(k, [[.3, .02, .62, .1], [.56, .02, .9, .1]]); handle(k, -.08, .76); handle(k, -.92, .77); mirrors(k, .74, .87, { arm: .09, tint: DARK }); if (!k.q) { trimLine(k, 1.64, -2.04, .56, .022, RUBBER); exhaust(k, -.45); }
    for (const i of [-.87, .87]) deckLine(k, [[.8, i], [1.4, i], [2, i]]);
    if (k.q < 2 && k.T.load) roofLoad(k);
  }
};
// Two bars across the roof, and what somebody would not leave without.
function roofLoad({ s, H, q }) {
  const at = (u, w) => H.roof(u, w), y = at(.5, .4)[1];
  for (const w of [.22, .62]) { const z = at(.5, w)[2] - .05; s.add(clean(put(box(1.2, .03, .035), { at: [0, y + .035, z] })), 'paint', { tint: chrome(.6) }); if (!q) for (const e of [-1, 1]) s.add(clean(put(box(.03, .09, .05), { at: [e * .57, y - .055, z] })), 'paint', { tint: chrome(.6) }); }
  const zs = at(.5, .42)[2]; suitcase(s, [-.24, y + .065, zs], .03, .72, .19, .48, [.3, .17, .1], q); suitcase(s, [.32, y + .065, zs + .06], -.08, .4, .16, .6, [.16, .2, .2], q); suitcase(s, [-.2, y + .255, zs - .04], .12, .56, .15, .4, [.34, .3, .22], q);
}

/* ---------------------------------------------------------------- the small one: two doors, round as a loaf, wheels at its corners */
const SMALL = {
  front: { z: 1.6, bow: .11, r: .17, low: .27, round: 3 }, rear: { z: -1.6, bow: .1, r: .17, low: .28, round: 3 }, low: .19, crease: .8, trim: 'chrome', cap: 'dome',
  half: curve([[1.6, .67], [1, .735], [0, .75], [-1, .735], [-1.6, .665]]), belt: curve([[1.6, .68], [1.2, .78], [.6, .835], [-.4, .85], [-1.1, .83], [-1.6, .74]]), sill: curve([[1.5, .24], [1.2, .19], [-1.2, .19], [-1.5, .25]]),
  flank: [[0, .05], [.2, .018], [.5, 0], [.8, .006], [.84, .02], [.94, .035], [1, .07]], nose: [[0, .06], [.25, .012], [.55, 0], [.85, .02], [1, .06]],
  crown: () => .055, lump: (i, z) => z > 0 ? .02 * (1 - smooth(.35, .55, Math.abs(i))) : 0, bonnet: .62, boot: -1.12, at: [.64, -.42], door: [.64, -.42],
  arches: [{ z: 1.02, y: .25, R: .295, tall: .29, r: .26, w: .145 }, { z: -1.02, y: .25, R: .295, tall: .27, r: .26, w: .145 }],
  glass: { a: [.7, .32], c: [-1.38, -.92], top: curve([[.32, .52], [-.2, .55], [-.92, .515]]), cant: curve([[.32, 1.235], [-.2, 1.265], [-.92, 1.21]]), crown: .085, bowA: [.13, .11], bowC: [.12, .09], in: .085, bulge: .03 },
  wins: { side: [{ u0: .06, u1: .5, v0: .05, v1: .85, n: 2 }, { u0: .55, u1: .85, v0: .06, v1: .84, n: 2, r: [.05, .22], lean1: -.02 }], front: [{ u0: .06, u1: .94, v0: .08, v1: .88, r: [.05, .18], n: 5, rows: 2 }], rear: [{ u0: .14, u1: .86, v0: .16, v1: .8, r: [.07, .24], n: 4, rows: 2 }] },
  shuts: [[.64, .23, .82], [-.42, .23, .845]], bumpers: [{ y: .42, h: .045, over: .3 }, { rear: true, y: .43, h: .045, over: .3 }],
  dress(k) {
    grille(k, { w: .3, y0: .5, y1: .635, bars: 4 }); lampRound(k, 1, .455, .585, .083, { hood: .03 }); number(k, 1, .33, { w: .24 }); number(k, -1, .56, { w: .24 });
    for (const e of [1, -1]) { const x = (a, b) => e > 0 ? [a, b] : [-b, -a]; if (k.q === 2) { plate(k, -1, ...x(.4, .52), .5, .66, .004, 'paint', RED, 1, false); continue; } plate(k, -1, ...x(.42, .52), .56, .67, .02, 'paint', RED, 1, !k.q); plate(k, -1, ...x(.42, .52), .5, .558, .02, 'paint', AMBER, 1, !k.q); if (!k.q) plate(k, 1, ...x(.41, .5), .455, .485, .012, 'paint', AMBER, 1); }
    wipers(k, [[.3, .03, .6, .13], [.56, .03, .86, .13]]); handle(k, -.3, .74); mirrors(k, 1.05, .78, { arm: .08, r: .05 }); if (!k.q) { trimLine(k, 1.3, -1.35, .8, .01); exhaust(k, .3); }
    for (const i of [-.8, .8]) deckLine(k, [[.68, i], [.95, i], [1.2, i], [1.42, i * .97]]); if (!k.T.boot) for (const i of [-.72, .72]) deckLine(k, [[-1.2, i], [-1.4, i], [-1.5, i * .95]]);
  }
};

/* ---------------------------------------------------------------- the van: a stub of a nose, a tall body, doors at its back */
const VAN = {
  front: { z: 2.3, bow: .1, r: .16, low: .3 }, rear: { z: -2.36, bow: .01, r: .05, low: .34, n: 1 }, low: .24, crease: .82, cap: 'plain', trim: 'rubber',
  half: curve([[2.3, .84], [1.5, .915], [0, .93], [-2.36, .915]]), belt: curve([[2.3, .92], [1.8, 1.06], [1.45, 1.1], [0, 1.12], [-2.36, 1.12]]), sill: curve([[2.2, .3], [1.8, .25], [-2, .25], [-2.3, .34]]),
  crown: () => .05, lump: (i, z) => .015 * (1 - smooth(.4, .6, Math.abs(i))), bonnet: 1.55, boot: null, at: [1.34, .42, -.55, -1.9], door: [1.34, .42],
  arches: [{ z: 1.72, y: .32, R: .37, tall: .36, r: .325, w: .175 }, { z: -1.34, y: .32, R: .37, tall: .35, r: .325, w: .175 }],
  glass: { a: [1.72, 1.2], c: [-2.35, -2.3], top: curve([[1.2, .7], [.4, .79], [-2.3, .8]]), cant: curve([[1.2, 1.86], [.5, 1.97], [-2.3, 1.98]]), crown: .13, bowA: [.14, .12], bowC: [.01, .01], in: .055, bulge: .03, square: .33 },
  wins: { side: [{ u0: .05, u1: .305, v0: .06, v1: .74, n: 2, r: [.02, .1] }], front: [{ u0: .06, u1: .94, v0: .07, v1: .84, r: [.04, .12], n: 6, rows: 2 }], rear: [{ u0: .1, u1: .45, v0: .22, v1: .7, r: [.04, .1], n: 1 }, { u0: .55, u1: .9, v0: .22, v1: .7, r: [.04, .1], n: 1 }] },
  shuts: [[1.34, .28, 1.09], [.42, .28, 1.11]], bumpers: [{ y: .5, h: .06, out: .06, back: .3, tint: [.42, .43, .42] }],
  dress(k) {
    grille(k, { w: .42, y0: .64, y1: .83, bars: 4 }); lampRound(k, 1, .6, .735, .09); number(k, 1, .385);
    for (const e of [1, -1]) { const x = (a, b) => e > 0 ? [a, b] : [-b, -a]; if (k.q === 2) { plate(k, -1, ...x(.72, .84), .66, 1, .004, 'paint', RED, 1, false); continue; } plate(k, 1, ...x(.52, .68), .57, .61, .012, 'paint', AMBER, 1, false); plate(k, -1, ...x(.74, .84), .8, .98, .025, 'paint', RED, 1, !k.q); plate(k, -1, ...x(.74, .84), .69, .79, .025, 'paint', AMBER, 1, !k.q); if (!k.q) k.s.add(put(box(.22, .1, .1, .02), { at: [e * .72, .42, -2.41] }), 'iron', { tint: [.5, .5, .5] }); }
    number(k, -1, .52, { x: -.42, w: .24 }); wipers(k, [[.3, .02, .6, .12], [.56, .02, .88, .12]]); handle(k, .56, .98); mirrors(k, 1.42, 1.1, { arm: .16, r: .08, tint: DARK });
    if (k.q) return; if (!k.T.back) { const g = [.36, .5, .72, .945, .985, 1.09].map(y => [0, y, noseAt(k.S, -1, 0, y)[0][2] - .004]), h = [.01, .2, .4, .6, .8, .98].map(v => k.H.rear(.5, v)); k.s.add(ribbon([...g, ...h], [...g, ...h].map(() => [0, 0, -1]), .014, .004), 'paint', { tint: DARK }); k.s.add(put(box(.03, .16, .03), { at: [.09, .95, -2.37] }), 'paint', { tint: chrome(.9) }); }
    // The body's ribs, pressed in to stiffen it, and the sliding door's rail.
    for (const e of [1, -1]) { for (const u of [.43, .55, .67, .79, .91]) { const P = [.12, .5, .84].map(v => k.H.side(u, v)); k.s.add(coat(e > 0 ? orient(rib(P, .05, .012)) : mirror(orient(rib(P, .05, .012)))), 'paint', { tint: k.paint }); } }
  }
};
function rib(P, w, h) { return net(P.map((p, i) => { const o = i === 0 || i === P.length - 1 ? .001 : h; return [[p[0], p[1], p[2] + w / 2], [p[0] + o, p[1], p[2] + w / 5], [p[0] + o, p[1], p[2] - w / 5], [p[0], p[1], p[2] - w / 2]]; }), { hard: 30 }); }


/* ---------------------------------------------------------------- the lorry: a cab over its engine, a bed under a sagging canvas */
const LORRY = {
  front: { z: 4.12, bow: .05, r: .13, low: .5 }, rear: { z: 2.42, bow: 0, r: .04, low: .72, n: 1 }, low: .5, crease: .62, cap: 'plain', trim: 'rubber', gutter: true, rims: [.3, .3, .28],
  half: () => 1.14, belt: () => 1.62, sill: () => .62, flank: [[0, .02], [.3, 0], [.62, 0], [.66, .015], [.96, .03], [1, .045]], nose: [[0, .03], [.3, 0], [.62, 0], [.66, .012], [.96, .02], [1, .035]],
  crown: () => .01, bonnet: 3.9, boot: 2.55, at: [3.98, 2.66], door: [3.98, 2.66],
  arches: [{ z: 3.2, y: .52, R: .6, tall: .56, r: .48, w: .24, well: .4 }],
  glass: { a: [4.03, 3.86], c: [2.44, 2.46], top: () => 1.02, cant: curve([[3.86, 2.46], [3, 2.5], [2.46, 2.49]]), crown: .13, bowA: [.05, .05], bowC: [0, 0], in: .055, bulge: .02, square: .3 },
  wins: { side: [{ u0: .08, u1: .62, v0: .05, v1: .8, n: 2, r: [.05, .1] }], front: [{ u0: .05, u1: .485, v0: .06, v1: .86, r: [.03, .1], n: 2 }, { u0: .515, u1: .95, v0: .06, v1: .86, r: [.03, .1], n: 2 }], rear: [{ u0: .2, u1: .8, v0: .3, v1: .7, r: [.05, .1], n: 1 }] },
  shuts: [[3.98, .7, 1.6], [2.66, .7, 1.6]], bumpers: [{ y: .52, h: .11, out: .07, back: .3, tint: [.3, .3, .28] }],
  dress(k) { grille(k, { w: .62, y0: .82, y1: 1.32, bars: 7, tint: [.42, .42, .4] }); lampRound(k, 1, .86, .86, .1, { ring: [.3, .3, .3] }); number(k, 1, .7, { off: .03 }); wipers(k, [[.42, .03, .2, .3], [.9, .03, .68, .3]]); handle(k, 2.8, 1.38); mirrors(k, 3.9, 1.66, { arm: .22, r: .12, tint: DARK }); for (const e of [1, -1]) if (k.q < 2) plate(k, 1, ...(e > 0 ? [.95, 1.0] : [-1.0, -.95]), .98, 1.1, .015, 'paint', AMBER, 1, false); }
};
const lorry = () => done([0, 1, 2].map(q => {
  const s = vehicle(LORRY, q, { tint: [.12, .17, .24], seed: 21, rust: .8, leaves: 0 }), z0 = 2.26, z1 = -4.12, w = 1.2, rusty = [.5, .42, .38], wood = [.5, .42, .34];
  if (q < 2) { for (const e of [1, -1]) s.add(box(.09, .22, 6.5), 'iron', { at: [e * .42, .74, -.85], tint: rusty }); s.add(box(1.5, .2, .2), 'iron', { at: [0, .4, -2.55], tint: rusty }); s.add(put(cylinder(.26, .9, q ? 6 : 10), { rot: [Math.PI / 2, 0, 0], at: [-.78, .72, .5] }), 'iron', { tint: [.4, .4, .4] }); s.add(box(.5, .42, .7, .03), 'planks', { at: [.8, .5, .4], tint: [.4, .36, .3] }); }
  for (const e of [1, -1]) { wheel(s, [e * 1.0, .476, -2.55], { r: .48, w: .24, side: e, cap: 'plain', tint: [.3, .3, .28] }, q); if (!q) wheel(s, [e * .72, .476, -2.55], { r: .48, w: .22, side: e, cap: 'plain' }, 1); }
  s.add(box(w * 2, .1, z0 - z1), 'planks', { at: [0, .98, (z0 + z1) / 2], tint: wood });
  // Dropsides: boards with iron straps; the tailboard hangs open.
  const paint = painted([.12, .17, .24], { seed: 22, sill: 1, rust: .9 });
  for (const e of [1, -1]) { s.add(coat(box(.05, .42, z0 - z1)), 'paint', { at: [e * (w - .02), 1.08, (z0 + z1) / 2], tint: paint }); if (!q) for (let i = 0; i < 4; i++) s.add(box(.03, .5, .07), 'iron', { at: [e * (w + .015), 1.02, lerp(z0 - .1, z1 + .1, i / 3)], tint: rusty }); }
  s.add(coat(box(w * 2, .42, .05)), 'paint', { at: [0, .56, z1 - .04], rot: [0, 0, 0], tint: paint });
  // The canvas over its hoops: it sags between them and has filled with rain.
  const nu = [10, 5, 3][q], nv = [16, 4, 1][q], sec = u => { const a = u * 2 - 1, k = Math.abs(a), y = k > .62 ? lerp(2.75, 1.46, (k - .62) / .38) : 2.75 + .42 * (1 - (k / .62) ** 2.6), x = k > .62 ? w - .02 : (w - .02) * Math.sin(k / .62 * Math.PI / 2) ** .8; return [Math.sign(a) * x, y]; };
  const tarp = sheet((u, v) => { const [x, y] = sec(u), h = Math.sin(v * Math.PI * 4) ** 2, top = smooth(2.4, 2.9, y), n = fbm(u * 5, v * 9, 1, 5, 2); return [x * (1 - .035 * h * (1 - top) - .02 * n * (1 - top)), y - top * (.13 * h + .05 * n), lerp(z0, z1, v)]; }, nu, nv, { width: 5, height: 6.4, double: false }), cloth = (x, y, z, nx, ny) => { const n = fbm(x * 1.3, y * 1.1, z * 1.6, 4, 3); return mul([.36, .37, .28], .85 + n * .5 - .25 * (1 - smooth(1.4, 1.9, y)) - .2 * smooth(.6, 1, ny) * smooth(0, .5, n)); };
  s.add(orientBy(tarp, 0, 2, -1), 'cloth', { tint: cloth }); if (q < 2) s.add(back(orientBy(tarp, 0, 2, -1)), 'cloth', { tint: [.09, .09, .08] });
  { const f = sheet((u, v) => { const [x, y] = sec(u); return [x * .99, lerp(1.46, y - .02, v), z0 + .01]; }, nu, 1, { width: 2.4, height: 1.7, double: false }); s.add(orientBy(f, 0, 2, z0 - 1), 'cloth', { tint: mul([.36, .37, .28], .7) });
    if (q === 2) s.add(orientBy(put(f, { at: [0, 0, z1 - z0 - .02] }), 0, 2, 0), 'cloth', { tint: [.06, .06, .055] }); }
  if (q < 2) { const flap = (x0, x1, y0, sw) => both(sheet((u, v) => { const x = lerp(x0, x1, u), [, y] = sec(.5 + x / (w - .02) * .29); return [x + sw * v * .2 * Math.sin(v * 2), lerp(y - .02, y0 + .12 * Math.sin(u * 7), v), z1 - .02 - .1 * Math.sin(v * 3 + u * 5) * v - .06 * v]; }, q ? 2 : 5, q ? 2 : 4, { width: 1.1, height: 1.6, double: false })); s.add(flap(-1.14, -.1, 1.5, 0), 'cloth', { tint: cloth, sway: (x, y) => .3 * smooth(3, 1.5, y) }); s.add(flap(.62, 1.14, 1.6, .3), 'cloth', { tint: cloth, sway: (x, y) => .3 * smooth(3, 1.5, y) }); for (const [x, y, z, a] of [[.3, 1.03, -3.4, .2], [-.5, 1.03, -3.1, -.15], [.25, 1.63, -3.45, .5]]) s.add(box(.8, .6, .6, .01), 'planks', { at: [x, y, z], rot: [0, a, 0], tint: [.42, .36, .28] }); }
  if (q < 2) for (const e of [1, -1]) s.add(clean(box(.2, .1, .05)), 'paint', { at: [e * .95, .72, z1 - .02], tint: RED });
  return s;
}));
// Turns a mesh so that it looks away from the line x = cx, y = cy (or from a plane z = cz, when it lies across it).
function orientBy(m, cx, cy, cz) { let k = 0; for (let v = 0; v < m.p.length; v += 3) k += cz === -1 ? m.n[v] * (m.p[v] - cx) + m.n[v + 1] * (m.p[v + 1] - cy) : m.n[v + 2] * (m.p[v + 2] - cz); return k < 0 ? back(m) : m; }

/* ---------------------------------------------------------------- the milk float */
const FLOAT = {
  front: { z: 1.95, bow: .06, r: .16, low: .32 }, rear: { z: .78, bow: 0, r: .03, low: .4, n: 1 }, low: .3, crease: .7, cap: 'plain', trim: 'rubber', rims: [.4, .4, .36],
  half: () => .8, belt: curve([[1.95, .98], [1.55, .98], [1.36, .56], [.78, .56]]), sill: () => .32, crown: () => .01, bonnet: 1.72, boot: null, at: [1.62, 1.5, 1.36],
  arches: [], glass: { a: [1.86, 1.72], c: [.8, .8], top: () => .76, cant: () => 1.93, crown: .07, bowA: [.06, .06], bowC: [0, 0], in: .04, bulge: .01, foot: [0, .26, .36, .5, 1] },
  wins: { side: [{ u0: .17, u1: .93, v0: .04, v1: .93, n: 3, r: [.05, .06], gone: true }], front: [{ u0: .05, u1: .95, v0: .06, v1: .9, r: [.04, .06], n: 4 }], rear: [] },
  dress(k) { lampRound(k, 1, .56, .62, .085); number(k, 1, .42); wipers(k, [[.5, .03, .3, .4]]); if (k.q < 2) grille(k, { w: .3, y0: .56, y1: .68, bars: 3, tint: [.3, .3, .3] }); }
};
const milkFloat = () => done([0, 1, 2].map(q => {
  const cream = [.46, .43, .34], s = vehicle(FLOAT, q, { tint: cream, seed: 31, rust: .5, leaves: 0, shell: [.16, .15, .13], wheels: false }), r = rng(5), paint = painted(cream, { seed: 32, sill: .3, rust: .5 }), z0 = .8, z1 = -1.98;
  for (const [z, x] of [[1.32, .66], [-1.3, .68]]) for (const e of [1, -1]) wheel(s, [e * x, .236, z], { r: .24, w: .14, side: e, cap: 'plain', tint: [.36, .36, .33] }, q);
  s.add(coat(box(1.62, .26, z0 - z1)), 'paint', { at: [0, .42, (z0 + z1) / 2], tint: painted([.1, .16, .24], { seed: 33, sill: .42, rust: .8 }) }); s.add(box(1.6, .03, z0 - z1 - .02), 'planks', { at: [0, .68, (z0 + z1) / 2], tint: [.42, .36, .28] });
  if (q < 2) s.add(coat(box(1.5, 1.3, .04)), 'paint', { at: [0, .68, z0 - .06], tint: paint });
  { const roof = sheet((u, v) => { const a = u * 2 - 1; return [a * .8, 1.96 + .07 * (1 - a * a) - .02 * Math.sin(v * Math.PI), lerp(z0 + .1, z1, v)]; }, q === 2 ? 1 : 4, q === 0 ? 4 : 1, { double: false }), up = orientBy(put(roof, {}), 0, -9, -1); s.add(coat(up), 'paint', { tint: paint }); s.add(back(put(up, { at: [0, -.03, 0] })), 'paint', { tint: [.22, .21, .18] }); for (const e of [1, -1]) s.add(coat(box(.03, .09, z0 - z1)), 'paint', { at: [e * .8, 1.9, (z0 + z1) / 2], tint: [.1, .16, .24] }); }
  for (const e of [1, -1]) s.add(clean(box(.045, 1.24, .045)), 'paint', { at: [e * .76, .7, z1 + .05], tint: [.3, .3, .27] });
  if (q === 2) { s.add(box(1.3, .62, 2.2), 'planks', { at: [0, .7, -.7], tint: [.3, .26, .2] }); return s; }
  if (q === 0) { s.add(box(.5, .1, .42, .02), 'carpet', { at: [-.38, .74, 1.02], tint: [.25, .1, .08] }); s.add(box(.5, .46, .08, .02), 'carpet', { at: [-.38, .84, .84], tint: [.25, .1, .08] }); s.add(put(lathe([[.17, 0], [.19, .012], [.17, .024]], 10, { hard: 90 }), { at: [-.38, 1.02, 1.42], rot: [.5, 0, 0] }), 'cloth', { tint: TYRE }); s.add(tube([[-.38, 1.03, 1.42, .014], [-.38, .6, 1.62, .014]], 4, { cap: false }), 'iron'); s.add(box(1.5, .03, 1), 'iron', { at: [0, .44, 1.3], tint: [.3, .3, .3] }); }
  // Crates: some stacked three high, one fallen off, and the bottles nobody came for.
  const crate = (x, y, z, a, full, roll = 0) => { const c = new Shape(), t = [.3 + r() * .1, .09 + r() * .05, .06]; const blue = r() < .4, col = blue ? [.1, .16, .26] : mul(t, 1); const w = .24, d = .18, k = .8 + r() * .4; if (q) c.add(clean(box(.48, .25, .36)), 'paint', { tint: mul(col, .8 * k) }); else { const ring = (g, y0, y1) => net([[y0], [y1]].map(([y]) => [[-g, y, d - w + g], [g, y, d - w + g], [g, y, w - d - g], [-g, y, w - d - g], [-g, y, d - w + g]]), { hard: 30 }); c.add(clean(ring(w, 0, .1)), 'paint', { tint: mul(col, k) }); c.add(clean(ring(w - .012, .1, .14)), 'paint', { tint: mul(col, .3) }); c.add(clean(ring(w, .14, .24)), 'paint', { tint: mul(col, k * 1.1) }); if (full >= 0) { c.add(clean(back(ring(w - .015, .06, .24))), 'paint', { tint: mul(col, .5) }); c.add(clean(put(face({ p: [], n: [], uv: [], i: [] }, [[-w, d, 0], [w, d, 0], [w, -d, 0], [-w, -d, 0]].reverse()), { rot: [-Math.PI / 2, 0, 0], at: [0, full ? .06 : .1, 0] })), 'paint', { tint: mul(col, .25) }); }
    if (full > 0) for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { if (r() < .25) continue; const milk = r() < .5; c.add(clean(lathe([[.037, .1], [.037, .2], [.015, .28]], 5, { hard: 60 })), milk ? 'paint' : 'glass', { at: [-.17 + i * .113, 0, -.11 + j * .11], tint: milk ? [.5, .5, .46] : [2, 2, 2] }); } } s.join(c, { at: [x, y, z], rot: [roll, a, roll * .6] }); };
  for (let i = 0; i < 5; i++) for (const e of [-1, 0, 1]) { const n = r() < .16 ? 0 : 1 + Math.floor(r() * 2.6); for (let k = 0; k < n; k++) crate(e * .51, .712 + k * .27, .48 - i * .43 - .06, (r() - .5) * .08, k < n - 1 ? -1 : r() < .3 ? 1 : 0); }
  if (q < 2) for (const e of [1, -1]) s.add(clean(box(.09, .09, .03)), 'paint', { at: [e * .7, .5, z1 - .01], tint: RED });
  if (!q) s.add(clean(box(.42, .1, .02)), 'paint', { at: [0, .5, z1 - .01], tint: [.5, .37, .1] });
  return s;
}));

/* ---------------------------------------------------------------- one that burnt, one that something stood on */
const seat = (s, x, z, tint, q) => { s.add(box(.5, .16, .5, q ? 0 : .04), 'iron', { at: [x, .34, z], tint }); s.add(put(box(.5, .52, .1, q ? 0 : .04), { rot: [-.25, 0, 0], at: [x, .46, z - .27] }), 'iron', { tint }); };
const burnt = () => done([0, 1, 2].map(q => {
  const ash = (x, y, z, nx, ny) => { const n = fbm(x * 1.9, y * 2.4, z * 1.7, 41, 3), up = smooth(.2, 1, y + n * .7), k = clamp(.5 + n * 1.5); return [lerp(.1, .75, k) * (1 - .25 * up), lerp(.09, .4, k) + .1 * up * k, lerp(.085, .27, k) + .16 * up * k]; };
  const s = vehicle(SALOON, q, { tint: [.2, .1, .07], paint: ash, layer: 'iron', seed: 41, glass: false, tyres: false, shell: [.13, .1, .09], bonnet: q ? 0 : .95, leaves: 0 });
  // (nothing bright is left on it: chrome, lamps and lines are soot and scale like the rest)
  for (const k of ['paint', 'glass', 'cloth']) { const g = s.groups.get(k); if (!g) continue; s.groups.delete(k); const m = boxUV({ p: g.p, n: g.n, uv: g.uv, i: g.i }); let v = 0; s.add(m, 'iron', { tint: (x, y, z, nx, ny, nz) => mul(ash(x, y, z, nx, ny), .55 + .3 * (v++ % 2)) }); }
  if (q === 2) return bend(s, (x, y, z) => [x, Math.max(0, y - .1), z], 0);
  for (const x of [-.36, .36]) seat(s, x, .1, [.3, .22, .18], q); s.add(box(1.3, .14, .48), 'iron', { at: [0, .34, -.75], tint: [.26, .19, .16] }); s.add(put(box(1.3, .5, .08), { rot: [-.3, 0, 0], at: [0, .45, -1] }), 'iron', { tint: [.24, .18, .15] }); s.add(box(1.5, .02, 2.2), 'iron', { at: [0, .25, -.2], tint: [.1, .09, .085] }); s.add(box(1.4, .16, .2), 'iron', { at: [0, .72, .74], tint: [.18, .13, .11] });
  if (!q) { s.add(put(lathe([[.165, 0], [.18, .01], [.165, .02]], 12, { hard: 90 }), { at: [-.36, .82, .5], rot: [.6, 0, 0] }), 'iron', { tint: [.3, .22, .18] }); s.add(box(.6, .34, .5, .05), 'iron', { at: [0, .36, 1.35], tint: [.34, .22, .16] }); s.add(put(cylinder(.12, .06, 8), { at: [0, .7, 1.35] }), 'iron', { tint: [.4, .28, .2] }); }
  return bend(s, (x, y, z) => { const n = fbm(x * 2, y * 2, z * 1.4, 43, 2), roof = smooth(1.05, 1.3, y); return [x + n * .02, Math.max(0, y - .1 - roof * (.05 + .1 * Math.exp(-(((z - .1) / .5) ** 2)) * (1 - (x / .7) ** 2))), z + n * .015 * y]; }, 34);
}));
const crushed = () => done([0, 1, 2].map(q => {
  const s = vehicle(SALOON, q, { tint: [.2, .22, .2], seed: 51, glass: false, leaves: 0, rust: 1, shell: [.12, .1, .09], wheels: true, flat: [0, 1, 2, 3] });
  if (q < 2) { s.add(box(1.3, .3, 1.6), 'carpet', { at: [0, .3, -.3], tint: [.14, .11, .09] }); }
  // (what stood on it stood on the roof, left of the middle: the pillars folded, the bonnet and the boot sprang up like tents, the wheels lie outward)
  return bend(s, (x, y, z) => {
    const n = fbm(x * 1.7 + 3, y * 1.4, z * 1.5, 52, 3), m = fbm(x * 3.6, y * 3.6, z * 3.6, 53, 2), body = smooth(.32, .75, y), over = smooth(.82, 1.25, y), wheel = Math.min(1, Math.exp(-(((z - 1.33) / .42) ** 4)) + Math.exp(-(((z + 1.17) / .42) ** 4))) * (1 - smooth(.5, .7, y)) * smooth(.45, .62, Math.abs(x));
    const hit = Math.exp(-(((z + .25) / .8) ** 2) - ((x - .15) / .8) ** 2), tent = Math.max(0, 1 - Math.abs(z - 1.35) / .42) * .2 + Math.max(0, 1 - Math.abs(z + 1.68) / .3) * .13, low = y < .5 ? y : .5 + (y - .5) * .5;
    return [x * (1 + .09 * body * (1 - over)) + n * .16 * body + over * .16 + Math.sign(x) * (.3 - y) * .3 * wheel, Math.max(.0, low + body * (tent * smooth(.6, .78, y) * (1 - Math.abs(x) * .5) - hit * (.1 + .24 * over) + n * .16 + m * .09) - y * .08), z + n * .16 * body - over * .14];
  }, 24);
}));

/* ---------------------------------------------------------------- the caravan */
const caravan = () => done([0, 1, 2].map(q => {
  const s = new Shape(), cream = [.47, .45, .38], band = [.3, .13, .05], W = 1.0, r = rng(61), paint = (x, y, z, nx, ny) => painted(y > .98 && y < 1.16 && ny < .5 ? band : cream, { seed: 61, sill: .4, rust: .25 })(x, y, z, nx, ny);
  // Its outline from the side: [z, y], up its nose, over the roof, down its back.
  const outline = [[1.72, .42], [1.86, .62], [1.9, .98], [1.88, 1.16], [1.76, 1.62], [1.52, 2.06], [1.16, 2.32], [.6, 2.42], [-.4, 2.44], [-1.3, 2.4], [-1.68, 2.22], [-1.84, 1.86], [-1.9, 1.16], [-1.9, .98], [-1.86, .6], [-1.74, .42]], O = q === 2 ? outline.filter((_, i) => [0, 2, 5, 7, 9, 11, 14, 15].includes(i)) : outline, c = [0, 1.3];
  const ins = (p, k) => [p[0] + Math.sign(c[0] - p[0]) * Math.min(k, Math.abs(p[0])), p[1] + Math.sign(c[1] - p[1]) * k], R = q === 2 ? [[W, 0]] : [[W, .07], [W - .025, .02], [W - .09, 0]], xs = [...R, ...R.slice().reverse().map(([x, k]) => [-x, k])];
  s.add(coat(orientLoop(net(O.map(p => xs.map(([x, k]) => { const v = ins(p, k); return [x, v[1], v[0]]; })), { hard: 34 }), c)), 'paint', { tint: paint });
  const side = O.map(p => ins(p, q === 2 ? 0 : .07)), arch = q === 2 ? [] : Array.from({ length: 7 }, (_, i) => { const a = i / 6 * Math.PI; return [-.1 - Math.cos(a) * .36, .42 + Math.sin(a) * .34]; }), F = (u, v) => [W + .025 * Math.sin(Math.PI * clamp((v - .3) / 2.2)) * (q === 2 ? 0 : 1), v, u];
  for (const e of [1, -1]) {
    const place = m => e > 0 ? m : mirror(m), wins = e > 0 ? [{ u0: -1.6, u1: -.72, v0: 1.22, v1: 1.86, r: [.08, .08], n: 1 }, { u0: .55, u1: 1.36, v0: 1.22, v1: 1.86, r: [.08, .08], n: 1 }] : [{ u0: -1.62, u1: -.9, v0: 1.22, v1: 1.86, r: [.08, .08], n: 1 }, { u0: -.5, u1: .3, v0: 1.32, v1: 1.8, r: [.08, .08], n: 1 }, { u0: .7, u1: 1.4, v0: 1.22, v1: 1.86, r: [.08, .08], n: 1 }];
    // (cut in three across, where the coloured band runs: paint is kept by corners)
    glazed(s, F, { outline: [...side, ...arch], wins, out: () => [1, 0, 0], size: [1, 1], paint: q === 2 ? cream : cream2(cream), glass: misted(62 + e), trim: chrome(.8), place }, q);
    if (q < 2) { const P = Array.from({ length: 5 }, (_, i) => F(lerp(1.8, -1.82, i / 4), 1.07)); s.add(coat(place(ribbon(P, P.map(() => [1, 0, 0]), .18, .004))), 'paint', { tint: painted(band, { seed: 63, rust: .2, sill: .3 }) }); }
    if (q < 2) { const lip = arch.map(([z, y]) => [W * e, y, z]), m = net([lip, lip.map(p => [p[0] - e * .34, p[1], p[2]])], { hard: 60 }); s.add(both(m), 'iron', { tint: [.12, .11, .1] }); s.add(both(put(face({ p: [], n: [], uv: [], i: [] }, [[-.4, 0, 0], [.4, 0, 0], [.4, .4, 0], [-.4, .4, 0]]), { rot: [0, Math.PI / 2, 0], at: [e * (W - .33), .4, -.1] })), 'iron', { tint: [.08, .08, .08] }); }
    wheel(s, [e * .88, .31, -.1], { r: .31, w: .16, side: e, sag: e < 0 ? .06 : 0, tint: [.42, .42, .4] }, q);
  }
  if (q < 2) for (const [z, y0, y1, w, n] of [[1, 1.185, 1.6, .74, 1], [-1, 1.22, 1.82, .66, 1]]) { const at = y => { for (let i = 1; i < outline.length; i++) { const [a, b] = z > 0 ? [outline[i - 1], outline[i]] : [outline[i], outline[i - 1]]; if (y >= a[1] && y <= b[1] && (z > 0 ? a[0] > 0 : a[0] < 0)) return lerp(a[0], b[0], (y - a[1]) / (b[1] - a[1])); } return 0; }; glazed(s, (u, v) => [u, v, at(v)], { outline: null, wins: [{ u0: -w, u1: w, v0: y0, v1: y1, r: [.1, .1], n }], out: () => [0, 0, z], size: [1, 1], glass: misted(66), trim: chrome(.8), deep: -.006 }, q); }
  s.add(put(face({ p: [], n: [], uv: [], i: [] }, [[-1, -1.8, 0], [1, -1.8, 0], [1, 1.8, 0], [-1, 1.8, 0]]), { rot: [Math.PI / 2, 0, 0], at: [0, .44, 0] }), 'iron', { tint: [.1, .1, .1] });
  if (q < 2) { // the drawbar: two irons that meet at the hitch, a gas bottle, a small wheel, legs wound down
    for (const e of [1, -1]) s.add(tube([[e * .62, .44, 1.7, .035], [e * .05, .44, 2.66, .035]], 4), 'iron', { tint: [.4, .38, .36] }); s.add(tube([[0, .46, 2.6, .04], [0, .5, 2.84, .045]], 6), 'iron', { tint: [.5, .46, .42] }); s.add(tube([[.1, .75, 2.44, .025], [.1, .1, 2.44, .025]], 5), 'iron', { tint: [.5, .46, .42] }); s.add(put(cylinder(.09, .05, 8), { rot: [0, 0, Math.PI / 2], at: [.13, .09, 2.44] }), 'cloth', { tint: TYRE });
    s.add(lathe([[.14, 0], [.15, .03], [.15, .36], [.11, .45], [.05, .47], [.05, .52], [0, .52]], q ? 6 : 10), 'iron', { at: [-.05, .46, 2.06], tint: [.3, .42, .5] }); for (const x of [-.7, .7]) s.add(box(.05, .42, .05), 'iron', { at: [x, 0, -1.55], tint: [.4, .36, .34] });
    // The door in its left side, and the step before it.
    const d = [[-.5, .5], [-.5, 2.02], [.1, 2.02], [.1, .5]].map(([z, y]) => F(z, y)); s.add(ribbon([...d, d[0]], [...d, d[0]].map(() => [1, 0, .001]), .014, .006), 'paint', { tint: DARK }); s.add(clean(box(.02, .03, .1)), 'paint', { at: [W + .04, 1.2, -.4], tint: chrome(1) }); glazed(s, F, { outline: null, wins: [{ u0: -.4, u1: 0, v0: 1.34, v1: 1.84, r: [.05, .05] }], out: () => [1, 0, 0], size: [1, 1], glass: misted(69), trim: chrome(.8), deep: -.006 }, q); s.add(box(.34, .22, .5, .01), 'planks', { at: [W + .24, 0, -.2], tint: [.4, .36, .3] });
    for (const e of [1, -1]) s.add(clean(box(.1, .16, .03, .006)), 'paint', { at: [e * .8, .74, -1.9], tint: RED }); }
  return s;
}, { reach: .9 }));
const cream2 = c => (x, y, z, nx, ny) => painted(c, { seed: 61, sill: .42, rust: .35 })(x, y, z, nx, ny);
function orientLoop(m, [cz, cy]) { let k = 0; for (let v = 0; v < m.p.length; v += 3) k += m.n[v + 1] * (m.p[v + 1] - cy) + m.n[v + 2] * (m.p[v + 2] - cz); return k < 0 ? back(m) : m; }

/* ---------------------------------------------------------------- the rowing boat: overlapping boards, a foot of rain in it */
const boat = () => done([0, 1, 2].map(q => {
  const s = new Shape(), L = 3.6, nz = [12, 6, 3][q], planks = [5, 3, 1][q], half = t => .64 * Math.sin(Math.PI * clamp(.24 + t * .76)) ** .62 * (1 - .02 * t), tint = (x, y, z) => { const n = fbm(x * 2, y * 3, z * 1.2, 71, 3); return mul([.36, .4, .36], .8 + n * .6 - .35 * (1 - smooth(0, .25, y))); };
  const skin = (t, k, o) => { const w = half(t), z = lerp(-L / 2, L / 2, t) + (t > .9 ? .06 * k : 0), sheer = .46 + .13 * (2 * t - .75) ** 2, a = k * Math.PI / 2; return [(w + o) * Math.sin(a) ** .8, lerp(.03 + .1 * t * t, sheer, 1 - Math.cos(a) ** 1.15), z]; };
  for (const e of [1, -1]) { const rows = []; for (let p = 0; p < planks; p++) for (const [k, o] of q ? [[p / planks, 0]] : [[p / planks, .014], [(p + 1) / planks, 0]]) rows.push(Array.from({ length: nz + 1 }, (_, i) => { const v = skin(i / nz, k, o); return [e * v[0], v[1], v[2]]; })); if (q) rows.push(Array.from({ length: nz + 1 }, (_, i) => { const v = skin(i / nz, 1, 0); return [e * v[0], v[1], v[2]]; }));
    let m = net(rows, { hard: 30, flip: e > 0 }); let k = 0; for (let v = 0; v < m.n.length; v += 3) k += m.n[v] * e; if (k < 0) m = back(m); s.add(boxUV2(m), 'planks', { tint }); s.add(boxUV2(back(put(m, { scale: [.975, 1, .985], at: [0, .012, 0] }))), 'planks', { tint: (x, y, z) => mul(tint(x, y, z), .62) });
    if (q < 2) s.add(tube(Array.from({ length: q ? 5 : 9 }, (_, i) => { const v = skin(i / (q ? 4 : 8), 1, .004); return [e * v[0], v[1], v[2], .022]; }), q ? 3 : 4), 'planks', { tint: [.42, .34, .26] }); }
  { const pts = [0, .5, .8, 1].map(k => skin(0, k, 0)), f = face({ p: [], n: [], uv: [], i: [] }, [...pts, ...pts.slice(1).reverse().map(p => [-p[0], p[1], p[2]])]); s.add(both(f), 'planks', { tint: [.3, .3, .26] }); }
  { const w = Array.from({ length: 7 }, (_, i) => { const t = i / 6 * .94 + .01, v = skin(t, .62, -.02); return v; }), y = .2, m = net(w.map(v => [[-v[0], y, v[2]], [v[0], y, v[2]]]), { hard: 0 }); for (let k = 0; k < m.n.length; k += 3) m.n.splice(k, 3, 0, 1, 0); s.add(orientUp(m), 'glass', { tint: [1.2, 1.3, 1.2] }); }
  if (q < 2) { for (const [t, d] of [[.12, .3], [.45, .22], [.76, .2]]) { const v = skin(t, .84, 0); s.add(box(v[0] * 1.94, .03, d), 'planks', { at: [0, v[1] - .05, v[2]], tint: [.4, .34, .27] }); }
    for (const [x, a, z] of [[.18, .06, .1], [-.1, -.09, -.1]]) { const o = new Shape(); o.add(tube([[0, 0, -1.1, .018], [0, 0, .75, .022]], q ? 3 : 5), 'planks', { tint: [.46, .38, .29] }); o.add(box(.13, .016, .55, .006), 'planks', { at: [0, -.01, 1], tint: [.42, .34, .26] }); s.join(o, { at: [x, .5, z], rot: [-.02, a, .1] }); }
    if (!q) { const p = skin(1, 1, 0); s.add(tube([[0, p[1] - .06, p[2] - .06, .014], [.1, .4, 1.5, .014], [.24, .27, 1.2, .014], [.02, .24, 1.02, .014], [-.2, .25, 1.12, .014], [-.06, .27, 1.3, .014]], 4), 'cloth', { tint: [.4, .36, .28] }); } }
  return s;
}, {}), { reach: .6 });
const boxUV2 = m => { const o = { ...m, uv: m.uv.slice() }; for (let v = 0; v < o.p.length / 3; v++) { o.uv[v * 2] = o.p[v * 3 + 1] * 1.4; o.uv[v * 2 + 1] = o.p[v * 3 + 2]; } return o; };
function orientUp(m) { return orient(m); }

/* ---------------------------------------------------------------- lamps left on */
// Glowing faces a finger's breadth before the lenses: heads [x, y, radius] on the nose, tails [x0, x1, y0, y1] at the back.
const GLOW = {
  saloon: [SALOON, [[.575, .652, .078]], [[.42, .57, .6, .735]]], estate: [ESTATE, [[.57, .67, .072]], [[.56, .68, .66, .87]]], small: [SMALL, [[.455, .585, .083]], [[.42, .52, .56, .67]]], van: [VAN, [[.6, .735, .09]], [[.74, .84, .8, .98]]], lorry: [LORRY, [[.86, .86, .1]], []], float: [FLOAT, [[.56, .62, .085]], []]
};
const lights = (kind, tail = null, flat = null) => () => { const [S, heads, tails] = GLOW[kind]; const one = q => { const s = new Shape();
  for (const e of [1, -1]) { const dim = e > 0 ? 1 : .8; for (const [x, y, r] of heads) { const [p] = noseAt(S, 1, e * x, y, 0), seg = [10, 6, 4][q]; s.add(clean(lathe([[r * 1.02, .024], [r * .6, .044], [0, .05]], seg, { hard: 80 })), 'paint', { at: [p[0], y, p[2] - .012], rot: [Math.PI / 2, 0, 0], tint: [2 * dim, 1.6 * dim, .95 * dim], glow: 1 }); }
    for (const [x0, x1, y0, y1] of tails) plate({ S, s }, -1, ...(e > 0 ? [x0, x1] : [-x1, -x0]), y0, y1, .024, 'paint', [1.9, .05, .03], 1, false); if (tail) s.add(clean(put(face({ p: [], n: [], uv: [], i: [] }, [[-tail[2], -tail[3], 0], [tail[2], -tail[3], 0], [tail[2], tail[3], 0], [-tail[2], tail[3], 0]]), { rot: [0, Math.PI, 0], at: [e * tail[0], tail[1], tail[4]] })), 'paint', { tint: [1.9, .05, .03], glow: .9 }); }
  for (const g of s.groups.values()) for (let v = 0; v < g.c.length; v += 4) if (g.c[v] > 1.5 && g.c[v + 1] < .1) g.c[v + 3] = .8; return flat ? sink(s, flat) : s; }; return [one(0), one(1), one(2)]; };

const parts = {
  car_saloon_a: () => levels(SALOON, { tint: [.1, .17, .13], seed: 1, leaves: 16, flat: [] }),
  car_saloon_b: () => levels(SALOON, { tint: [.36, .3, .2], seed: 2, leaves: 8, flat: FLAT.car_saloon_b, boot: .5, rust: .7 }),
  car_saloon_c: () => levels(SALOON, { tint: [.26, .06, .045], seed: 3, leaves: 10, door: 1.05 }),
  car_estate_a: () => levels(ESTATE, { tint: [.42, .4, .34], seed: 4, leaves: 14, load: 1 }),
  car_estate_b: () => levels(ESTATE, { tint: [.09, .13, .2], seed: 5, leaves: 18, flat: FLAT.car_estate_b }),
  car_small_a: () => levels(SMALL, { tint: [.44, .42, .36], seed: 6, leaves: 12 }),
  car_small_b: () => levels(SMALL, { tint: [.38, .16, .035], seed: 7, leaves: 8, flat: FLAT.car_small_b, rust: .6 }),
  car_small_c: () => levels(SMALL, { tint: [.1, .19, .2], seed: 8, leaves: 16, boot: .8 }),
  van_a: () => levels(VAN, { tint: [.4, .4, .36], seed: 9, leaves: 8, rust: .7 }),
  van_b: () => levels(VAN, { tint: [.06, .11, .09], seed: 10, leaves: 10, flat: FLAT.van_b }),
  lorry, milk_float: milkFloat, car_burnt: burnt, car_crushed: crushed, caravan, boat_row: boat
};
const FLAT = { car_saloon_b: [1], car_estate_b: [2], car_small_b: [0], van_b: [3] };
for (const [kind, names] of Object.entries({ saloon: ['car_saloon_a', 'car_saloon_b', 'car_saloon_c'], estate: ['car_estate_a', 'car_estate_b'], small: ['car_small_a', 'car_small_b', 'car_small_c'], van: ['van_a', 'van_b'] })) for (const n of names) parts[n + '_lights'] = lights(kind, null, FLAT[n]);
parts.lorry_lights = lights('lorry', [.95, .77, .1, .05, -4.17]); parts.milk_float_lights = lights('float', [.7, .545, .045, .045, -2.01]);
await build(parts);
