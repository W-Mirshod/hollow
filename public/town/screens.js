// The Folded Town: what hides what. A street of houses is a wall: whatever stands behind it need not be drawn, and in a town
// that is three things in four. stream.js asks each block once which walls it has: P.screens(block) -> Float32Array, five
// numbers a wall: x0, z0, x1, z1, top, in the world's metres.
//
// Every house gives its outer walls by itself (its windows and doors count as shut: from a ring's distance on, 14 m, nobody
// sees through two of them); an archway wide enough to look through is left open, a ruin (no roof) gives none. Any other
// part can name its own: P.part(name, { ..., screens: [[x0, z0, x1, z1, top], ...] }), in the part's metres.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./plans.js')); else factory(root.HollowTown);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const LEAST = 1.2, known = new Map();
  function walls(p) {
    let w = known.get(p); if (w !== undefined) return w; w = p.screens ? p.screens.map(s => s.slice()) : [];
    const H = P.HOUSES.get(p.name);
    if (H && H.tall > 2.4 && !p.screens && !(Array.isArray(H.roof) && !H.roof.length)) for (const [axis, at, a, b, , holes = []] of H.out) {
      let from = a; const one = (u, v) => { if (v - u > LEAST) w.push(axis === 'x' ? [u, at, v, at, H.tall - .3] : [at, u, at, v, H.tall - .3]); };
      for (const [m, wide, , , kind] of holes.slice().sort((p, q) => p[0] - q[0])) if (kind === 'arch' && wide > 1.2) { one(from, m - wide / 2); from = m + wide / 2; }
      one(from, b);
    }
    known.set(p, w = w.length ? w : null); return w;
  }
  function screens(b) {
    const out = [];
    for (const it of b.items) {
      const w = walls(it.part); if (!w) continue; const d = it.data;
      for (let i = 0; i < d.length; i += 8) {
        // (a house that leans toward the Fold stands lower at its far end)
        const x = b.x0 + d[i], z = b.z0 + d[i + 2], s = d[i + 3], c = Math.cos(d[i + 4]) * s, n = Math.sin(d[i + 4]) * s, sinks = (Math.abs(d[i + 5]) + Math.abs(d[i + 6])) * 8 * s;
        for (const [x0, z0, x1, z1, top] of w) out.push(x + x0 * c + z0 * n, z + z0 * c - x0 * n, x + x1 * c + z1 * n, z + z1 * c - x1 * n, d[i + 1] + top * s - sinks);
      }
    }
    return Float32Array.from(out);
  }
  return Object.assign(P, { screens });
});
