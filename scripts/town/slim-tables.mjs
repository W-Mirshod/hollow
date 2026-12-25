// What scripts/plain/slim.mjs and pack.mjs ask of the Folded Town.
import { country } from '../plain/tools.mjs';
import { light } from './thin.mjs';
const P = country();

// Surfaces too rare for a layer of their own, and the one that stands in for each (the tint makes up for the difference).
// What is left is sixteen: brick render concrete paint paper lino glass carpet slate planks iron stone hedge cloth bark earth.
export const LIKE = { rock: 'earth', wall: 'render', bone: 'stone', straw: 'paper' };

// How many metres a finest level may stray from what was built: a room is looked at from its middle, a house from the street,
// a car from beside it, the Fold from far below. The second level may stray half as far again, the third four times as far.
// (what hangs over the town's middle is never nearer than 450 m, where a pixel is two feet wide. Its own second level leaves whole
// things out and could only serve from farther off: so it is thinned from the finest by a foot instead, and all is there)
const STRAY = (name, m) => /_in(_|$)/.test(name) ? .022 : P.HOUSES.has(name) ? .022 : /^fold_/.test(name) ? (/first/.test(name) ? .045 : .1) : /^(car|van|lorry|bus|milk)/.test(name) ? .009 : /^lamp/.test(name) ? .005 : m > 5.5 ? .018 : m > 3 ? .012 : m > 1.5 ? .007 : .0035;
// The third level of a house was made of its bare walls: mouldings, sills and glazing bars gone, a lit window behind its wall. It is
// thinned from the second instead, by half a pixel of where it takes over.
const FEW = /^(car|van|lorry|bus|tree|lamp|fence)/;
export const FROM = (name, lod) => lod && /^fold_first_/.test(name) || lod === 1 && name === 'mark_weigh' ? 0 : lod === 2 && !FEW.test(name) && !P.PARTS.get(name)?.macro ? 1 : lod;
const FAR = m => Math.min(.14, Math.max(.05, m * .01));
export const THIN = async (name, lod, level, finish, surfaces) => {
  const m = Math.max(...(P.PARTS.get(name)?.size || [3])), far = FROM(name, lod) !== lod, fold = /^fold_/.test(name);
  const o = await light(name, level, far ? fold ? (lod === 1 ? .6 : 1.5) : lod === 2 ? FAR(m) : .03 : STRAY(name, m) * [1, 1.4, 4][lod], finish, far && (fold || lod === 2)), leaf = lod && !/^(tree|bush)/.test(name) ? surfaces.indexOf('hedge') : -1;
  // (the few big faces a hedge has from afar lie flat on top of it and shine like slate under the moon, most of all on phones,
  // which have no shadows: they take their light from the side, as the leaves they stand for do)
  if (leaf >= 0) for (let v = 0; v < o.l.length; v++) if (o.l[v] === leaf && o.n[v * 3 + 1] > .3) { let x = o.n[v * 3], z = o.n[v * 3 + 2]; const f = Math.hypot(x, z); if (f < .1) { x = 0; z = 1; } else { x /= f; z /= f; } o.n[v * 3] = x * .954; o.n[v * 3 + 1] = .3; o.n[v * 3 + 2] = z * .954; }
  return o;
};

// Which of its levels a part keeps, by number: each kind of thing and each of its levels in view is a draw of its own, and in
// a town there are many kinds and few of each (what stands there once is drawn with its like, though: stream.js, `ones`). Three
// for what stands about in dozens (trees, cars, fences, lamps, the Fold) and for every house and whatever else is seen across
// half the town, where a hundred triangles do for a thousand; a light is one shape however far; rooms, and whatever is seen no
// farther than the end of a street, have two.
export const LEVELS = (name, tris) => {
  if (tris.length < 2 || /_lit_|_glow|_lights$|_string$/.test(name)) return [0]; const p = P.PARTS.get(name);
  return tris.length < 3 || p && p.macro || FEW.test(name) || !/_in(_|$)/.test(name) && (tris[1] > 700 || Math.max(...(p?.size || [3])) > 5 && tris[1] - tris[2] > 120 && tris[2] < tris[1] * .76) ? tris.map((n, k) => k) : [0, 1];
};
