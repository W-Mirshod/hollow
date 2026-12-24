// The Hollow: the workshop for the shapes of The Hollow Heart. The plain's tools (scripts/plain/kit.mjs), knowing this
// realm's own surfaces (tiles.mjs), and what every slice here needs: candle flames made of triangles.
//   PLAIN_REALM=abyss PLAIN_PARTS=/home/user/abyss-parts node scripts/abyss/build/<slice>.mjs [part ...]
import path from 'node:path';
import os from 'node:os';
process.env.PLAIN_REALM ||= 'abyss';
process.env.PLAIN_PARTS ||= path.join(os.homedir() === '/root' ? '/home/user' : os.homedir(), 'abyss-parts');
const plain = await import('../plain/kit.mjs');
import { TILE as OWN } from './tiles.mjs';

export const { rng, clamp, lerp, smooth, noise, fbm, ridged, face, box, lathe, cylinder, tube, extrude, sheet, fromThree, put, warp, split, lean, normals, boxUV, thin, compact, S, carve } = plain;
export const TILE = Object.freeze({ ...plain.TILE, ...OWN });
// (a surface the plain's own Shape does not know is brought to repeats here; its maps are in metres like all the others)
const ours = layer => layer in OWN && !(layer in plain.TILE);
export class Shape extends plain.Shape {
  add(m, layer, o) { if (!(layer in TILE)) throw new Error(`no surface named '${layer}'`); return super.add(ours(layer) ? { ...m, uv: m.uv.map(v => v / OWN[layer]) } : m, layer, o); }
  join(other, o = {}) { for (const [layer, g] of other.groups) { const k = TILE[layer]; this.add({ p: g.p, n: g.n, uv: g.uv.map(v => v * k), i: g.i, c: g.c, w: g.w }, layer, o); } return this; }
}
export const write = (name, shapes) => plain.write(name, shapes, process.env.PLAIN_PARTS);
// Runs a builder file: parts maps a name to fn() -> Shape or [lod0, lod1, lod2]. With names on the command line only those (skull*).
export async function build(parts) { const want = process.argv.slice(2).filter(a => !a.startsWith('-')); for (const [name, make] of Object.entries(parts)) if (!want.length || want.some(w => name === w || w.endsWith('*') && name.startsWith(w.slice(0, -1)))) await write(name, await make()); }

// A candle's flame: a slim drop that gives its own light and leans with the draught. (x, y, z) is the wick's top, size its
// height in metres (a candle .05 to .09, a brazier's tongue .3 to .7). lod 0: 6 sides, 1: 4 sides, 2: one small spike.
export const FLAME = [2.6, 1.32, .42];
export function flame(s, x, y, z, size = .07, { lod = 0, tint = FLAME, sway = .16, glow = 1, wide = .2 } = {}) {
  const r = size * wide, seg = [6, 4, 3][lod], prof = lod === 2 ? [[r * 1.1, 0], [0, size * 1.1]] : lod === 1 ? [[0, 0], [r, size * .28], [0, size]] : [[0, 0], [r * .8, size * .12], [r, size * .3], [r * .5, size * .66], [0, size]];
  const hot = (px, py) => { const k = clamp((py - y) / size); return [tint[0] * lerp(1.05, .92, k), tint[1] * lerp(1.12, .72, k), tint[2] * lerp(1.5, .4, k)]; };
  return s.add(lathe(prof, seg, { hard: 180 }), 'wax', { at: [x, y, z], tint: hot, glow, sway: (px, py) => sway * clamp((py - y) / size) });
}
