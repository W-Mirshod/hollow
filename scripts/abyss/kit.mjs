// The Hollow: the workshop for the shapes of The Hollow Heart. The plain's tools (scripts/plain/kit.mjs), knowing this
// realm's own surfaces (tiles.mjs), and what every slice here needs: candle flames made of triangles.
//   node scripts/abyss/build/<slice>.mjs [part ...]
process.env.PLAIN_REALM ||= 'abyss';
export const { TILE, rng, clamp, lerp, smooth, noise, fbm, ridged, face, box, lathe, cylinder, tube, extrude, sheet, fromThree, put, warp, split, lean, normals, boxUV, thin, compact, S, carve, Shape, write, build } = await import('../plain/kit.mjs');

// A candle's flame: a slim drop that gives its own light and leans with the draught. (x, y, z) is the wick's top, size its
// height in metres (a candle .05 to .09, a brazier's tongue .3 to .7). lod 0: 6 sides, 1: 4 sides, 2: one small spike.
export const FLAME = [2.6, 1.32, .42];
export function flame(s, x, y, z, size = .07, { lod = 0, tint = FLAME, sway = .16, glow = 1, wide = .2 } = {}) {
  const r = size * wide, seg = [6, 4, 3][lod], prof = lod === 2 ? [[r * 1.1, 0], [0, size * 1.1]] : lod === 1 ? [[0, 0], [r, size * .28], [0, size]] : [[0, 0], [r * .8, size * .12], [r, size * .3], [r * .5, size * .66], [0, size]];
  const hot = (px, py) => { const k = clamp((py - y) / size); return [tint[0] * lerp(1.05, .92, k), tint[1] * lerp(1.12, .72, k), tint[2] * lerp(1.5, .4, k)]; };
  return s.add(lathe(prof, seg, { hard: 180 }), 'wax', { at: [x, y, z], tint: hot, glow, sway: (px, py) => sway * clamp((py - y) / size) });
}
