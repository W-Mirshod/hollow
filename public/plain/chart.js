// The Hollow: an open world on the survivor's map: its border, its roads, the walls near by, its places. What moves about
// on it (survivors, creatures, supplies, goals) is the game's to add.
//
//   P.chart(world) -> { draw(ctx, view) }
//   view: { x, z, range, size, wide }: the middle of the map in metres, metres from there to its edge, the map's width in the
//   canvas's units, and whether it is opened wide.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const BLOCK = Plain.BLOCK, SOLID = 9, WALLS = 320;     // walls are drawn on a map that reaches no further than this, metres

  function chart(P, world) {
    // The walls of a block that a survivor would call a wall, in the block's own metres; drawn up once and kept with it.
    const plans = new WeakMap();
    function plan(b) {
      let p = plans.get(b); if (p) return p; plans.set(b, p = new Path2D()); const s = b.solids;
      for (let o = 0; o < s.length; o += SOLID) {
        const r = s[o + 2], hx = s[o + 3], hz = s[o + 4]; if (s[o + 7] > 1.5 || s[o + 8] < 1.2 || Math.max(r, hx, hz) < .9) continue;
        const x = s[o], z = s[o + 1]; if (r) { p.moveTo(x + r, z); p.arc(x, z, r, 0, 7); continue; }
        // (a wall a few centimetres thick would not show)
        const c = s[o + 5], q = s[o + 6], u = Math.max(hx, .3), v = Math.max(hz, .3), ux = u * c, uz = -u * q, vx = v * q, vz = v * c;
        p.moveTo(x + ux + vx, z + uz + vz); p.lineTo(x + ux - vx, z + uz - vz); p.lineTo(x - ux - vx, z - uz - vz); p.lineTo(x - ux + vx, z - uz + vz); p.closePath();
      }
      return p;
    }
    function draw(c, { x, z, range, size, wide }) {
      const half = size / 2, k = half / range, at = (px, pz) => [half + (px - x) * k, half + (pz - z) * k], line = points => { let on = false; for (const q of points) { if (!q) { on = false; continue; } const [u, v] = at(q[0], q[1]); if (on) c.lineTo(u, v); else { c.moveTo(u, v); on = true; } } };
      // Roads bend: each is drawn point by point where it crosses the map.
      const step = range / 9;
      for (const r of P.ROADS) {
        const ns = r.axis === 'z', along = ns ? z : x, across = ns ? x : z; if (Math.abs(r.at - across) > range + 80 || along + range < r.from || along - range > r.to) continue;
        const dim = r.kind === 'track', points = [];
        for (let t = Math.floor((along - range) / step) * step; t <= along + range + step; t += step) { const u = Math.max(r.from, Math.min(r.to, t)); points.push(ns ? [r.c(u), u] : [u, r.c(u)]); }
        c.strokeStyle = dim ? 'rgba(176,150,112,.3)' : 'rgba(216,208,194,.42)'; c.lineWidth = Math.max(dim ? 1 : 1.6, r.half * 2 * k); c.beginPath(); line(points); c.stroke();
      }
      if (range <= WALLS) {
        c.fillStyle = 'rgba(178,166,150,.62)';
        for (let bz = Math.floor((z - range) / BLOCK); bz <= Math.floor((z + range) / BLOCK); bz++) for (let bx = Math.floor((x - range) / BLOCK); bx <= Math.floor((x + range) / BLOCK); bx++) {
          if (!world.has(bx, bz)) continue; const [u, v] = at(bx * BLOCK, bz * BLOCK);
          c.save(); c.translate(u, v); c.scale(k, k); c.fill(plan(world.block(bx, bz))); c.restore();
        }
      }
      // The border: nobody passes it but by a gate.
      const E = P.EDGE;
      if (E.at && E.depth(x, z) < range * 1.5) {
        const n = Math.ceil(E.length / 40), points = [];
        for (let i = 0; i <= n; i++) { const q = E.at(i * 40); points.push(Math.abs(q.x - x) > range * 1.3 || Math.abs(q.z - z) > range * 1.3 ? null : [q.x, q.z]); }
        c.strokeStyle = 'rgba(150,140,128,.85)'; c.lineWidth = Math.max(2, 9 * k); c.beginPath(); line(points); c.stroke();
      }
      for (const p of P.PLACES || []) if (Math.abs(p.x - x) < range * 1.05 && Math.abs(p.z - z) < range * 1.05) {
        const [u, v] = at(p.x, p.z), fuel = p.kind === 'fuel';
        if (!wide) { c.strokeStyle = 'rgba(200,186,160,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(u, v, Math.max(3, p.r * k), 0, 7); c.stroke(); }
        c.fillStyle = fuel ? '#f0a24a' : 'rgba(214,202,180,.85)'; c.beginPath(); c.arc(u, v, fuel ? 2.6 : 2, 0, 7); c.fill();
      }
    }
    return { draw };
  }
  Plain.tool(P => ({ chart: world => chart(P, world) }));
  return Plain;
});
