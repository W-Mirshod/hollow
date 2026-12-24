// What scripts/plain/slim.mjs and pack.mjs ask of the Folded Town.
import { country } from '../plain/tools.mjs';
import { light } from './thin.mjs';
const P = country();

// Surfaces too rare for a layer of their own, and the one that stands in for each (the tint makes up for the difference).
// What is left is sixteen: brick render concrete paint paper lino glass carpet slate planks iron stone hedge cloth bark earth.
export const LIKE = { rock: 'earth', wall: 'render', bone: 'stone', straw: 'paper' };

// How many metres a finest level may stray from what was built: a room is looked at from its middle, a house from the street,
// a car from beside it, the Fold from far below. The second level may stray half as far again, the third four times as far.
const STRAY = (name, m) => /_in(_|$)/.test(name) ? .022 : P.HOUSES.has(name) ? .022 : /^fold_/.test(name) ? (/first/.test(name) ? .025 : .06) : /^(car|van|lorry|bus|milk)/.test(name) ? .009 : /^lamp/.test(name) ? .005 : m > 5.5 ? .018 : m > 3 ? .012 : m > 1.5 ? .007 : .0035;
export const THIN = async (name, lod, level, finish, surfaces) => {
  const o = await light(name, level, STRAY(name, Math.max(...(P.PARTS.get(name)?.size || [3]))) * [1, 1.4, 4][lod], finish), leaf = lod && !/^(tree|bush)/.test(name) ? surfaces.indexOf('hedge') : -1;
  // (the few big faces a hedge has from afar lie flat on top of it and shine like slate under the moon, most of all on phones,
  // which have no shadows: they take their light from the side, as the leaves they stand for do)
  if (leaf >= 0) for (let v = 0; v < o.l.length; v++) if (o.l[v] === leaf && o.n[v * 3 + 1] > .3) { let x = o.n[v * 3], z = o.n[v * 3 + 2]; const f = Math.hypot(x, z); if (f < .1) { x = 0; z = 1; } else { x /= f; z /= f; } o.n[v * 3] = x * .954; o.n[v * 3 + 1] = .3; o.n[v * 3 + 2] = z * .954; }
  return o;
};

// Which of its levels a part keeps, by number: each kind of thing and each of its levels in view is a draw of its own, and in
// a town there are many kinds and few of each. Three only for what stands about in dozens (trees, cars, fences, lamps, the
// Fold); a light is one shape however far; a house and its rooms, and whatever is seen no farther than the end of
// a street, have two.
export const LEVELS = (name, tris) => {
  if (tris.length < 2 || /_lit_|_glow|_lights$|_string$/.test(name)) return [0]; const p = P.PARTS.get(name);
  return tris.length < 3 || p && p.macro || /^(car|van|lorry|bus|tree|lamp|fence)/.test(name) ? tris.map((n, k) => k) : [0, 1];
};
