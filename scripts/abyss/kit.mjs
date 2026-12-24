// The Hollow: the workshop for the shapes of The Hollow Heart. The plain's tools (scripts/plain/kit.mjs), knowing this
// realm's own surfaces (tiles.mjs), and what every slice here needs: candle flames made of triangles.
//   node scripts/abyss/build/<slice>.mjs [part ...]
process.env.PLAIN_REALM ||= 'abyss';
export const { TILE, rng, clamp, lerp, smooth, noise, fbm, ridged, face, box, lathe, cylinder, tube, extrude, sheet, fromThree, put, warp, split, lean, normals, boxUV, thin, compact, S, carve, Shape, write, build } = await import('../plain/kit.mjs');

// A candle's flame: a slim drop that gives its own light and leans with the draught. (x, y, z) is the wick's top, size its
// height in metres (a candle .05 to .09, a brazier's tongue .3 to .7). lod 0: 6 sides, 48 triangles; 1: 4 sides, 8; 2: one
// spike, 3. The farther a level is seen from the larger its flame, so that a hill of candles glitters when each is far less
// than a pixel. Blue-white at the root, then yellow, an orange tip (`tint` is its colour half way up); no two bend alike.
export const FLAME = [2.6, 1.32, .42];
const HOT = [[0, .3, .7, 2.7, .4], [.07, .7, 1.2, 2.8, .8], [.24, .8, 1.2, 1.7, 1], [.44, .8, 1.05, .9, .95], [.7, .78, .72, .4, .75], [1, .72, .4, .12, .55]];   // how high up, that colour's share of the tint, how bright
export function flame(s, x, y, z, size = .07, { lod = 0, tint = FLAME, sway = .16, glow = 1, wide = .2 } = {}) {
  const h = size * [1, 1.2, 1.7][lod], r = size * wide * [1, 1.3, 2.1][lod], prof = [[[0, 0], [r * .72, h * .07], [r, h * .24], [r * .9, h * .44], [r * .45, h * .7], [0, h]], [[0, 0], [r, h * .28], [0, h]], [[r, 0], [0, h]]][lod];
  const m = lathe(prof, [6, 4, 3][lod], { hard: 180 }), turn = noise(x * 31, y * 17, z * 31, 5) * 9, bend = h * (.05 + .05 * noise(x * 23, z * 23, 1, 6)), hot = k => { let i = 1; while (k > HOT[i][0]) i++; const a = HOT[i - 1], b = HOT[i], t = (k - a[0]) / (b[0] - a[0]); return a.map((v, j) => lerp(v, b[j], t)); };
  for (let v = 0; v < m.p.length; v += 3) { const k = m.p[v + 1] / h, off = bend * (Math.sin(k * 4.4) * .7 + k * k); m.p[v] += Math.cos(turn) * off; m.p[v + 2] += Math.sin(turn) * off; }
  const up = py => clamp((py - y) / h), wax = s.groups.get('wax'), from = wax ? wax.c.length : 0;
  s.add(m, 'wax', { at: [x, y, z], tint: (px, py) => { const c = hot(lod === 2 ? .4 + up(py) * .3 : up(py)); return [tint[0] * c[1], tint[1] * c[2], tint[2] * c[3]]; }, glow: (px, py) => glow * hot(lod === 2 ? .3 : up(py))[4], sway: (px, py) => sway * up(py) });
  // Fire has no shaded side: shade() leaves it as bright as it was made.
  if (!s.fires) { s.fires = []; const shade = s.shade; s.shade = function (o) { shade.call(this, o); const c = this.groups.get('wax').c; for (const [at, l] of this.fires) for (let k = 0; k < l.length; k++) c[at + k] = l[k]; return this; }; }
  s.fires.push([from, s.groups.get('wax').c.slice(from)]);
  return s;
}
