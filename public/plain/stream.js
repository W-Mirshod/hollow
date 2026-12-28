// The Hollow: draws a world of world.js round the survivor. Blocks ahead are made in a worker long before they come
// out of the fog, and dropped once they are far behind; no frame waits for one.
//
// How it stays smooth however far one goes:
//   - every shape of the kit lies in one set of vertex and index buffers and shares a handful of materials (array
//     textures: tileable surfaces, and props' own skins). All that is in view is drawn by six objects at most, each a
//     list of (shape, how many) that the GPU runs through on its own, so the engine has next to nothing to do a frame,
//     and a new kind of thing coming near never builds a pipeline mid-walk;
//   - where things stand is one list of numbers, 8 a thing, made anew from the blocks' packed arrays when the survivor
//     has moved or turned enough to matter (a fifth of a millisecond), and sent in one piece;
//   - a thing is on that list if it can be seen, or if the shadow it throws can be, or both: each pass draws its own part
//     of the list. In a town a thing cannot be seen that stands behind a row of houses: P.screens(block) names the walls;
//   - things rise out of the ground over the last stretch of fog instead of popping in;
//   - lamps light the ground, the walls and whoever stands there without being lights of the engine's: light.js;
//   - matrices are worked out near a local origin and in 64 bits on the CPU, so nothing trembles ten kilometres out.
//
// P.stream({ THREE, TSL, renderer, scene, land, quality, live }) ->        (P: HollowPlain, or another realm)
//   { group, load(), use(world), update(eye, forward, dt), setQuality(q), night (uniform 0..1), masks, wrap, stats, loaded,
//     prepare(x, z) -> promise   makes what is needed round a place beforehand, in the worker (before a jump, at a level's start)
//     fill(eye, forward)         makes it all at once, here and now (behind a loading screen only)
//     warm(camera, draw) -> promise   builds every pipeline, so that none is built in play
//     move(list)                 things of the kit that something else moves (the gate's leaves)
//     lamps                      the light of all lamps (light.js; nothing in a world without): lamps.gain.value, its strength
//     memory()                   megabytes on the GPU
//     free() }                   gives everything back, when the level is left; the stream is of no use after it
// land: the landscape kit (landscape.mjs). Shapes: models/<realm>/kit.glb, nodes '<part>@<lod>#<tile|atlas>', and kit.json.
// live: what beats or flickers: a function (the place in the world, a node) -> a node; it multiplies the light of the lamps
// that are `live`, and the glow of the parts that are.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const BLOCK = Plain.BLOCK, WINDOW = 1024, TILES = WINDOW / BLOCK;   // the ground masks: a window of 8 x 8 blocks, wrapped

  // range: how much of each part's own distance is drawn. lod: at how many of its own sizes a shape gives way to the next
  // coarser one. near: metres within which things cast shadows, until the sun's own shadow box is known. view: metres of
  // blocks kept. slip: pixels a coarser shape may stray from the finer one before it takes its place. most: triangles the
  // world may draw, shadows included (when there are more, shapes give way sooner). tile, atlas: texture sizes. room: how many
  // things can be drawn at once. speck: a thing that would look smaller than this many pixels (on a screen 1080 high) is not
  // drawn. ones: what stands there once only and has no more triangles than this is drawn together with its like (WebGPU).
  // lean, flashes: see sober(). bare: see bare(); shapes without relief too. shadows: whether anything casts one. fine: texels a metre of the lamps' light. A realm may
  // have its own (def.tiers).
  const TIERS = Object.freeze({
    high: Object.freeze({ range: 1, lod: [9, 26], near: 64, view: 440, slip: 1.5, most: 7e5, tile: 1024, atlas: 512, lamps: 160, room: 8192, speck: 2.5, shadows: true, fine: 2, lean: true }),
    medium: Object.freeze({ range: .82, lod: [6.5, 19], near: 50, view: 380, slip: 2.5, most: 4.2e5, tile: 1024, atlas: 512, lamps: 120, room: 6144, speck: 3, shadows: true, fine: 2, lean: true }),
    low: Object.freeze({ range: .62, lod: [0, 11], near: 22, view: 300, slip: 4, most: 1.4e5, tile: 512, atlas: 256, lamps: 60, room: 3072, speck: 4, shadows: false, fine: 1, lean: true })
  });
  const ONES = 9e4;                                  // corners (three a triangle) kept for what is there once only
  const BUDGET = 1.5;                                // milliseconds a frame for taking in blocks and painting their ground
  const STEP = 2, TURN = .09, LOOSE = .15;           // metres moved and radians turned before the list is made anew; radians it reaches past the view
  const SOON = STEP * .8;                            // metres moved after which the walls are looked at for the next list, a frame before it is made

  /* ================================================================ the list of what is in view */
  // Things are kept in packs of 4 x 4 cells (a block's 32 m cells; 256 m ones for the towers that belong to no block), so
  // whole cells are passed over by one look at their distance and side. Pure arithmetic on typed arrays: nothing is
  // allocated and no object is touched for a thing, only for its kind. tests/plain.test.js runs it in node.
  //
  // kinds: [{ far, d1, d2, r (half its diagonal), mid (its middle's height), casts, first (its first level's number), levels }]
  // order: the numbers of all levels, in the order their things are to lie in the list (nearest detail first).
  // out: where the list is written, 8 numbers a thing.
  // flip (one for each level, 0 or 1; may be left out): levels whose things lie the other way round, so that those which cast
  // lie next to those of the level before, and one draw throws both their shadows.
  // screens: whether there are walls that hide things (skyline()); then each kind has its top and wide (half its width) too.
  const GRID = 4, THING = 8;
  const AIMS = 512, RINGS = 20, RING = 14, LOW = -9, TAU = Math.PI * 2, COS = Float32Array.from({ length: AIMS }, (_, i) => Math.cos(i / AIMS * TAU)), SIN = Float32Array.from({ length: AIMS }, (_, i) => Math.sin(i / AIMS * TAU));
  function packer(kinds) {
    // things: [{ kind (number), data: 8 numbers each: x, y, z, scale, yaw, tilt x, tilt z, seed }], x and z from the pack's corner.
    return function pack(x0, z0, size, things) {
      const cell = size / GRID, half = cell / 2, count = new Uint16Array(GRID * GRID + 1), at = new Uint16Array(GRID * GRID); let n = 0;
      const cellOf = (x, z) => Math.max(0, Math.min(GRID - 1, Math.floor(z / cell))) * GRID + Math.max(0, Math.min(GRID - 1, Math.floor(x / cell)));
      for (const t of things) for (let i = 0; i < t.data.length; i += THING) { count[cellOf(t.data[i], t.data[i + 2]) + 1]++; n++; }
      for (let i = 0; i < GRID * GRID; i++) count[i + 1] += count[i];
      at.set(count.subarray(0, GRID * GRID));
      const v = new Float32Array(n * THING), kind = new Uint16Array(n), level = new Uint8Array(n).fill(255), far = new Float32Array(GRID * GRID), radius = new Float32Array(GRID * GRID);
      for (const t of things) {
        const k = kinds[t.kind];
        for (let i = 0; i < t.data.length; i += THING) {
          const c = cellOf(t.data[i], t.data[i + 2]), o = at[c]++, r = k.r * t.data[i + 3];
          for (let q = 0; q < THING; q++) v[o * THING + q] = t.data[i + q];
          kind[o] = t.kind; if (k.far > far[c]) far[c] = k.far; if (r > radius[c]) radius[c] = r;
        }
      }
      return { x0, z0, cell, half, n, first: count, v, kind, level, far, radius };
    };
  }
  function lister({ kinds, order, out, flip = null, screens = false }) {
    const K = kinds.length, levels = order.length, room = out.length / THING, far2 = new Float64Array(K), one = new Float64Array(K), two = new Float64Array(K), rad = new Float32Array(K), mid = new Float32Array(K), casts = new Uint8Array(K), first = new Uint16Array(K), last = new Uint8Array(K), reachF = new Float32Array(K);
    const pickLevel = new Uint16Array(room), pickPack = new Uint16Array(room), pickAt = new Uint16Array(room), pickHow = new Uint8Array(room), pickD = new Float32Array(room), away = new Float32Array(room);
    // Of each level: how many are only seen (0), seen and casting (1), only casting (2); they lie in that order in `out`.
    const n0 = new Int32Array(levels), n1 = new Int32Array(levels), n2 = new Int32Array(levels), start = new Int32Array(levels), c0 = new Int32Array(levels), c1 = new Int32Array(levels), c2 = new Int32Array(levels), close = new Float32Array(levels);   // (close: how near the nearest of each comes; away: how near each thing of the list that is seen)
    const self = { out, n0, n1, n2, start, close, away, flip: flip || new Uint8Array(levels), total: 0, clipped: 0, hidden: 0, ease: 1, tune, make, skyline, room };   // (ease: below 1 shapes give way sooner)
    // What stands behind the houses of a street is not drawn. Whenever the eye has gone a step, all walls round it (a block's
    // `screens`: x0, z0, x1, z1, top, five numbers a wall, in the world) are laid into one table: for each of AIMS directions and RINGS distances how steeply one looks up at the highest wall that is
    // nearer. What does not reach over that line, all along its width, is behind it. Walls within a ring of the eye do not
    // count (one sees in at their windows and out at the back), and a wall's ends and top are taken back by a STEP: that is
    // how far the eye may go before the list is made anew.
    const wall = screens ? new Float32Array(AIMS * (RINGS + 1)).fill(LOW) : null, row = screens ? new Float32Array(AIMS) : null, tops = new Float32Array(K), wides = new Float32Array(K), sideX = new Float32Array(K), sideZ = new Float32Array(K); let screened = false, atX = 0, atY = 0, atZ = 0;      // (at: where the table was made for)
    function skyline(blocks, n, ex, ey, ez) {
      const table = wall, C = COS, S = SIN, END = RINGS * RING, end = END * END; table.fill(LOW); atX = ex; atY = ey; atZ = ez; let any = false;
      for (let q = 0; q < n; q++) {
        const b = blocks[q], s = b.screens; if (!s || !s.length || Math.max(b.x0 - ex, ex - b.x0 - BLOCK, b.z0 - ez, ez - b.z0 - BLOCK) > END) continue;
        for (let o = 0; o < s.length; o += 5) {
          const ax = s[o] - ex, az = s[o + 1] - ez, bx = s[o + 2] - ex, bz = s[o + 3] - ez; if (ax * ax + az * az > end && bx * bx + bz * bz > end) continue;
          let a = aim(ax, az), c = aim(bx, bz); if (c - a > AIMS / 2) c -= AIMS; else if (a - c > AIMS / 2) a -= AIMS; if (a > c) { const t = a; a = c; c = t; }
          let i = Math.ceil(a); if (i > c) continue;
          const dx = bx - ax, dz = bz - az, k = Math.abs(ax * dz - az * dx), up = s[o + 4] - ey;
          for (; i <= c; i++) {
            const w = i & AIMS - 1, d = k / Math.abs(C[w] * dz - S[w] * dx); if (!(d >= RING && d < END)) continue;
            const v = up > 0 ? up / (d + STEP) : up / Math.max(1, d - STEP), at = ((d / RING | 0) + 1) * AIMS + w; if (v > table[at]) table[at] = v; any = true;
          }
        }
      }
      screened = any; if (!any) return;
      // what is nearer hides what is farther too
      for (let r = 2; r <= RINGS; r++) {
        const o = r * AIMS, wide = Math.ceil(Math.atan(STEP / ((r - 1) * RING)) * AIMS / TAU); for (let i = 0; i < AIMS; i++) row[i] = table[o + i];
        for (let i = 0, low = 0, at = -1e9; i < AIMS; i++) {
          if (at < i - wide) { low = 1e9; for (let j = i - wide; j <= i + wide; j++) { const v = row[j & AIMS - 1]; if (v <= low) { low = v; at = j; } } } else { const v = row[i + wide & AIMS - 1]; if (v <= low) { low = v; at = i + wide; } }
          const p = table[o - AIMS + i]; table[o + i] = p > low ? p : low;
        }
      }
    }
    // The way to (x, z), counted in AIMS: Math.atan2 to a five thousandth of one of them, in a third of the time.
    function aim(x, z) {
      const u = x < 0 ? -x : x, v = z < 0 ? -z : z, t = u > v ? v / u : u / (v || 1), q = t * t;
      let a = t * (.99997726 + q * (-.33262347 + q * (.19354346 + q * (-.11643287 + q * (.05265332 - q * .01172120)))));
      if (v > u) a = Math.PI / 2 - a; if (x < 0) a = Math.PI - a; return (z < 0 ? -a : a) * (AIMS / TAU);
    }
    // Is what stands at (x, z) from the eye, `wide` to either side, its top so far over the eye, behind the walls?
    function behind(x, z, wide, top) {
      const d = Math.sqrt(x * x + z * z), near = d - wide; let r = Math.floor(near / RING); if (r < 2) return false; if (r > RINGS) r = RINGS;
      const v = top / (top > 0 ? near : d + wide), at = Math.atan2(z, x) * AIMS / TAU, half = wide / near * AIMS / TAU + .5, o = r * AIMS;
      for (let i = Math.floor(at - half), e = Math.ceil(at + half); i <= e; i++) if (wall[o + (i & AIMS - 1)] < v) return false;
      return true;
    }
    function tune() {
      for (let i = 0; i < K; i++) { const k = kinds[i]; far2[i] = k.far * k.far; one[i] = k.d1 * k.d1; two[i] = k.d2 * k.d2; rad[i] = k.r; mid[i] = k.mid; casts[i] = k.casts ? 1 : 0; first[i] = k.first; last[i] = k.levels - 1; reachF[i] = Math.round(k.far); tops[i] = k.top || 0; wides[i] = k.wide || 0; sideX[i] = k.sideX || 0; sideZ[i] = k.sideZ || 0; }
    }
    tune();
    // see: { x, y, z (the eye), fx, fy, fz (where it looks), angle (radians from the middle of the view to past its corner) }
    // sun: null, or the box shadows are drawn in: { rx, ry, rz, ux, uy, uz (its two axes), cx, cy (its middle along them, from the eye), hw, hh (half its sides), reach (metres on the ground) }
    function make(packs, packN, see, sun, ox, oz) {
      const { x: ex, y: ey, z: ez, fx, fy, fz } = see, offX = ex - atX, offY = ey - atY + .3, offZ = ez - atZ, cosA = Math.cos(see.angle), sinA = Math.sin(see.angle), ease = self.ease * self.ease; let n = 0, clipped = 0;
      // which way shadows fall: metres east and south for each metre down
      const high = sun === null ? 1 : Math.max(.1, sun.rz * sun.ux - sun.rx * sun.uz), fallX = sun === null ? 0 : (sun.rz * sun.uy - sun.ry * sun.uz) / high, fallZ = sun === null ? 0 : (sun.ry * sun.ux - sun.rx * sun.uy) / high, fall = Math.sqrt(fallX * fallX + fallZ * fallZ); let hidden = 0;
      n0.fill(0); n1.fill(0); n2.fill(0); close.fill(1e9);
      for (let p = 0; p < packN; p++) {
        const b = packs[p]; if (b.n === 0) continue;
        const { v, kind, level, first: cells, half } = b, wide = half * 1.4143;
        for (let c = 0; c < GRID * GRID; c++) {
          const i0 = cells[c], i1 = cells[c + 1]; if (i0 === i1) continue;
          const kx = b.x0 + (c % GRID + .5) * b.cell - ex, kz = b.z0 + ((c >> 2) + .5) * b.cell - ez, flat = kx * kx + kz * kz, dist = Math.sqrt(flat);
          if (dist - wide > b.far[c]) continue;
          // the cell as a ball: all of it in view, none of it, or some
          const R = wide + 2 * b.radius[c] + STEP, along = kx * fx - ey * fy + kz * fz, off = Math.sqrt(Math.max(0, flat + ey * ey - along * along)) * cosA - along * sinA;
          const inside = off < -R, outside = off > R, near = sun !== null && dist < sun.reach + R;
          if (outside && !near) continue;
          for (let i = i0; i < i1; i++) {
            const q = kind[i], o = i * THING, x = b.x0 + v[o] - ex, z = b.z0 + v[o + 2] - ez, d2 = x * x + z * z; if (d2 > far2[q]) continue;
            const s = v[o + 3], r = rad[q] * s + STEP, y = v[o + 1] + mid[q] * s - ey; let how = 0;
            if (!inside) {
              if (outside) how = 4;
              else { const a = x * fx + y * fy + z * fz; if (Math.sqrt(Math.max(0, d2 + y * y - a * a)) * cosA - a * sinA > r) how = 4; }
            }
            if (near && casts[q] === 1 && Math.abs(x * sun.rx + y * sun.ry + z * sun.rz - sun.cx) < sun.hw + r && Math.abs(x * sun.ux + y * sun.uy + z * sun.uz - sun.cy) < sun.hh + r) how |= 1;
            const top = tops[q] > 0 ? (tops[q] + wides[q] * (Math.abs(v[o + 5]) + Math.abs(v[o + 6]))) * s : 0, up = v[o + 1] + top - ey;      // (0: nobody said how high it is, and it always counts as seen)
            if (screened && top > 0 && how < 4 && behind(x + offX, z + offZ, wides[q] * s, up + offY)) { how |= 4; hidden++; }
            if (how === 5 && top > 0) {                // (only its shadow could be seen: from its foot to where its top's falls)
              const h = top / 2, a = x + fallX * h, b = z + fallZ * h, c = y - h, R = r + h * Math.sqrt(1 + fall * fall), e = a * fx + c * fy + b * fz;
              if (Math.sqrt(Math.max(0, a * a + b * b + c * c - e * e)) * cosA - e * sinA > R || screened && behind(a + offX, b + offZ, wides[q] * s + fall * h, up + offY)) how = 4;
            }
            if (how === 4) continue;
            if (n === room) { clipped++; continue; }
            // the level of detail: a thing keeps the one it has until it is well past the line, so none flickers on it
            const s2 = s * s * ease, l1 = one[q] * s2, l2 = two[q] * s2, d3 = d2 + y * y, coarse = d3 > l1 * .86 ? d3 > l2 * .86 ? 2 : 1 : 0, fine = d3 > l1 * 1.16 ? d3 > l2 * 1.16 ? 2 : 1 : 0;
            let l = level[i]; if (l > coarse) l = coarse; else if (l < fine) l = fine; level[i] = l;
            const g = first[q] + (l < last[q] ? l : last[q]);
            if (how === 0) n0[g]++; else if (how === 1) n1[g]++; else n2[g]++;
            if (how < 4) {                              // (as far as its nearest wall: in a row of houses the one next door is no nearer for being big)
              const cs = Math.cos(v[o + 4]), sn = Math.sin(v[o + 4]), a = Math.abs(x * cs - z * sn) - sideX[q] * s, b = Math.abs(x * sn + z * cs) - sideZ[q] * s, d = (a > 0 ? b > 0 ? Math.sqrt(a * a + b * b) : a : b > 0 ? b : 0) + wides[q] * .01; if (d < close[g]) close[g] = d; pickD[n] = d;
            }
            pickLevel[n] = g; pickPack[n] = p; pickAt[n] = i; pickHow[n++] = how;
          }
        }
      }
      let at = 0; for (let k = 0; k < levels; k++) { const g = order[k], f = flip !== null && flip[g] === 1; start[g] = at; if (f) { c2[g] = at * THING; at += n2[g]; } else { c0[g] = at * THING; at += n0[g]; } c1[g] = at * THING; at += n1[g]; if (f) { c0[g] = at * THING; at += n0[g]; } else { c2[g] = at * THING; at += n2[g]; } }
      for (let k = 0; k < n; k++) {
        const b = packs[pickPack[k]], i = pickAt[k], v = b.v, o = i * THING, g = pickLevel[k], c = pickHow[k] === 0 ? c0 : pickHow[k] === 1 ? c1 : c2, w = c[g]; c[g] = w + THING; away[w / THING] = pickD[k];
        out[w] = b.x0 - ox + v[o]; out[w + 1] = v[o + 1]; out[w + 2] = b.z0 - oz + v[o + 2]; out[w + 3] = v[o + 3];
        out[w + 4] = v[o + 4]; out[w + 5] = v[o + 5]; out[w + 6] = v[o + 6]; out[w + 7] = reachF[b.kind[i]] + v[o + 7] * .999;   // (its reach in whole metres, its seed behind the point)
      }
      self.total = n; self.clipped = clipped; self.hidden = hidden;
      return n;
    }
    return self;
  }

  /* ================================================================ the order of a shape's triangles */
  // Lays a shape's triangles (`from`, numbers of its own corners; the first of them is the v-th of `pos`) into the common list
  // `to` from `at` on, those of its outer skin first: a house's cornice and shop front hide the wall behind them before it is
  // painted, from whichever side one looks. How deep a triangle lies is how far its plane is behind the shape's box, seen from
  // the side it looks to: in LAYERS heaps, five centimetres each at first, a metre each from two metres on. Each heap keeps the
  // order it had, so that corners next to each other stay so and of what lies in one plane the same one comes last.
  const LAYERS = 64; let heap = new Uint8Array(3e4);
  function outside(from, pos, v, to, at) {
    const n = from.length / 3, count = new Int32Array(LAYERS + 1); if (heap.length < n) heap = new Uint8Array(n * 2);
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
    for (let i = 0; i < from.length; i++) { const o = (from[i] + v) * 3, x = pos[o], y = pos[o + 1], z = pos[o + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, mz = (z0 + z1) / 2, hx = x1 - mx, hy = y1 - my, hz = z1 - mz;
    for (let t = 0; t < n; t++) {
      const a = (from[t * 3] + v) * 3, b = (from[t * 3 + 1] + v) * 3, c = (from[t * 3 + 2] + v) * 3, x = pos[a], y = pos[a + 1], z = pos[a + 2];
      const bx = pos[b] - x, by = pos[b + 1] - y, bz = pos[b + 2] - z, cx = pos[c] - x, cy = pos[c + 1] - y, cz = pos[c + 2] - z, nx = by * cz - bz * cy, ny = bz * cx - bx * cz, nz = bx * cy - by * cx;
      const deep = (Math.abs(nx) * hx + Math.abs(ny) * hy + Math.abs(nz) * hz - (x - mx) * nx - (y - my) * ny - (z - mz) * nz) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
      const h = Math.max(0, Math.min(LAYERS - 1, Math.floor(deep < 2 ? deep * 20 + .5 : 38 + deep))); heap[t] = h; count[h + 1]++;
    }
    for (let h = 0; h < LAYERS; h++) count[h + 1] += count[h];
    for (let t = 0; t < n; t++) { const o = at + count[heap[t]]++ * 3; to[o] = from[t * 3] + v; to[o + 1] = from[t * 3 + 1] + v; to[o + 2] = from[t * 3 + 2] + v; }
  }

  /* ================================================================ the maker: blocks made in a worker */
  // world.js run as a worker with the files it named (P.FILES). Without one (an old browser, a test) blocks are made
  // here, a little a frame.
  function startMaker(P, fine) {
    if (typeof Worker === 'undefined' || !P.FILES || !P.FILES.length || !/world\.js/.test(P.FILES[0])) return null;
    const m = { ready: false, dead: false, names: null, inbox: [], asked: [], relit: [], told: 0, ask, relight, tell, drop, end: () => { m.dead = true; m.ready = false; w.terminate(); } }; let w;
    try { w = new Worker(P.FILES[0].split('#')[0] + '#maker', { name: P.id + '-maker' }); } catch (e) { return null; }
    w.onmessage = ({ data }) => { if (data.names) { m.names = data.names; m.ready = true; } else m.inbox.push(data); };
    w.onerror = e => { if (!m.dead) console.warn('[The Hollow] the country makes its blocks without a worker:', e.message || e); m.asked.length = m.relit.length = 0; m.end(); };
    w.postMessage({ files: P.FILES.slice(1), realm: P.id });
    function ask(seed, bx, bz) { m.asked.push(bx, bz); w.postMessage({ seed, bx, bz, fine, told: m.told }); }
    function relight(seed, bx, bz) { m.relit.push(bx, bz); w.postMessage({ seed, bx, bz, fine, told: m.told, relight: true }); }
    // What the story has done to lamps and doors, which the maker's own world must know to bake the light.
    function tell(world) { m.told = world.changes; w.postMessage({ seed: world.seed, lit: [...world.lit], moved: [...world.moved] }); }
    function drop() { m.asked.length = m.relit.length = m.inbox.length = 0; m.told = 0; w.postMessage({ fresh: true }); }
    return m;
  }
  const forget = (l, bx, bz) => { for (let i = 0; i < l.length; i += 2) if (l[i] === bx && l[i + 1] === bz) { l.splice(i, 2); return; } };
  const listed = (l, bx, bz) => { for (let i = 0; i < l.length; i += 2) if (l[i] === bx && l[i + 1] === bz) return true; return false; };

  const tiersOf = P => P.limits ? Object.freeze(Object.fromEntries(Object.entries(TIERS).map(([k, t]) => [k, Object.freeze({ ...t, ...P.limits[k] })]))) : TIERS;
  function stream(P, env) {
    const { THREE, TSL, scene, land, live = null } = env, TIER = P.TIERS, NAME = P.id;
    const { Fn, attribute, positionGeometry, normalLocal, positionLocal, uv, vec2, vec3, vec4, ivec2, float, int, mix, sin, cos, smoothstep, texture, textureLoad, varying, uniform, time, length, exp, output, fract, floor, instanceIndex, drawIndex } = TSL;
    const group = new THREE.Group(); group.name = NAME;
    let quality = TIER[env.quality] ? env.quality : 'high', tier = TIER[quality], world = null, loaded = false, loading = null;
    const origin = new THREE.Vector3();              // the local origin all instances are measured from (whole kilometres and a bit)
    const eyeU = uniform(new THREE.Vector3()), night = uniform(0);
    const wrap = uniform(new THREE.Vector2());       // the local origin inside the 1024 m window the masks and ground repeat in (always 0: it moves by whole windows)
    let renderer = env.renderer, webgpu = true;      // (webgpu: set once the renderer is up, load(); another renderer: P.anew, below)

    // The sun's shadow for such a world (light.shadow.filterNode): three looks for a pixel in place of the engine's five, on a
    // triangle turned for each pixel by one angle. null: the engine's own.
    const thrift = () => !tier.lean || !TSL.interleavedGradientNoise ? null : Fn(({ depthTexture, shadowCoord, shadow }) => {
      const of = (name, type) => TSL.reference(name, type, shadow).setGroup(TSL.renderGroup), phi = TSL.interleavedGradientNoise(TSL.screenCoordinate.xy).mul(Math.PI * 2).toVar(), step = of('radius', 'float').mul(.72).div(of('mapSize', 'vec2').x).toVar();
      const a = cos(phi).mul(step).toVar(), b = sin(phi).mul(step).toVar(), k = Math.sqrt(3) / 2, look = (x, y) => texture(depthTexture, shadowCoord.xy.add(vec2(x, y))).compare(shadowCoord.z);
      return look(a, b).add(look(a.mul(-.5).sub(b.mul(k)), a.mul(k).sub(b.mul(.5)))).add(look(b.mul(k).sub(a.mul(.5)), a.mul(-k).sub(b.mul(.5)))).div(3);
    });

    /* ---------- materials ---------- */
    const highp = TSL.highpModelViewMatrix;
    const precise = m => { if (highp) m.setupPositionView = () => highp.mul(positionLocal).xyz; return m; };
    // What lays down its depth first (behindIt()) has to cover the very same pixels as what is painted then, or a crack shows
    // the sky where one corner fell a hair beside the other: so nobody may round the two sums differently.
    const alike = m => { m.contextNode = TSL.context({ invariant: true }); return m; };
    // (a world whose sky has a colour of its own in every direction gives it to them: P.haze(env), sky.js. The plain keeps
    // the one colour its look was made with, unless env.haze asks for more)
    const fogColor = P.haze && (env.haze ?? NAME !== 'plain') ? P.haze(env) : TSL.reference('color', 'color', scene.fog), fogDensity = TSL.reference('density', 'float', scene.fog);
    // How a surface takes the light. The engine's own way also works out what a picture of the surroundings throws back, and
    // adds up every light there is for every pixel, burning or not: seven stand about in the game (a shot, a flare, two blasts,
    // the cars' lamps, a fire, a beam), and nearly always all are out. A world without such a picture (tiers: `lean`) gets the
    // same sun, lamps and sky without that, and of the lights that only flash now and then (no shadow, no picture of their own)
    // the strongest few for where one stands (tiers: `flashes`), chosen anew for every picture: no shader is made again for it.
    let Lean = null, passing = null;
    const brief = n => (n.isPointLightNode || n instanceof THREE.PointLightNode || n instanceof THREE.SpotLightNode) && !n.light.castShadow && !n.light.map && !n.light.colorNode;
    // world: false: as the camera sees them. 'eye': the way from the eye, along the world's axes. true: where they are in the world.
    function flashesOf(n, world = false) {
      const V = () => new THREE.Vector4(), slots = Array.from({ length: n }, () => ({ at: V(), color: V(), way: V(), edge: 0, on: 0, k: 0, l: null })), lights = new Set(), p = new THREE.Vector3(), q = new THREE.Vector3(); let seen = -1;
      const lit = l => { if (!(l.intensity > 0)) return false; for (let o = l; o; o = o.parent) if (!o.visible) return false; return true; };
      function choose(frame) {
        if (frame.renderId === seen) return; seen = frame.renderId; const camera = frame.camera, eye = camera.matrixWorld.elements; for (const s of slots) { s.k = 0; s.l = null; }
        for (const l of lights) {
          if (!lit(l)) continue; const e = l.matrixWorld.elements, k = l.intensity * (l.color.r + l.color.g + l.color.b) / (4 + (e[12] - eye[12]) ** 2 + (e[13] - eye[13]) ** 2 + (e[14] - eye[14]) ** 2);
          for (let i = 0; i < n; i++) if (k > slots[i].k) { for (let j = n - 1; j > i; j--) { slots[j].k = slots[j - 1].k; slots[j].l = slots[j - 1].l; } slots[i].k = k; slots[i].l = l; break; }
        }
        for (const s of slots) {
          const l = s.l; s.on = l ? 1 : 0; if (!l) { s.color.set(0, 0, 0, 2); s.at.set(0, 0, 0, 1); s.way.set(0, 0, 1, -3); s.edge = -2; continue; }
          p.setFromMatrixPosition(l.matrixWorld); if (l.isSpotLight) { q.copy(p).sub(p.setFromMatrixPosition(l.target.matrixWorld)); if (world) q.normalize(); else q.transformDirection(camera.matrixWorldInverse); s.way.set(q.x, q.y, q.z, Math.cos(l.angle)); s.edge = Math.cos(l.angle * (1 - l.penumbra)) + 1e-4; p.setFromMatrixPosition(l.matrixWorld); } else { s.way.set(0, 0, 1, -3); s.edge = -2; }
          if (world === 'eye') { p.x -= eye[12]; p.y -= eye[13]; p.z -= eye[14]; } else if (!world) p.applyMatrix4(camera.matrixWorldInverse); s.at.set(p.x, p.y, p.z, l.distance > 0 ? 1 / l.distance : 0); s.color.set(l.color.r * l.intensity, l.color.g * l.intensity, l.color.b * l.intensity, l.decay);
        }
      }
      const of = (s, k, type) => { const u = uniform(s[k], type); u.setGroup(TSL.renderGroup).onRenderUpdate(f => { choose(f); return s[k]; }); return u; };
      return { lights, slots: slots.map(s => ({ at: of(s, 'at'), color: of(s, 'color'), way: of(s, 'way'), edge: of(s, 'edge'), on: of(s, 'on', 'int') })) };
    }
    function sober(m, dull = false) {
      if (!tier.lean || !THREE.LightingModel) return m; m.clearAir = true;
      if (!Lean) {
        const { normalView, positionView, positionViewDirection, diffuseContribution, specularColorBlended, roughness, max } = TSL, one = float(1);
        Lean = class extends THREE.LightingModel {
          constructor(dull, flashes) { super(); this.dull = dull; this.flashes = flashes; }
          start(builder) {
            this.nv = normalView.dot(positionViewDirection).clamp().toConst('leanNV'); this.a = roughness.max(.045).pow2().toConst('leanA'); this.a2 = this.a.mul(this.a).toConst('leanA2');
            const all = builder.lightsNode.getLightNodes(builder), stay = all.filter(n => !brief(n)), { reflectedLight } = builder.context;
            builder.lightsNode.setupLights(builder, stay); if (stay.length === all.length) { this.indirect(builder); return; }
            if (!passing) passing = new Map(); let set = passing.get(this.flashes); if (!set) passing.set(this.flashes, set = flashesOf(this.flashes)); for (const n of all) if (brief(n)) set.lights.add(n.light);
            // (as a loop of one turn or none: even a machine that walks through both sides of an If passes over it)
            for (const s of set.slots) TSL.Loop({ start: int(0), end: s.on, type: 'int', condition: '<' }, () => {
              const to = s.at.xyz.sub(positionView).toVar(), d2 = to.dot(to).toVar(), way = to.mul(TSL.inverseSqrt(max(d2, 1e-6))).toVar(), near = d2.mul(s.at.w).mul(s.at.w), left = one.sub(near.mul(near)).clamp();
              this.direct({ lightDirection: way, lightColor: s.color.rgb.mul(left.mul(left).mul(smoothstep(s.way.w, s.edge, way.dot(s.way.xyz))).div(max(.01, d2.pow(s.color.w.mul(.5))))), reflectedLight });
            });
            this.indirect(builder);
          }
          direct({ lightDirection, lightColor, reflectedLight }) {
            const nl = normalView.dot(lightDirection).clamp().toVar(), light = lightColor.mul(nl).toVar();
            if (this.dull) { reflectedLight.directDiffuse.addAssign(light.mul(diffuseContribution).mul(1 / Math.PI)); return; }
            const h = lightDirection.add(positionViewDirection).normalize().toVar(), nh = normalView.dot(h).clamp(), k = one.sub(positionViewDirection.dot(h).clamp()).toVar(), k2 = k.mul(k), f = k2.mul(k2).mul(k).toVar(), d = nh.mul(nh).mul(this.a2.sub(1)).add(1).toVar();
            // (GGX with Schlick's edge; how much of a facet is seen: Hammon's sum in place of two roots)
            const glint = this.a2.mul(.5 / Math.PI).div(d.mul(d).mul(max(1e-4, mix(nl.mul(this.nv).mul(2), nl.add(this.nv), this.a))));
            reflectedLight.directDiffuse.addAssign(light.mul(diffuseContribution).mul(one.sub(f).mul(1 / Math.PI))); reflectedLight.directSpecular.addAssign(light.mul(glint).mul(mix(specularColorBlended, vec3(1), f)));
          }
          indirect(builder) {
            const { irradiance, reflectedLight, ambientOcclusion } = builder.context, k = one.sub(this.nv), kept = one.sub(k.mul(k).mul(k).mul(one.sub(this.a.mul(.6))).mul(.5)).mul(1.01 / Math.PI);
            reflectedLight.indirectDiffuse.addAssign(irradiance.mul(diffuseContribution).mul(kept).mul(ambientOcclusion));
          }
        };
      }
      const n = tier.flashes || 2; m.setupLightingModel = () => new Lean(dull, n); m.customProgramCacheKey = () => m.name + (dull ? '-dull-' : '-lean-') + m.id; return m;
    }
    // The least a thing can be lit with, for the slowest machines (tiers: `bare`): sky, sun, the lamps' field and the one strongest
    // flash, all dull, worked out in the world and in one line instead of the engine's round through every light. normal: the
    // surface's own, in the world (a node); left out: the shape's, and then sky and sun are settled at its corners. rough: how
    // rough it is, if the sun is to glint on it.
    let skies = null;
    function lightsAbove(all) {
      if (skies) return skies; const of = (v, f) => uniform(v).setGroup(TSL.renderGroup).onRenderUpdate(() => { f(v); return v; }), C = () => new THREE.Color(0), sun = all.find(l => l.isDirectionalLight), hemi = all.find(l => l.isHemisphereLight), probe = all.find(l => l.isLightProbe);
      return skies = {
        // (a probe's nine colours, times the numbers the engine would give each for every pixel anew: LEANS)
        leans: probe ? Array.from({ length: 9 }, (_, i) => of(new THREE.Vector3(), v => { const c = probe.sh.coefficients, k = probe.visible ? probe.intensity : 0; v.copy(c[i]).multiplyScalar(LEANS[i] * k); if (!i) v.addScaledVector(c[6], -.247708 * k); })) : null,
        sun: of(C(), c => { if (sun && sun.visible) c.copy(sun.color).multiplyScalar(sun.intensity); else c.setScalar(0); }), way: of(new THREE.Vector3(0, 1, 0), v => { if (sun) v.setFromMatrixPosition(sun.matrixWorld).sub(sunAt.setFromMatrixPosition(sun.target.matrixWorld)).normalize(); }),
        sky: of(C(), c => { if (hemi && hemi.visible) c.copy(hemi.color).multiplyScalar(hemi.intensity); else c.setScalar(0); }), ground: of(C(), c => { if (hemi && hemi.visible) c.copy(hemi.groundColor).multiplyScalar(hemi.intensity); else c.setScalar(0); })
      };
    }
    const sunAt = new THREE.Vector3(), PI1 = 1 / Math.PI;
    const LEANS = [.886227, 1.023328, 1.023328, 1.023328, .858086, .858086, .743125, .858086, .429043];
    // What comes from the sky and from below onto what faces N (in the world, of length one), and with it what a probe says of the light in between.
    const skyOn = (L, N) => {
      const sky = mix(L.ground, L.sky, N.y.mul(.5).add(.5)), [a, y, z, x, xy, yz, zz, xz, xx] = L.leans || []; if (!a) return sky;
      return sky.add(a).add(x.mul(N.x)).add(y.mul(N.y)).add(z.mul(N.z)).add(xy.mul(N.x.mul(N.y))).add(yz.mul(N.y.mul(N.z))).add(zz.mul(N.z.mul(N.z))).add(xz.mul(N.x.mul(N.z))).add(xx.mul(N.x.mul(N.x).sub(N.y.mul(N.y))));
    };
    // The strongest flash of the moment, for lights as short as bare().
    function flashOn(all, p) {
      const flash = vec3(0).toVar(); if (!passing) passing = new Map(); let set = passing.get('world'); if (!set) passing.set('world', set = flashesOf(1, true)); for (const l of all) if ((l.isPointLight || l.isSpotLight) && !l.castShadow && !l.map) set.lights.add(l);
      for (const s of set.slots) TSL.Loop({ start: int(0), end: s.on, type: 'int', condition: '<' }, () => {      // (one turn or none)
        const to = s.at.xyz.sub(p).toVar(), d2 = to.dot(to).toVar(), near = d2.mul(s.at.w).mul(s.at.w), left = float(1).sub(near.mul(near)).clamp();
        flash.addAssign(s.color.rgb.mul(left.mul(left).mul(smoothstep(s.way.w, s.edge, to.mul(TSL.inverseSqrt(TSL.max(d2, 1e-6))).dot(s.way.xyz))).mul(.7).div(TSL.max(.01, d2.pow(s.color.w.mul(.5))))));
      });
      return flash;
    }
    // How brightly what is `live` burns at p, worked out once for all of a pixel's light, and only where any of it is
    // (much: 0 where none is). Nearly nowhere: and it takes seven sines.
    function winkAt(p, much) { const wink = float(1).toVar(); TSL.If(much.greaterThan(0), () => { wink.assign(live(p)); }); return wink; }
    function bare(m, normal = null, rough = null) {
      const { positionWorld, diffuseColor, max } = TSL;
      m.clearAir = true; m.setupVariants = () => {}; m.setupNormal = () => vec3(0, 0, 1);
      m.setupLighting = builder => {
        const all = builder.lightsNode.getBuiltinLights(), L = lightsAbove(all), field = all.find(l => l.isLampField), n = normal || varying(normalLocal, 'vWay');
        const above = n => mix(L.ground, L.sky, n.y.mul(.5).add(.5)), open = above(n), direct = L.sun.mul(n.dot(L.way).clamp());
        let sky = normal ? open : varying(open, 'vOpen'), light = normal ? direct : varying(direct, 'vSun');
        if (field) { const f = field.at(positionWorld, n, live && (much => winkAt(positionWorld, much))); sky = sky.mul(f.open); light = light.add(f.dye.mul(f.much.mul(max(0, n.dot(f.l.normalize()).mul(.7).add(.3))))); }
        const flash = flashOn(all, positionWorld);
        let lit = diffuseColor.rgb.mul(sky.add(light).add(flash)).mul(PI1);
        if (rough) {
          const eye = TSL.cameraPosition.sub(positionWorld).normalize().toVar(), h = L.way.add(eye).normalize().toVar(), a = rough.mul(rough).max(.002).toVar(), a2 = a.mul(a).toVar(), nh = n.dot(h).clamp(), nl = n.dot(L.way).clamp().toVar(), nv = n.dot(eye).clamp().toVar(), k = float(1).sub(eye.dot(h).clamp()).toVar(), k2 = k.mul(k), d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar();
          lit = lit.add(L.sun.mul(nl).mul(a2.mul(.5 / Math.PI)).mul(k2.mul(k2).mul(k).mul(.96).add(.04)).div(d.mul(d).mul(max(1e-4, mix(nl.mul(nv).mul(2), nl.add(nv), a)))));
        }
        return m.emissiveNode ? lit.add(m.emissiveNode) : lit;
      };
      m.customProgramCacheKey = () => m.name + '-bare-' + m.id; return m;
    }
    // The shapes of the kit in that light: solid() as short as it goes, for phones. A phone reads its corners' numbers for
    // every pixel and works through every corner twice, so all that is even across a triangle is settled at the corners and
    // handed over in four packets: where in its picture and how much sun; its tint, shade and own glow; the way it faces and,
    // in whole numbers, its layer (256 more: its glow is `live`); and where it is.
    function short(arr, macro) {
      const m = alike(precise(new THREE.MeshStandardNodeMaterial())), { positionWorld, varyingProperty, max } = TSL; m.name = NAME + '-' + (macro ? 'macro' : 'near');
      const vA = varyingProperty('vec3', 'vA'), vB = varyingProperty('vec4', 'vB'), vC = varyingProperty('vec4', 'vC'); let L = null;
      m.positionNode = Fn(() => {
        const [ia, ib] = numbers(), a = ia.toVar(), b = ib.toVar(), more = attribute('_layer', 'vec4').toVar(), tint = attribute('color', 'vec4'), seed = fract(b.w).toVar(), farU = floor(b.w).toVar();
        const grow = float(1).sub(smoothstep(farU.mul(.88), farU, length(a.xz.sub(eyeU.xz)))).toVar();
        const g = positionGeometry.toVar(), n = normalLocal.toVar();
        if (!macro) TSL.If(more.y.greaterThan(0), () => {     // (stirring: see stands())
          const w = sin(time.mul(1.7).add(seed.mul(40)).add(a.x.mul(.3))).add(sin(time.mul(.61).add(seed.mul(17))).mul(.8));
          g.x.addAssign(w.mul(more.y).mul(.09)); g.z.addAssign(sin(time.mul(1.1).add(seed.mul(23))).mul(more.y).mul(.07));
        });
        g.mulAssign(a.w);
        TSL.If(b.y.abs().add(b.z.abs()).greaterThan(0), () => {     // (nearly everything stands upright)
          const cx = cos(b.y).toVar(), sx = sin(b.y).toVar(), cz = cos(b.z).toVar(), sz = sin(b.z).toVar();
          for (const v of [g, n]) { v.assign(vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z)); v.assign(vec3(v.x, v.y.mul(cx).sub(v.z.mul(sx)), v.y.mul(sx).add(v.z.mul(cx)))); }
        });
        const c = cos(b.x).toVar(), s = sin(b.x).toVar(), turn = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s)));
        n.assign(turn(n)); normalLocal.assign(n);
        const shade = seed.mul(.34).add(.83).toVar(), warm = fract(seed.mul(7.31)).sub(.5).mul(.1).toVar();
        vA.assign(vec3(uv(), L ? n.dot(L.way).clamp() : 0));
        vB.assign(vec4(tint.rgb.mul(2).mul(vec3(shade.mul(float(1).add(warm)), shade, shade.mul(float(1).sub(warm)))), tint.a.mul(night.mul(5).add(.8))));
        vC.assign(vec4(n, floor(more.x.mul(255).add(.5)).add(lives ? TSL.step(.5, more.z).mul(256) : 0)));
        return turn(g).mul(vec3(1, grow, 1)).add(vec3(a.x, a.y.mul(grow), a.z));
      })();
      m.colorNode = vec3(1); m.opacityNode = float(1); m.setupVariants = () => {}; m.setupNormal = () => vec3(0, 0, 1);
      if (macro) m.setupFog = (builder, out) => { output.assign(out); return thinFog(output); }; else m.clearAir = m.airAtCorners = true;
      m.setupLighting = builder => {
        const all = builder.lightsNode.getBuiltinLights(), field = all.find(l => l.isLampField), n = vC.xyz, mark = int(vC.w.add(.5)).toVar(), blinks = lives ? float(mark.shiftRight(int(8))) : null;
        const col = (arr ? texture(arr.color, vA.xy).depth(mark.bitAnd(int(255))).rgb : vec3(.5)).mul(vB.rgb); const sky = mix(L.ground, L.sky, n.y.mul(.5).add(.5)).toVar(), light = L.sun.mul(vA.z).toVar(); let wink = null;
        const lamps = left => {
          const f = field.at(positionWorld, n, live && (much => wink = winkAt(positionWorld, blinks && !macro ? much.add(blinks) : much))), shine = f.much.mul(max(0, n.dot(f.l.normalize()).mul(.7).add(.3)));
          sky.mulAssign(f.open); light.addAssign(f.dye.mul(left ? shine.mul(left) : shine));
        };
        // (of what towers, only the foot stands in the light of the street's lamps; what hangs over the town need not ask)
        if (field && macro) { TSL.If(positionWorld.y.lessThan(40), () => lamps(float(40).sub(positionWorld.y).mul(.1).min(1))); wink = null; } else if (field) lamps();
        const glow = blinks ? vB.w.mul(mix(float(1), wink || winkAt(positionWorld, blinks), blinks)) : vB.w;
        return col.mul(sky.add(light).add(flashOn(all, positionWorld)).mul(PI1).add(glow));
      };
      // (the way to the sun is wanted at the corners, before the lights are asked for)
      const setup = m.setup; m.setup = function (builder) { L = lightsAbove(builder.lightsNode.getBuiltinLights()); return setup.call(this, builder); };
      m.customProgramCacheKey = () => m.name + '-short-' + m.id; return m;
    }
    // The same light as sober()'s, for what stands() has placed, in a third less time: worked out along the world's axes, all from
    // one number triple, the way from the eye (precise however far out one is), so that no pixel turns anything from the
    // world to the camera and back. What does nothing where one looks is passed over: the sun and its shadow on the side
    // turned away from it, the beat of lamps that burn steadily. A world with a light it does not know (a lantern with a
    // shadow) gets sober()'s. on: what stands() handed over. relief: the normal's x and y, 0..1 (a node), or null. metal: how much of one it
    // is, or null. glow: what it gives off by itself, and beats: how much of that beats with the lamps. thin: whether it stands through the fog.
    // A ground knows its own normal (in the world, a node): then `normal` is that, and relief is not asked. gloss: how much of a sheen it has, 0..1, or null for all of it.
    const passes = l => (l.isPointLight || l.isSpotLight) && !l.castShadow && !l.map && !l.colorNode;
    const known = builder => { let sun = 0, probe = 0; const c = builder.context; return !builder.environmentNode && !c.ambientOcclusion && !c.getGI && builder.lightsNode.getBuiltinLights().every(l => passes(l) || l.isLampField || l.isHemisphereLight || l.isLightProbe && !probe++ || l.isDirectionalLight && !sun++ && (!l.castShadow || l.shadow.filterNode)); };
    // Where the sun's shadow falls: from the way from the eye, R, straight to the place in the shadow's picture.
    const spots = new WeakMap(), step = new THREE.Matrix4(), shades = (builder, sun) => sun.castShadow && builder.object.receiveShadow && renderer.shadowMap.enabled;
    const spotOf = shadow => {
      let u = spots.get(shadow); if (u) return u; const spot = new THREE.Matrix4();
      spots.set(shadow, u = uniform(spot).setGroup(TSL.renderGroup).onRenderUpdate(({ camera }) => {
        const e = camera.matrixWorld.elements, s = spot.multiplyMatrices(shadow.matrix, step.makeTranslation(e[12], e[13], e[14])).elements, b = renderer.reversedDepthBuffer ? -shadow.bias : shadow.bias;
        for (let i = 0; i < 16; i += 4) { s[i + 1] = s[i + 3] - s[i + 1]; s[i + 2] += b * s[i + 3]; } return spot;
      })); return u;
    };
    const inShade = (shadow, R, N) => spotOf(shadow).mul(vec4(R.add(N.mul(TSL.reference('normalBias', 'float', shadow).setGroup(TSL.renderGroup))), 1)).xyz;
    // How much of the sun arrives (a node). The engine's own node stays, since it is what has the picture taken; only the way there is ours.
    function shadeOn(builder, m, sun, place) {
      const c = builder.context, was = c.materialLightings; c.materialLightings = []; const node = builder.lightsNode.getLightNodes(builder).find(n => n.light === sun); c.materialLightings = was;
      node.setupShadow(builder); const { shadow } = sun, by = node.shadowNode, placed = by.setupShadowPosition, one = float(1);
      if (!by.brisk) { by.brisk = true; by.setupShadowPosition = function (b) { if (!b.material.receivedShadowNode) placed.call(this, b); }; }
      m.receivedShadowNode = () => {
        const at = place().toVar(), open = shadow.filterNode({ depthTexture: by.shadowMap.depthTexture, shadowCoord: at, shadow }), inside = at.x.greaterThanEqual(0).and(at.x.lessThanEqual(1)).and(at.y.greaterThanEqual(0)).and(at.y.lessThanEqual(1)).and(at.z.lessThanEqual(1));
        return mix(one, inside.select(open, one), TSL.reference('intensity', 'float', shadow).setGroup(TSL.renderGroup));
      };
      return by;
    }
    const lensU = uniform(new THREE.Vector3()).onObjectUpdate(({ camera, object }, u) => { const a = camera.matrixWorld.elements, b = object.matrixWorld.elements; u.value.set(a[12] - b[12], a[13] - b[13], a[14] - b[14]); });    // the camera, from the local origin
    function brisk(m, { on, relief = null, normal = null, gloss = null, metal = null, glow, beats = null, thin = false }) {
      const { cameraPosition, cameraViewMatrix, diffuseColor, inverseSqrt, max, min, abs, dFdx, dFdy, If } = TSL, one = float(1), R = on.from, setupVariants = m.setupVariants, setupLighting = m.setupLighting, setupFog = m.setupFog, air = {};
      m.setupVariants = builder => { if (known(builder)) m.clearAir = air; else { m.clearAir = true; setupVariants.call(m, builder); } };
      m.setupLighting = builder => {
        if (!known(builder)) return setupLighting.call(m, builder);
        const all = builder.lightsNode.getBuiltinLights(), L = lightsAbove(all), lamp = all.find(l => l.isLampField), sun = all.find(l => l.isDirectionalLight), base = diffuseColor.rgb;
        const far = R.length().toVar(), V = R.div(far).negate().toVar(), P = R.add(cameraPosition).toVar(), N0 = (normal || on.way.normalize()).toVar();
        Object.assign(air, { y: P.y, z: cameraViewMatrix.mul(vec4(R, 0)).z, far });
        const bend = normal ? null : max(abs(dFdx(N0)), abs(dFdy(N0))).toVar(), rough = bend ? min(float(m.roughnessNode).add(max(bend.x, max(bend.y, bend.z))), 1) : float(m.roughnessNode).max(.0525), a = rough.mul(rough).toVar(), a2 = a.mul(a).toVar();
        let N = N0;
        if (relief) {
          const px = dFdx(R), py = dFdy(R), ux = dFdx(uv()).toVar(), uy = dFdy(uv()).toVar(), c1 = py.cross(N0).toVar(), c2 = N0.cross(px).toVar(), T = c1.mul(ux.x).add(c2.mul(uy.x)).toVar(), B = c1.mul(ux.y).add(c2.mul(uy.y)).toVar(), d = relief.mul(2).sub(1).toVar();
          N = T.mul(d.x).add(B.mul(d.y)).mul(inverseSqrt(max(max(T.dot(T), B.dot(B)), 1e-30))).add(N0.mul(TSL.sqrt(max(.02, one.sub(d.dot(d)))))).normalize().toVar();
        }
        const side = N.dot(V).toVar(), nv = side.clamp().toVar(), lit = vec3(0).toVar(), shine = vec3(0).toVar(), dull = gloss ? vec3(.04).mul(gloss) : vec3(.04), F0 = metal ? mix(dull, base, metal).toVar() : dull, edge = gloss ? vec3(gloss) : vec3(1);
        // light that comes along the way D (GGX with Schlick's edge, as in sober(); the way half between D and V is never made:
        // how far N and V are from it follows from what is known)
        const from = (D, light, turned = N.dot(D).toVar()) => {
          const nl = turned.clamp().toVar(), c = V.dot(D).add(1).toVar(), half = inverseSqrt(max(c.mul(2), 1e-6)).toVar(), nh = turned.add(side).mul(half).clamp().toVar(), k = one.sub(c.mul(half).min(1)).toVar(), k2 = k.mul(k).toVar(), f = k2.mul(k2).mul(k).toVar(), d = nh.mul(nh).mul(a2.sub(1)).add(1).toVar(), I = light.mul(nl).toVar();
          lit.addAssign(I.mul(one.sub(gloss ? f.mul(gloss) : f))); shine.addAssign(I.mul(a2.mul(.5 / Math.PI).div(d.mul(d).mul(max(1e-4, mix(nl.mul(nv).mul(2), nl.add(nv), a))))).mul(mix(F0, edge, f)));
        };
        if (sun) {
          const turned = N.dot(L.way).toVar();
          If(turned.greaterThan(0), () => {
            const by = shades(builder, sun) ? shadeOn(builder, m, sun, () => inShade(sun.shadow, R, N)) : null;
            from(L.way, by ? L.sun.mul(by) : L.sun, turned);
          });
        }
        const sky = skyOn(L, N), k = one.sub(nv).toVar(), kept = one.sub(k.mul(k).mul(k).mul(one.sub(a.mul(.6))).mul(.5)).mul(1.01); let open = one, round = null, beat = one;
        const beating = share => { if (live && beat === one) { beat = float(1).toVar(); If(share.greaterThan(0), () => { beat.assign(live(P)); }); } return beat; };
        if (lamp) {
          const f = lamp.at(P, N, w => beating(beats ? w.add(beats) : w)), light = f.light.toVar(), way = f.l.mul(inverseSqrt(f.l.dot(f.l))); open = f.open;
          if (lamp.cheap) round = light.mul(max(0, N.dot(way).mul(.7).add(.3))); else { round = light.mul(.25); from(way, light); }     // (some of it comes from all round: light.js)
        }
        lit.addAssign(sky.mul(kept).mul(open));
        // the few flashes that burn, in one loop: none, no turn (which one is a sum and not a choice: even a choice never made costs a tenth of all this)
        const n = tier.flashes || 2, key = 'w' + n; if (!passing) passing = new Map(); let set = passing.get(key); if (!set) passing.set(key, set = flashesOf(n, 'eye')); for (const l of all) if (passes(l)) set.lights.add(l);
        if (set.lights.size) TSL.Loop({ start: int(0), end: set.slots.reduce((sum, s) => sum ? sum.add(s.on) : s.on, null), type: 'int', condition: '<' }, ({ i }) => {
          const its = k => set.slots.slice(1).reduce((first, s, j) => mix(first, s[k], float(i.equal(int(j + 1)))), set.slots[0][k]), at = its('at').toVar(), color = its('color').toVar(), way = its('way').toVar(), edge = its('edge').toVar();
          const to = at.xyz.sub(R).toVar(), d2 = to.dot(to).toVar(), D = to.mul(inverseSqrt(max(d2, 1e-6))).toVar(), near = d2.mul(at.w).mul(at.w).toVar(), left = one.sub(near.mul(near)).clamp().toVar();
          from(D, color.rgb.mul(left.mul(left).mul(smoothstep(way.w, edge, D.dot(way.xyz))).div(max(.01, d2.pow(color.w.mul(.5))))));
        });
        let sum = metal ? lit.mul(one.sub(metal)) : lit; if (round) sum = sum.add(round);
        return sum.mul(base).mul(1 / Math.PI).add(shine).add(beats ? glow.mul(mix(one, beating(beats), on.beats)) : glow);
      };
      if (thin) m.setupFog = (builder, out) => { if (m.clearAir !== air) return setupFog.call(m, builder, out); output.assign(out); return thinFog(output, air.far); };
      m.customProgramCacheKey = () => m.name + '-brisk-' + m.id; return m;
    }
    // The same for a ground: a sheet at its object's own place, whose material knows its normal (in the world), how rough it is and
    // what it gives off. Below, for what is all dull and even across each of its small faces, as blades of grass are.
    const spread = (m, o) => !tier.lean || !THREE.LightingModel ? m : brisk(sober(m), { on: { from: varying(positionGeometry.sub(lensU), 'vFrom') }, ...o });
    // Blades of grass, a pixel or two wide each and all dull: one way of facing for a whole blade, so its light is settled at its
    // corners (exactly: it is as even across the blade as its colour) and only the sun's shadow is asked for by the pixel.
    // tint, way: its colour and where it looks (in the world, of any length), which m.positionNode leaves behind it.
    function blades(m, tint, way) {
      if (!tier.lean || !THREE.LightingModel) return m; const { property, max } = TSL, one = float(1), dim = property('vec3', 'bladeDim'), sunny = property('vec3', 'bladeSun'), spot = property('vec3', 'bladeSpot');
      const place = m.positionNode, setup = m.setup, setupLighting = m.setupLighting; let mine = false; m.clearAir = m.airAtCorners = true;
      m.setup = function (builder) {
        mine = known(builder); if (!mine) { m.positionNode = place; return setup.call(this, builder); }
        const all = builder.lightsNode.getBuiltinLights(), L = lightsAbove(all), sun = all.find(l => l.isDirectionalLight), n = tier.flashes || 2, key = 'w' + n; if (!passing) passing = new Map(); let set = passing.get(key); if (!set) passing.set(key, set = flashesOf(n, 'eye')); for (const l of all) if (passes(l)) set.lights.add(l);
        m.positionNode = Fn(() => {
          const at = vec3(place).toVar();
          TSL.If(way.dot(way).greaterThan(0), () => {      // (0: it does not stand at all)
            const N = way.normalize().toVar(), R = at.sub(lensU).toVar(), light = skyOn(L, N).toVar();
            for (const s of set.slots) TSL.Loop({ start: int(0), end: s.on, type: 'int', condition: '<' }, () => {      // (one turn or none)
              const to = s.at.xyz.sub(R).toVar(), d2 = to.dot(to).toVar(), D = to.mul(TSL.inverseSqrt(max(d2, 1e-6))).toVar(), near = d2.mul(s.at.w).mul(s.at.w), left = one.sub(near.mul(near)).clamp();
              light.addAssign(s.color.rgb.mul(left.mul(left).mul(smoothstep(s.way.w, s.edge, D.dot(s.way.xyz))).mul(N.dot(D).clamp()).div(max(.01, d2.pow(s.color.w.mul(.5))))));
            });
            dim.assign(tint.mul(light).mul(PI1)); sunny.assign(tint.mul(L.sun).mul(N.dot(L.way).clamp().mul(PI1))); if (sun) spot.assign(inShade(sun.shadow, R, N));
          });
          return at;
        })();
        return setup.call(this, builder);
      };
      m.setupLighting = builder => {
        if (!mine) return setupLighting.call(m, builder); const sun = builder.lightsNode.getBuiltinLights().find(l => l.isDirectionalLight), lit = varying(sunny, 'vBladeSun');
        return varying(dim, 'vBladeDim').add(sun && shades(builder, sun) ? lit.mul(shadeOn(builder, m, sun, () => varying(spot, 'vBladeSpot'))) : lit);
      };
      m.customProgramCacheKey = () => m.name + '-blades-' + m.id; return m;
    }
    // Towers and the border stand through the fog: it thickens far more slowly for them.
    const THIN = uniform(.34);
    const thinFog = (out, far = TSL.positionView.length()) => { const d = far.mul(fogDensity).mul(THIN); return vec4(mix(out.rgb, fogColor, float(1).sub(exp(d.mul(d).negate())).min(.965)), out.a); };

    // One thing's eight numbers. WebGPU steps through them as it draws, from any place in the list; WebGL2 cannot start in
    // the middle, so there they lie in a texture, after a table that says where each draw's things begin.
    const TEXELS = 256;
    let alone = null, aloneAt = 0, holder = null;    // alone: where the things stand that are there once only; aloneAt: where their triangles are put together in the list of corners; holder: which thing of the list holds each shape's place in it
    let things = null, table = 0;                    // things: the buffer or the texture; table: texels kept for the table
    const tableU = TSL.userData('table', 'float');   // where this object's part of the table begins (set for each pass)
    const texel = i => textureLoad(things, ivec2(i.mod(TEXELS), i.div(TEXELS)));
    const numbers = () => {
      if (webgpu) {
        const a = attribute('iA', 'vec4'), b = attribute('iB', 'vec4'); if (!alone) return [a, b];
        // (what is there once only, see write(): its numbers lie in a table, by its shape)
        const l = attribute('_layer', 'vec4').mul(255).add(.5), at = int(l.z).mod(int(128)).mul(256).add(int(l.w)).mul(2), one = a.w.lessThan(0), row = i => textureLoad(alone, ivec2(i.mod(TEXELS), i.div(TEXELS)));
        return [TSL.select(one, row(at), a), TSL.select(one, row(at.add(1)), b)];
      }
      const i = int(texel(int(drawIndex).add(int(tableU))).x).add(int(instanceIndex)).mul(2).add(table).toVar();
      return [texel(i), texel(i.add(1))];
    };

    // Places one thing: iA = x, y, z from the local origin, scale; iB = yaw, tilt x, tilt z, reach (whole) and seed (fraction).
    // Its numbers are read once, what neither stirs nor leans is not turned by those angles, and what is one for a whole thing
    // (its shade) is settled here. It leaves for the pixels that want them: from (the way from the eye), way (where the surface
    // looks), both along the world's axes, tint (rgb: with the thing's own shade; a: its glow).
    // bare: the place and nothing else.
    function stands(macro, bare = false) {
      const { property, If } = TSL, from = property('vec3', 'standsFrom'), way = property('vec3', 'standsWay'), tint = property('vec4', 'standsTint'), layer = attribute('_layer', 'vec4');
      const node = Fn(() => {
        let a, b;
        if (webgpu) {
          a = attribute('iA', 'vec4').toVar(); b = attribute('iB', 'vec4').toVar();
          if (alone) If(a.w.lessThan(0), () => {
            const l = layer.mul(255).add(.5), at = int(l.z).mod(int(128)).mul(256).add(int(l.w)).mul(2).toVar(), row = i => textureLoad(alone, ivec2(i.mod(TEXELS), i.div(TEXELS)));
            a.assign(row(at)); b.assign(row(at.add(1)));
          });
        } else [a, b] = numbers().map(v => v.toVar());
        const flex = layer.y, farU = floor(b.w).toVar(), seed = b.w.sub(farU).toVar();
        // it comes up out of the ground over the last tenth of its range
        const grow = float(1).sub(smoothstep(farU.mul(.88), farU, length(a.xz.sub(eyeU.xz)))).toVar();
        const g = positionGeometry.toVar(), n = bare ? null : vec3(normalLocal).toVar(), c = cos(b.x).toVar(), s = sin(b.x).toVar();
        if (!macro) If(flex.greaterThan(0), () => {     // cloth, reeds and hanging things stir (flex: the vertex's freedom, 0..1)
          const w = sin(time.mul(1.7).add(seed.mul(40)).add(a.x.mul(.3))).add(sin(time.mul(.61).add(seed.mul(17))).mul(.8));
          g.x.addAssign(w.mul(flex).mul(.09)); g.z.addAssign(sin(time.mul(1.1).add(seed.mul(23))).mul(flex).mul(.07));
        });
        g.mulAssign(a.w);
        If(b.y.abs().add(b.z.abs()).greaterThan(0), () => {     // YXZ, as THREE.Euler: roll, then pitch, then (below) yaw
          const cx = cos(b.y).toVar(), sx = sin(b.y).toVar(), cz = cos(b.z).toVar(), sz = sin(b.z).toVar();
          for (const v of bare ? [g] : [g, n]) { v.assign(vec3(v.x.mul(cz).sub(v.y.mul(sz)), v.x.mul(sz).add(v.y.mul(cz)), v.z)); v.assign(vec3(v.x, v.y.mul(cx).sub(v.z.mul(sx)), v.y.mul(sx).add(v.z.mul(cx)))); }
        });
        const yaw = v => vec3(v.x.mul(c).add(v.z.mul(s)), v.y, v.z.mul(c).sub(v.x.mul(s))), foot = vec3(a.x, a.y.mul(grow), a.z).toVar();
        g.assign(yaw(g).mul(vec3(1, grow, 1))); if (bare) return g.add(foot);
        n.assign(yaw(n)); normalLocal.assign(n); way.assign(n); from.assign(g.add(foot.sub(lensU)));
        // no two alike: each its own shade, a little warmer or colder (colours are stored halved, so a tint may brighten)
        const shade = seed.mul(.34).add(.83).toVar(), warm = fract(seed.mul(7.31)).sub(.5).mul(.1).toVar();
        tint.assign(attribute('color', 'vec4').mul(vec4(vec3(shade.mul(float(1).add(warm)), shade, shade.mul(float(1).sub(warm))).mul(2), 1)));
        return g.add(foot);
      })();
      return { node, from: varying(from, 'vFrom'), way: varying(way, 'vWay'), tint: varying(tint, 'vTint') };
    }
    // The same place once more, and nothing else: for layDown(), which only says how far away things are. In depth it lies a
    // hair behind the shape itself (three parts in a thousand of the way there), so that the shape is never hidden by its own
    // stand-in; where on the screen is the very same sum.
    function behindIt() {
      const m = alike(precise(new THREE.MeshBasicNodeMaterial({ fog: false }))); m.name = NAME + '-first'; m.colorWrite = false; m.fragmentNode = vec4(0);
      m.positionNode = stands(false, true).node;
      m.setupModelViewProjection = () => { const P = TSL.cameraProjectionMatrix, at = P.mul(TSL.positionView).toVar(); return vec4(at.xy, at.z.sub(P.element(3).z.mul(.003)), at.w); };
      return m;
    }
    // One material per texture set and detail; `flat` drops the normal map (far shapes).
    function solid(arr, { flat = false, macro = false } = {}) {
      if (tier.bare) return short(arr, macro);
      const m = alike(precise(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 })));
      m.name = NAME + '-' + (macro ? 'macro' : flat ? 'far' : 'near');
      const on = tier.lean && !tier.bare && THREE.LightingModel ? stands(macro) : null;     // (high and medium of a world that keeps its light short: brisk())
      m.positionNode = (on || stands(macro)).node;
      const layer = varying(attribute('_layer', 'vec4').x.mul(255), 'vLayer').setInterpolation('flat'), seed = varying(fract(numbers()[1].w), 'vSeed').setInterpolation('flat');
      const kind = metals || lives ? varying(alone ? TSL.step(.5, attribute('_layer', 'vec4').zw) : attribute('_layer', 'vec4').zw, 'vKind').setInterpolation('flat') : null;   // (x: its glow is `live`; y: how much of a metal it is)
      const tint = varying(attribute('color', 'vec4').mul(vec4(2, 2, 2, 1)), 'vTint');   // (stored halved, so a tint may brighten)
      const L = int(layer.add(.5));
      const col = arr ? texture(arr.color, uv()).depth(L) : vec4(.5, .5, .5, 1), det = arr ? texture(arr.detail, uv()).depth(L) : vec4(.5, .5, .85, 1);   // (color.a: how rough; detail: the normal's x and y)
      // no two alike: each its own shade, a little warmer or colder
      const shade = seed.mul(.34).add(.83), warm = fract(seed.mul(7.31)).sub(.5).mul(.1);
      const base = on ? col.rgb.mul(on.tint.rgb) : col.rgb.mul(tint.rgb).mul(vec3(shade.mul(float(1).add(warm)), shade, shade.mul(float(1).sub(warm))));
      m.colorNode = base;
      m.roughnessNode = (arr ? col.a : float(.85)).mul(.75).add(.25);
      if (!flat && arr) {
        const x = det.r.mul(2).sub(1), y = det.g.mul(2).sub(1), z = TSL.sqrt(TSL.max(float(.02), float(1).sub(x.mul(x)).sub(y.mul(y))));
        m.normalNode = TSL.normalMap(vec3(det.r, det.g, z.mul(.5).add(.5)), float(1));
      }
      if (metals) m.metalnessNode = kind.y;
      const glow = base.mul(on ? on.tint.a : tint.a).mul(night.mul(5).add(.8));
      m.emissiveNode = lives ? glow.mul(mix(float(1), live(TSL.positionWorld), kind.x)) : glow;
      if (macro) { m.setupFog = (builder, out) => { output.assign(out); return thinFog(output); }; m.customProgramCacheKey = () => NAME + '-macro-' + m.id; }
      if (on) return brisk(sober(m), { on: { ...on, beats: lives ? kind.x : null }, relief: !flat && arr ? det.xy : null, metal: metals ? kind.y : null, glow, beats: lives ? kind.x.mul(on.tint.a) : null, thin: macro });
      return sober(m, !tier.shadows && flat);
    }
    let mats = null, wardrobe = null; const made = new Set(); let metals = false, lives = false;   // (whether any surface of the kit is a metal, any part `live`)

    /* ---------- many shapes in one object ---------- */
    // three draws a BatchedMesh as a list of draws from shared buffers: on WebGPU each with its count of instances, one
    // after the other in the list of things; on WebGL2 through WEBGL_multi_draw. Batch hands it lists of our own making.
    // three would also read a matrix for each thing from a texture: ours are placed by the material, so while a shader is
    // being written it is not told that this is a batch (tell()).
    let telling = { on: true };
    function tell() {
      teach(); const proto = THREE.NodeMaterial.prototype; if (proto.setupPosition.plain) { telling = proto.setupPosition.plain; return; }
      const was = proto.setupPosition, state = { on: true };
      proto.setupPosition = function (builder) { if (!builder.object || !builder.object.isPlainBatch) return was.call(this, builder); state.on = false; try { return was.call(this, builder); } finally { state.on = true; } };
      proto.setupPosition.plain = telling = state;
    }
    // WebGL2: the same call with a count of instances for each draw (three only knows one instance a draw), or, where the
    // extension is missing, one plain instanced draw after the other. (every renderer has to be told)
    function teach() {
      const B = renderer.backend.bufferRenderer;
      if (B && B.renderMultiDraw && !B.plain) {
        B.plain = true; const multi = B.renderMultiDraw, single = B.render;
        B.renderMultiDraw = function (starts, counts, n) {
          const o = this.object; if (!o.isPlainBatch) return multi.call(this, starts, counts, n);
          if (n) this.extensions.get('WEBGL_multi_draw').multiDrawElementsInstancedWEBGL(this.mode, counts, 0, this.type, starts, 0, o._multiDrawInstances, 0, n);
          for (let i = 0; i < n; i++) this.info.update(o, counts[i], o._multiDrawInstances[i]);
        };
        B.render = function (start, count) {
          const o = this.object; if (!o.isPlainBatch) return single.call(this, start, count);
          const many = o._multiDrawInstances[o.turn++]; this.gl.drawElementsInstanced(this.mode, count, this.type, start, many); this.info.update(o, count, many);
        };
      }
    }
    class Batch extends THREE.Mesh {
      constructor(geometry, material, pieces, casts) {
        super(geometry, material);
        this.isPlainBatch = true; this.pieces = pieces; this.casts = casts;    // [{ level, start, count }], in the list's order: what it shows, and what it throws shadows with
        this._matricesTexture = { uuid: this.uuid, version: 0 }; this._indirectTexture = { version: 0 }; this._colorsTexture = null;
        const list = (l, n = (l.length + SINGLES) * 2 + 2) => ({ n: 0, starts: new Int32Array(n), counts: new Int32Array(n), many: new Int32Array(n), table: 0 });
        this.seen = list(pieces); this.cast = list(casts); this.shading = false; this.turn = 0; this._multiDrawBytesPerElement = 1;
        this.frustumCulled = false; this.matrixAutoUpdate = false; this.receiveShadow = true; this.draw(this.seen);
      }
      get isBatchedMesh() { return telling.on; }
      raycast() {}
      draw(l) {
        this._mergedDrawStarts = this._multiDrawStarts = l.starts; this._mergedDrawCounts = this._multiDrawCounts = l.counts; this._mergedDrawInstanceCounts = this._multiDrawInstances = l.many;
        this._mergedDrawCount = this._multiDrawCount = l.n; this.userData.table = l.table; this.turn = 0;
      }
      onBeforeShadow(r, object, camera, sunCamera) { this.shading = true; this.draw(this.cast); meetSun(sunCamera); }
      onAfterShadow() { this.shading = false; this.draw(this.seen); }
      onBeforeRender(r, s, camera) { this.turn = 0; if (!this.shading) meetLens(camera); }
    }

    /* ---------- shapes ---------- */
    const shapes = new Map();                        // part name -> [lod0, lod1, lod2], each [{ geometry, set }], until they are joined
    const batches = new Map(), kinds = [];           // part -> { part, id, lods: [{ level, pieces, n }], size, far, d1, d2, ... }; the same in a row
    let info = null, joined = null, list = null, pack = null, meshes = [], first = null;   // info: kit.json; first: see layDown()
    function standIn(p) {                            // until its shape is in the kit: a block of its size
      const [w, h, d] = p.size, g = new THREE.BoxGeometry(w, h, d); g.translate(0, p.hangs ? -h / 2 : h / 2, 0);
      const n = g.attributes.position.count, color = new Float32Array(n * 4).fill(.31); for (let i = 0; i < n; i++) color[i * 4 + 3] = 0;
      g.setAttribute('color', new THREE.BufferAttribute(color, 4)); g.setAttribute('_layer', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      return [[{ geometry: g, set: 'tile' }]];
    }
    // An attribute's numbers, as they are meant (0..1 for normalised ones), whatever way the file packed them. grain: whole
    // numbers, so many to one (kit.json `grain`).
    function reader(a, grain) {
      const from = a.isInterleavedBufferAttribute ? a.data.array : a.array, step = a.isInterleavedBufferAttribute ? a.data.stride : a.itemSize, off = a.isInterleavedBufferAttribute ? a.offset : 0;
      const unit = grain ? 1 / grain : !a.normalized || from instanceof Float32Array ? 1 : 1 / ({ Uint8Array: 255, Int8Array: 127, Uint16Array: 65535, Int16Array: 32767 }[from.constructor.name] || 1);
      return { from, step, off, unit };
    }
    const breathe = () => new Promise(ok => setTimeout(ok, 0));
    // One level of a part. meshes: its shape on its own, for whoever wants to look at it (made when asked for, never drawn).
    class Level {
      constructor(level, pieces) { this.level = level; this.pieces = pieces; this.n = 0; this.own = null; }
      get meshes() {
        return this.own || (this.own = this.pieces.map(({ start, count, v0, vn }) => {
          const g = new THREE.BufferGeometry(); for (const k in joined.attributes) { const a = joined.attributes[k]; g.setAttribute(k, new THREE.BufferAttribute(a.array.subarray(v0 * a.itemSize, (v0 + vn) * a.itemSize), a.itemSize, a.normalized)); }
          if (alone) { const l = g.attributes._layer = g.attributes._layer.clone(), v = l.array; for (let i = 0; i < v.length; i += 4) { v[i + 2] = v[i + 2] > 127 ? 255 : 0; v[i + 3] = 0; } }      // (without its number)
          return { geometry: g.setIndex(new THREE.BufferAttribute(joined.index.array.slice(start, start + count).map(i => i - v0), 1)), visible: false };
        }));
      }
    }
    // Joins every shape into one set of buffers. Levels are numbered finest first, all of the kit's finest, then all of
    // the second: the list of things follows that order, so what is near is drawn first.
    async function join() {
      const parts = [...P.PARTS.values()], finer = p => { const l = shapes.get(p.name); return !!l && l.filter(Boolean).length + (l[0] ? 0 : 1) > 1; },      // (kit_lo.glb comes without them)
        all = parts.map(p => { const l = shapes.get(p.name) || standIn(p); return (lean && finer(p) ? l.slice(1) : l).filter(Boolean); }), skip = parts.map(p => lean && finer(p) ? 1 : 0);
      const alive = new Set(), big = new Set(), metalOf = info && info.metal ? info.layers.tile.map(n => Math.round((info.metal[n.split('/').pop()] || 0) * 255)) : []; metals = metalOf.some(v => v > 0); lives = !!live && parts.some(p => p.live);
      let V = 0, I = 0; const seenG = new Set(); for (const [i, lods] of all.entries()) for (const l of lods) for (const { geometry: g, set } of l) { if (l !== lods[2 - skip[i]] && Math.max(...parts[i].size) > 4) big.add(g); if (parts[i].live) alive.add(g); if (set === 'tile') g.userData.tile = true; if (seenG.has(g)) continue; seenG.add(g); V += g.attributes.position.count; I += g.index.count; }
      const pos = new Float32Array(V * 3), nor = new Int8Array(V * 4), st = new Float32Array(V * 2), col = new Uint8Array(V * 4), lay = new Uint8Array(V * 4), ones = webgpu && tier.ones > 0 && !metals && seenG.size < 32768, idx = V > 65535 || ones ? new Uint32Array(I + 3 + (ones ? ONES : 0)) : new Uint16Array(I + 3);   // (three over: a triangle of no size, for write())
      let v = 0, i = 0, id = 0, t0 = performance.now(); const place = new Map(), m3 = new THREE.Matrix3(), kept = info && info.grain;
      for (const g of seenG) {
        if (performance.now() - t0 > 10) { await breathe(); t0 = performance.now(); }
        const grain = g.userData.packed ? kept : null, n = g.attributes.position.count, m = g.userData.matrix, e = m && m.elements, p = reader(g.attributes.position), q = reader(g.attributes.normal), u = reader(g.attributes.uv, grain && grain[g.userData.tile ? 'tile' : 'atlas']), c = reader(g.attributes.color, grain && grain.color), l = reader(g.attributes._layer), k = e && m3.getNormalMatrix(m).elements;
        const glows = alive.has(g) ? 255 : 0, tiled = g.userData.tile, sway = l.from instanceof Float32Array ? 255 : 1;       // (the layer is a whole number; how far it sways 0..1, or 0..255 in bytes)
        for (let j = 0; j < n; j++) {
          const po = p.off + j * p.step, no = q.off + j * q.step, uo = u.off + j * u.step, co = c.off + j * c.step, lo = l.off + j * l.step, o = v + j;
          let x = p.from[po] * p.unit, y = p.from[po + 1] * p.unit, z = p.from[po + 2] * p.unit, a = q.from[no], b = q.from[no + 1], d = q.from[no + 2];
          if (e) { const X = x, Y = y, Z = z, A = a, B = b, D = d; x = e[0] * X + e[4] * Y + e[8] * Z + e[12]; y = e[1] * X + e[5] * Y + e[9] * Z + e[13]; z = e[2] * X + e[6] * Y + e[10] * Z + e[14]; a = k[0] * A + k[3] * B + k[6] * D; b = k[1] * A + k[4] * B + k[7] * D; d = k[2] * A + k[5] * B + k[8] * D; }
          const w = 127 / (Math.sqrt(a * a + b * b + d * d) || 1);
          pos[o * 3] = x; pos[o * 3 + 1] = y; pos[o * 3 + 2] = z; nor[o * 4] = Math.round(a * w); nor[o * 4 + 1] = Math.round(b * w); nor[o * 4 + 2] = Math.round(d * w);
          st[o * 2] = u.from[uo] * u.unit; st[o * 2 + 1] = u.from[uo + 1] * u.unit;
          for (let h = 0; h < 4; h++) col[o * 4 + h] = Math.round(c.from[co + h] * c.unit * 255);
          lay[o * 4] = l.from[lo] + .5; lay[o * 4 + 1] = l.from[lo + 1] * sway; lay[o * 4 + 2] = ones ? (glows ? 128 : 0) | id >> 8 : glows; lay[o * 4 + 3] = ones ? id & 255 : tiled && metalOf[lay[o * 4]] || 0;
        }
        // (what is as big as a house, but for its farthest shape: that is a few points on the screen, and its corners are best left as they are)
        const from = g.index.array; if (big.has(g)) outside(from, pos, v, idx, i); else for (let j = 0; j < from.length; j++) idx[i + j] = from[j] + v;
        place.set(g, { start: i, count: from.length, v0: v, vn: n, id: id++ }); v += n; i += from.length;
      }
      joined = { attributes: { position: new THREE.BufferAttribute(pos, 3), normal: new THREE.BufferAttribute(nor, 4, true), uv: new THREE.BufferAttribute(st, 2), color: new THREE.BufferAttribute(col, 4, true), _layer: new THREE.BufferAttribute(lay, 4, true) }, index: new THREE.BufferAttribute(idx, 1) };
      aloneAt = I + 3; alone = null;
      if (ones) { const rows = Math.ceil(seenG.size * 2 / TEXELS); alone = new THREE.DataTexture(new Float32Array(TEXELS * rows * 4), TEXELS, rows, THREE.RGBAFormat, THREE.FloatType); alone.magFilter = alone.minFilter = THREE.NearestFilter; alone.generateMipmaps = false; alone.needsUpdate = true; holder = new Int32Array(seenG.size); }
      let level = 0;
      kinds.length = 0; batches.clear();
      const kind = (p, l, macro, skip) => {
        const [w, h, d] = p.size, size = Math.max(w, h, d), first = level;
        const bt = { part: p, id: kinds.length, macro, lods: l.map(x => new Level(level++, x.map(y => ({ set: y.set, ...place.get(y.geometry) })))), size, seen: Math.sqrt(h * Math.max(w, d)), skip, off: (info && info.off && info.off[p.name] || []).slice(skip).map(v => v / 100), far: p.far, d1: 0, d2: 0, r: Math.sqrt(w * w + h * h + d * d) / 2 * 1.08, mid: (p.hangs ? -h : h) / 2, top: p.macro ? 0 : h, wide: Math.sqrt(w * w + d * d) / 2, sideX: w / 2, sideZ: d / 2, casts: !!p.shadow, first, levels: l.length, local: 0 };
        kinds.push(bt); reach(bt); return bt;
      };
      // (a tower that a land puts in one of its blocks is an ordinary thing there: it goes into the fog with its block)
      parts.forEach((p, i) => { const bt = kind(p, all[i], !!p.macro, skip[i]); batches.set(p, bt); bt.local = p.macro ? kind(p, all[i], false, skip[i]).id : bt.id; });
      for (const l of all) for (const o of l) for (const { geometry } of o) geometry.dispose(); shapes.clear();
    }
    const PIXELS = 540 / Math.tan(36 * Math.PI / 180);                         // pixels a metre at a metre, on a screen 1080 high
    function reach(bt) {
      const p = bt.part, n = bt.levels;
      bt.far = bt.macro ? p.far * (quality === 'low' ? .75 : 1) : Math.min(p.far * tier.range, tier.view - 40, bt.seen * PIXELS / tier.speck);
      const k = Math.min(1, 14 / Math.max(3, bt.size)) * .6 + .4;    // big shapes change sooner, in their own sizes
      // (where the kit says how far a level strays from the finest one, by how many pixels that is; within reason)
      const line = l => { const own = bt.size * tier.lod[l - 1 + bt.skip] * k, e = bt.off[l - 1]; return e === undefined ? own : Math.min(own * (bt.size < 5 ? 1.5 : 1), Math.max(own * .4, e * PIXELS / tier.slip)); };
      bt.d1 = n > 1 ? line(1) : 1e9; bt.d2 = n > 2 ? Math.max(bt.d1 * 1.5, line(2)) : 1e9;
      bt.casts = !!p.shadow && tier.shadows;
    }
    const TWIGS = /^(pine|tree|orchard|charred|snag|bush|branches|reeds)/;
    // The objects that draw it all: near shapes, far ones (no normal map) and towers, for each of the two texture sets.
    function build() {
      const piles = { tile: [[], [], []], atlas: [[], [], []] }, order = []; let pieces = 0;
      // finest first, so that what is near is drawn first. The second level of what casts lies next to the first one, back to
      // front: where both throw their shadow with the same shape (see fair) one draw does for both.
      const flip = new Uint8Array(kinds.reduce((n, bt) => n + bt.lods.length, 0)), pair = bt => bt.part.shadow && bt.lods.length > 1, casts = { tile: [], atlas: [] };
      for (let lod = 0; lod < 3; lod++) for (const bt of kinds) if (bt.lods[lod] && !(lod === 1 && pair(bt))) { order.push(bt.lods[lod].level); if (lod === 0 && pair(bt)) { order.push(bt.lods[1].level); flip[bt.lods[1].level] = 1; } }
      const rank = new Map(order.map((g, i) => [g, i]));
      for (const bt of kinds) bt.lods.forEach((l, lod) => {
        const how = bt.macro ? 2 : lod === 0 || lod === 1 && bt.levels + bt.skip > 2 ? 0 : 1;
        for (const x of l.pieces) {
          // a shadow is as good from a coarser level that strays less than its blur (and a quarter of the work); in a tree's
          // twigs nobody finds the difference
          const fair = bt.part.airy || TWIGS.test(bt.part.name) ? .17 : .05; let c = x;
          for (let j = lod + 1; j < bt.levels; j++) if (bt.off[j - 1] <= fair) c = bt.lods[j].pieces.find(y => y.set === x.set) || c;
          piles[x.set][how].push({ level: l.level, start: x.start, count: x.count, id: x.id, wide: bt.wide }); pieces++; if (bt.part.shadow) casts[x.set].push({ level: l.level, start: c.start, count: c.count, id: c.id });
        }
      });
      const room = tier.room; let out; meshes = [];
      if (webgpu) out = new Float32Array(room * 8);
      else {
        table = Math.ceil((pieces * 2 + FIRSTS) / TEXELS) * TEXELS; const rows = Math.ceil((table + room * 2) / TEXELS), data = new Float32Array(rows * TEXELS * 4);
        out = data.subarray(table * 4, (table + room * 2) * 4);
        things = new THREE.DataTexture(data, TEXELS, rows, THREE.RGBAFormat, THREE.FloatType); things.magFilter = things.minFilter = THREE.NearestFilter; things.generateMipmaps = false; things.needsUpdate = true;
      }
      list = lister({ kinds, order, out, flip, screens: !!P.screens }); pack = packer(kinds);
      let at = 0;
      const inTurn = (a, b) => rank.get(a.level) - rank.get(b.level);
      for (const set of ['tile', 'atlas']) piles[set].forEach((pile, how) => {
        // (all shadows of a set are thrown by its first object)
        const own = casts[set]; if (!pile.length && !own.length) return; casts[set] = []; pile.sort(inTurn); own.sort(inTurn);
        const g = new THREE.InstancedBufferGeometry(); for (const k in joined.attributes) g.setAttribute(k, joined.attributes[k]); g.setIndex(joined.index); g.instanceCount = 1;
        let mine = null;
        // (a list of its own for each object, in the order it draws them: WebGPU can only go on where the last draw ended)
        if (webgpu) { mine = new THREE.InstancedInterleavedBuffer(new Float32Array(room * (own.length ? 16 : 8)), 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(mine, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(mine, 4, 4)); }
        g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
        const m = new Batch(g, mats[set][how], pile, own); m.name = NAME + '-' + set + '-' + ['near', 'far', 'macro'][how]; m.castShadow = tier.shadows && own.length > 0; m.things = mine; m.wears = [set, how];
        m.seen.table = at; at += pile.length; m.cast.table = at; at += own.length; m.draw(m.seen);
        if (!webgpu) m._multiDrawBytesPerElement = joined.index.array.BYTES_PER_ELEMENT;
        m.renderOrder = .5;                           // (after what moves: a monster close by hides a good piece of street)
        group.add(m); meshes.push(m);
      });
      const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', '_layer']) g.setAttribute(k, joined.attributes[k]); g.setIndex(joined.index); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); let mine = null;
      if (webgpu) { mine = new THREE.InstancedInterleavedBuffer(new Float32Array(FIRSTS * 8), 8, 1); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(mine, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(mine, 4, 4)); }
      first = new Batch(g, behindIt(), new Array(FIRSTS), []); first.name = NAME + '-first'; first.castShadow = first.receiveShadow = false; first.renderOrder = -30; first.things = mine; first.seen.table = at; first.draw(first.seen);
      if (!webgpu) first._multiDrawBytesPerElement = joined.index.array.BYTES_PER_ELEMENT;
      group.add(first);
    }
    // Two pictures of four channels made into one of four and one of two, before they go to the GPU: how rough a surface is
    // moves into the colours' empty fourth channel, and the normals keep only their x and y (a quarter less memory, and
    // less to read for every pixel). `half`: the normals at half their size (phones: nobody sees it).
    async function fold({ color, detail }, half) {
      if (tier.aniso) color.anisotropy = detail.anisotropy = tier.aniso;
      const { data: c, width: w, height: h, depth: n } = color.image, d = detail.image.data; if (detail.image.width !== w) return { color, detail };
      const W = half ? w >> 1 : w, H = half ? h >> 1 : h, out = new Uint8Array(W * H * 2 * n), one = w * h * 4, row = w * 4;
      for (let l = 0; l < n; l++) {
        const from = l * one; let o = l * W * H * 2; for (let i = from; i < from + one; i += 4) c[i + 3] = d[i + 2];
        if (!half) for (let i = from; i < from + one; i += 4) { out[o++] = d[i]; out[o++] = d[i + 1]; }
        else for (let y = 0; y < H; y++) for (let x = 0, p = from + y * 2 * row; x < W; x++, p += 8) { out[o++] = d[p] + d[p + 4] + d[p + row] + d[p + row + 4] + 2 >> 2; out[o++] = d[p + 1] + d[p + 5] + d[p + row + 1] + d[p + row + 5] + 2 >> 2; }
        await breathe();
      }
      const t = new THREE.DataArrayTexture(out, W, H, n); t.format = THREE.RGFormat; t.type = THREE.UnsignedByteType; t.unpackAlignment = 1; t.name = NAME + '-normals';
      for (const k of ['wrapS', 'wrapT', 'generateMipmaps', 'minFilter', 'magFilter', 'anisotropy', 'colorSpace']) t[k] = detail[k];
      color.needsUpdate = t.needsUpdate = true; detail.dispose(); return { color, detail: t };
    }
    let pictures = [];                               // the array textures, for memory()
    let lean = false;                                // phones: the finest shapes, which the lowest quality never draws, are left out (two thirds of the memory)
    async function load() {
      if (loading) return loading;
      return loading = (async () => {
        const old = { meshes: first ? [...meshes, first] : meshes, pictures, lamps, alone }; pictures = [];
        const base = new URL('../models/' + NAME + '/', SCRIPT || location.href);
        let gltf = null;
        try {
          info = await (await fetch(stamped(new URL('kit.json', base).href))).json();
          const [{ GLTFLoader }, { MeshoptDecoder }] = await Promise.all([import('three/addons/loaders/GLTFLoader.js'), import('three/addons/libs/meshopt_decoder.module.js')]);
          const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
          lean = quality === 'low'; gltf = await loader.loadAsync(stamped(new URL(lean && info.lo ? 'kit_lo.glb' : 'kit.glb', base).href));
        } catch (error) { console.warn('[The Hollow] ' + NAME + ' has no shapes yet, plain blocks stand in:', error.message || error); }
        const sets = async (names, size) => {
          const list = names && names.length && land ? names.map(setOf) : null, s = list ? await land.layers(list, size).catch(e => { console.warn('[The Hollow] surfaces unavailable:', NAME, e); return null; }) : null;
          if (list) land.handOver?.(list, size); const r = s && await fold(s, tier === TIER.low); if (r) pictures.push(r.color, r.detail); return r;
        };
        const [tile, atlas] = await Promise.all([sets(info && info.layers.tile, tier.tile), sets(info && info.layers.atlas, tier.atlas)]);
        webgpu = renderer.backend.isWebGPUBackend === true; tell();
        if (gltf) {
          const same = new THREE.Matrix4(); gltf.scene.updateMatrixWorld(true);
          gltf.scene.traverse(o => {
            if (!o.isMesh) return;
            const m = /^(.+)@(\d)#(tile|atlas)/.exec(o.userData.name || o.name) || /^(.+)@(\d)#(tile|atlas)/.exec(o.parent && (o.parent.userData.name || o.parent.name) || ''); if (!m) return;
            const g = o.geometry; g.userData.packed = true; if (!o.matrixWorld.equals(same)) g.userData.matrix = o.matrixWorld.clone();
            let lods = shapes.get(m[1]); if (!lods) shapes.set(m[1], lods = []);
            (lods[+m[2]] || (lods[+m[2]] = [])).push({ geometry: g, set: m[3] });
          });
        }
        // (from here to the end of join() nothing waits: what was drawn before, if anything, gives way in one go)
        await join(); makeMaterials(tile, atlas); build(); makeLamps();
        for (const m of [...old.meshes, old.lamps && old.lamps.mesh]) if (m) { group.remove(m); m.geometry.dispose(); m.material.dispose(); } for (const t of old.pictures) t.dispose(); if (old.alone) old.alone.dispose();
        if (gone) { free(); return; }                // (left before it was ready)
        loaded = moved = dirty = true; towersOf = moverPack = null;
        if (lean && quality !== 'low') { loading = null; load(); }      // (made finer while it was on its way)
      })();
    }
    function makeMaterials(tile, atlas) {
      // (the materials read the list of things, so it must exist first: build() makes it, they ask for it when drawn)
      const make = arr => [() => solid(arr), () => solid(arr, { flat: true }), () => solid(arr, { macro: true })];
      // (each made when it is first asked for; one set for the qualities that are lit as little as can be, one for the others)
      const lazy = { tile: make(tile), atlas: make(atlas) }, sets = new Map();
      wardrobe = () => {
        const k = !!tier.bare; if (sets.has(k)) return sets.get(k); const out = {}; sets.set(k, out);
        for (const set in lazy) { out[set] = []; lazy[set].forEach((f, i) => { let m = null; Object.defineProperty(out[set], i, { enumerable: true, configurable: true, get: () => m || (m = f(), made.add(m), m) }); }); }
        return out;
      };
      mats = wardrobe();
    }

    /* ---------- lamps: a glow for each candle, lantern and window ---------- */
    let lamps = null; const LAMP_FAR = 330, colorOf = P.lampColor || (() => [1, .52, .16]);
    function makeLamps() {
      const N = TIER.high.lamps, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1);
      g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setIndex(q.index);
      const data = new THREE.InstancedInterleavedBuffer(new Float32Array(N * 8), 8, 1);
      g.setAttribute('iA', new THREE.InterleavedBufferAttribute(data, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(data, 4, 4)); g.instanceCount = 1; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
      const iA = attribute('iA', 'vec4'), iB = attribute('iB', 'vec4'), off = uv().sub(.5), r = off.length().mul(2);
      const flick = varying(sin(time.mul(9).add(iA.x.mul(3))).mul(.12).add(sin(time.mul(23).add(iA.z)).mul(.08)).add(.85), 'vFlick');
      m.setupPositionView = () => (highp || TSL.modelViewMatrix).mul(vec4(iA.xyz, 1)).xyz.add(vec3(positionGeometry.xy.mul(iA.w), 0));
      const fade = varying(exp(length(iA.xz.sub(eyeU.xz)).mul(fogDensity).mul(.8).pow(2).negate()), 'vLampFade');
      const soft = float(1).sub(r).max(0), soft2 = soft.mul(soft), core = soft2.mul(soft2).mul(soft2).mul(2.4).add(soft2.mul(.34));
      let shine = iB.xyz; if (live) shine = shine.mul(mix(float(1), live(TSL.modelWorldMatrix.mul(vec4(iA.xyz, 1)).xyz), iB.w));
      m.colorNode = varying(shine, 'vLamp').mul(core).mul(flick).mul(fade).mul(night.mul(.9).add(.25));
      m.customProgramCacheKey = () => NAME + '-lamps';
      const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.matrixAutoUpdate = false; mesh.name = NAME + '-lamps'; mesh.raycast = () => {};
      group.add(mesh); lamps = { mesh, data, far: new Uint16Array(34) };
    }
    // The nearest lamps, as many as the quality allows: counted by distance first, so none is sorted.
    function lightLamps(ex, ez, ox, oz) {
      const rings = lamps.far, a = lamps.data.array, most = tier.lamps; rings.fill(0); lampsAt.x = ex; lampsAt.z = ez; let n = 0, m = 0;
      // (the ring of each lamp in reach, in the order of the blocks; one out of reach is in none)
      for (let i = 0; i < activeN; i++) {
        const b = active[i], l = b.lamps; if (l.length === 0 || edgeDistance(b.bx, b.bz, ex, ez) > LAMP_FAR + 16) continue; if (m + l.length > ringOf.length) { const more = new Uint8Array((m + l.length) * 2); more.set(ringOf); ringOf = more; }
        for (let k = 0; k < l.length; k++) { const v = l[k], dx = v.x - ex, dz = v.z - ez, r = Math.min(33, Math.sqrt(dx * dx + dz * dz) / LAMP_FAR * 33 | 0); ringOf[m++] = r; rings[r]++; }
      }
      let limit = 0; for (let sum = 0; limit < 33 && (sum += rings[limit]) <= most; limit++); m = 0;
      for (let i = 0; i < activeN && n < most; i++) {
        const b = active[i], l = b.lamps; if (l.length === 0 || edgeDistance(b.bx, b.bz, ex, ez) > LAMP_FAR + 16) continue;
        for (let k = 0; k < l.length && n < most; k++) { if (ringOf[m + k] >= limit) continue; const v = l[k], on = world.strength(v); if (on <= 0) continue; const c = colorOf(v.color), o = n++ * 8; a[o] = v.x - ox; a[o + 1] = v.y; a[o + 2] = v.z - oz; a[o + 3] = v.size * 1.6; a[o + 4] = c[0] * on; a[o + 5] = c[1] * on; a[o + 6] = c[2] * on; a[o + 7] = +v.live || 0; }
        m += l.length;
      }
      if (!n) a[3] = 0;                               // (one of no size stays, so its pipeline exists from the start)
      lamps.mesh.geometry.instanceCount = Math.max(1, n); send(lamps.data, Math.max(1, n) * 8);
    }
    const lampsAt = { x: 1e9, z: 1e9 }; let ringOf = new Uint8Array(1024);
    function send(data, count) { data.updateRanges.length = 0; const r = data.range || (data.range = { start: 0, count: 0 }); r.count = count; data.updateRanges.push(r); data.needsUpdate = true; stats.bytes += count * 4; }

    /* ---------- the ground's masks: a wrapped window of the world round the survivor ---------- */
    const picture = (n, clamped) => {
      const t = new THREE.DataTexture(new Uint8Array(n * n * 4), n, n, THREE.RGBAFormat, THREE.UnsignedByteType);
      if (!clamped) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; } t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.colorSpace = THREE.NoColorSpace; return t;
    };
    const maskA = picture(WINDOW), maskB = picture(WINDOW), patch = [picture(BLOCK, true), picture(BLOCK, true)];
    // The lamps' light lies in a window of its own like it, finer (light.js). Its size is settled at the start.
    const fine = P.light && P.lampField ? tier.fine : 0, lightA = fine ? picture(WINDOW * fine) : null, lightB = fine ? picture(WINDOW * fine) : null, spot = fine ? [picture(BLOCK * fine, true), picture(BLOCK * fine, true)] : null;
    if (fine) for (let i = 0, d = lightB.image.data; i < d.length; i += 4) d[i] = d[i + 1] = 128;
    const field = fine ? P.lampField({ ...env, TSL }, { a: lightA, b: lightB, size: WINDOW, live, cheap: quality === 'low' }) : null; if (field) group.add(field);
    const SHOWN = (WINDOW - BLOCK) / 2 - 1;           // metres: farther blocks would share a place in the window with nearer ones
    const painted = new Array(TILES * TILES).fill(null), lit = new Array(TILES * TILES).fill(null), to = new THREE.Vector2();
    let bulk = true;                                 // the first fill goes in one upload of the whole window
    const slot = b => (b.bz & TILES - 1) * TILES + (b.bx & TILES - 1);
    function lay(t, p, src, tx, tz) {
      const n = p.image.width, wide = t.image.width;
      if (bulk) { for (let j = 0; j < n; j++) t.image.data.set(src.subarray(j * n * 4, (j + 1) * n * 4), ((tz * n + j) * wide + tx * n) * 4); return; }
      p.image.data = src; p.needsUpdate = true; renderer.copyTextureToTexture(p, t, null, to.set(tx * n, tz * n)); stats.bytes += src.length;
    }
    function paint(b) {
      const m = world.masks(b), s = slot(b), tx = s % TILES, tz = (s - tx) / TILES;
      lay(maskA, patch[0], m.a, tx, tz); lay(maskB, patch[1], m.b, tx, tz);
      painted[s] = b; b.masks = null; stats.painted++;   // (asked for again if it ever comes back)
    }
    function shine(b) {
      const g = world.glow(b, fine), s = slot(b), tx = s % TILES, tz = (s - tx) / TILES; if (!g) return;
      lay(lightA, spot[0], g.a, tx, tz); lay(lightB, spot[1], g.b, tx, tz); lit[s] = b; b.glow = null; stats.lit++;
    }

    /* ---------- which blocks ---------- */
    // active: the blocks drawn, nearest first. seat: the same by place, in a grid that wraps. want: those still missing.
    const SEATS = 16, MOST = 200;
    let active = [], activeN = 0, spare = [], packs = [], towers = [], towersOf = null, movers = [], moverPack = null, at = { bx: 1e9, bz: 1e9 }, dirty = true, fresh = true, version = 0;
    const seat = new Array(SEATS * SEATS).fill(null), order = new Int32Array(MOST), dist = new Float32Array(MOST), wantX = new Int32Array(MOST), wantZ = new Int32Array(MOST); let wantN = 0;
    const seatOf = (bx, bz) => (bz & SEATS - 1) * SEATS + (bx & SEATS - 1);
    const last = { x: 1e9, y: 0, z: 1e9, fx: 0, fy: 0, fz: 0, angle: 0 };
    const stats = { blocks: 0, waiting: 0, missing: 1e9, instances: 0, triangles: 0, draws: 0, shadowDraws: 0, shadowTriangles: 0, objects: 0, lit: 0, refills: 0, refillMs: 0, makeMs: 0, worstMake: 0, painted: 0, bytes: 0, clipped: 0, hidden: 0, maker: false };
    const edgeDistance = (bx, bz, x, z) => { const dx = Math.max(bx * BLOCK - x, 0, x - (bx + 1) * BLOCK), dz = Math.max(bz * BLOCK - z, 0, z - (bz + 1) * BLOCK); return Math.sqrt(dx * dx + dz * dz); };
    const maker = env.maker === false ? null : startMaker(P, fine);
    // The blocks needed from here, nearest first (those ahead before those behind).
    function plan(x, z, fx, fz) {
      const ahead = tier.view + 70, n = Math.ceil(ahead / BLOCK), bx0 = Math.floor(x / BLOCK), bz0 = Math.floor(z / BLOCK); let c = 0;
      for (let bx = bx0 - n; bx <= bx0 + n; bx++) for (let bz = bz0 - n; bz <= bz0 + n; bz++) {
        const d = edgeDistance(bx, bz, x, z); if (d > ahead) continue;
        const v = d - ((bx + .5) * BLOCK - x) * fx * .15 - ((bz + .5) * BLOCK - z) * fz * .15; let i = c++;
        for (; i > 0 && dist[i - 1] > v; i--) { dist[i] = dist[i - 1]; order[i] = order[i - 1]; }
        dist[i] = v; order[i] = (bx + 512) * 1024 + bz + 512;
      }
      const next = spare; let m = 0; wantN = 0;
      for (let i = 0; i < c; i++) {
        const bz = order[i] % 1024 - 512, bx = Math.floor(order[i] / 1024) - 512, b = seat[seatOf(bx, bz)];
        if (b !== null && b.bx === bx && b.bz === bz) next[m++] = b; else { wantX[wantN] = bx; wantZ[wantN++] = bz; }
      }
      if (m !== activeN) { dirty = true; for (let i = 0; i < activeN; i++) { const b = active[i]; if (edgeDistance(b.bx, b.bz, x, z) > ahead) b.masks = null; } }
      seat.fill(null); for (let i = 0; i < m; i++) seat[seatOf(next[i].bx, next[i].bz)] = next[i];
      next.length = m; spare = active; active = next; activeN = m;
    }
    function takeIn(b) { active.push(b); activeN = active.length; seat[seatOf(b.bx, b.bz)] = b; dirty = true; }
    const drawn = b => {                             // the block's things, packed for the list (once; again when the quality changes)
      if (b.drawn && b.drawn.version === version && b.drawn.list === list) return b.drawn;
      const p = pack(b.x0, b.z0, BLOCK, b.items.filter(it => batches.has(it.part)).map(it => ({ kind: batches.get(it.part).local, data: it.data })));
      p.version = version; p.list = list; return b.drawn = p;
    };
    // What a block has that may change: doors, and things that show only while their lamp burns. Packed anew when one did.
    const lively = b => {
      if (b.lively && b.livelyAt === b.turned && b.lively.version === version && b.lively.list === list) return b.lively;
      const by = new Map(), put = (name, ...v) => { const p = P.PARTS.get(name), k = batches.has(p) ? batches.get(p).local : -1; if (k < 0) return; if (!by.has(k)) by.set(k, []); by.get(k).push(...v); };
      for (const d of b.doors) { const m = world.moved.get(d.id) || STILL; if (!m.gone) put(d.part, d.x - b.x0 + (m.x || 0), d.y + (m.y || 0), d.z - b.z0 + (m.z || 0), d.s, d.yaw + (m.yaw || 0), m.tx || 0, m.tz || 0, .5); }
      for (const t of b.tied) if (world.strength(t) > 0) put(t.part, ...t.at);
      const p = pack(b.x0, b.z0, BLOCK, [...by].map(([kind, data]) => ({ kind, data }))); p.version = version; p.list = list; b.livelyAt = b.turned; return b.lively = p;
    };
    const STILL = {};
    // What the story did since the last frame: the maker hears of it, light that is no longer true is baked again.
    let heard = 0;
    function hear() {
      if (world.changes === heard) return; heard = world.changes; dirty = true; if (maker && fine) maker.tell(world);
      for (const k of world.stale) { const bz = k % 1024 - 512, bx = Math.floor(k / 1024) - 512, s = (bz & TILES - 1) * TILES + (bx & TILES - 1), b = lit[s]; if (b && b.bx === bx && b.bz === bz) lit[s] = null; } world.stale.clear();
    }
    // Takes in one answer of the maker's; returns its block, unless it was only light.
    function receive(msg) {
      forget(msg.relit ? maker.relit : maker.asked, msg.bx, msg.bz); if (msg.seed !== world.seed) return null;
      if (msg.glow && msg.told !== maker.told) msg.glow = null;      // (baked before the last lamp went out)
      if (msg.relit) { if (msg.glow && world.has(msg.bx, msg.bz)) world.block(msg.bx, msg.bz).glow = msg.glow; return null; }
      return world.adopt(msg, maker.names);
    }
    // Takes in what the maker has sent and asks it for more; without one, makes blocks here. `limit`: milliseconds.
    function make(limit, x, z) {
      const t0 = performance.now(), over = () => performance.now() - t0 > limit, help = limit < 1e3 && maker && maker.ready; let n = 0; stats.maker = !!(maker && maker.ready);
      if (help) while (maker.inbox.length && !(n && over())) {
        const msg = maker.inbox.shift(), b = receive(msg); if (!b) continue; n++; stats.makerMs = msg.ms;
        for (let i = 0; i < wantN; i++) if (wantX[i] === b.bx && wantZ[i] === b.bz) { for (let j = i + 1; j < wantN; j++) { wantX[j - 1] = wantX[j]; wantZ[j - 1] = wantZ[j]; } wantN--; takeIn(b); drawn(b); break; }
      }
      // what is made already, or cannot wait for the maker
      for (let i = 0, w = 0, m = wantN; i < m; i++) {
        const bx = wantX[i], bz = wantZ[i];
        if ((!help || world.has(bx, bz) || edgeDistance(bx, bz, x, z) < 32) && !(n && over())) { const b = world.block(bx, bz); drawn(b); takeIn(b); n++; wantN--; continue; }
        wantX[w] = bx; wantZ[w++] = bz;
      }
      if (help) for (let i = 0; i < wantN && maker.asked.length < 8; i++) if (!listed(maker.asked, wantX[i], wantZ[i])) maker.ask(world.seed, wantX[i], wantZ[i]);
      // their ground, once they are near enough for the wrapped window to hold them
      let pale = 0;
      for (let i = 0; i < activeN; i++) {
        const b = active[i]; if (painted[slot(b)] === b || edgeDistance(b.bx, b.bz, x, z) > SHOWN) continue;
        if (n && over()) { pale++; continue; }
        if (!b.masks && help) { pale++; if (maker.asked.length < 8 && !listed(maker.asked, b.bx, b.bz)) maker.ask(world.seed, b.bx, b.bz); continue; }
        // (paint reaches over a block's border, so its neighbours come first: here one by one, as time allows)
        if (!b.masks && limit < 1e3) { let all = true; for (let k = 0; k < 9 && all; k++) { const nx = b.bx + k % 3 - 1, nz = b.bz + (k / 3 | 0) - 1; if (world.has(nx, nz)) continue; if (n && over()) all = false; else { world.block(nx, nz); n++; } } if (!all || over()) { pale++; continue; } }
        paint(b); n++;
      }
      // and the light of their lamps
      if (fine) for (let i = 0; i < activeN; i++) {
        const b = active[i]; if (lit[slot(b)] === b || edgeDistance(b.bx, b.bz, x, z) > SHOWN) continue;
        if (n && over()) { pale++; continue; }
        if (!b.glow && help) { pale++; if (maker.relit.length < 8 && !listed(maker.relit, b.bx, b.bz)) maker.relight(world.seed, b.bx, b.bz); continue; }
        shine(b); n++;
      }
      stats.waiting = wantN + pale;
      const ms = performance.now() - t0; stats.makeMs = ms; if (limit < 1e3) stats.worstMake = Math.max(stats.worstMake, ms);
    }

    /* ---------- the view and the sun, learnt from the last frame drawn ---------- */
    let lens = 1.12;                                  // radians from the middle of the picture to its corner
    function meetLens(camera) {
      if (!camera || !camera.isPerspectiveCamera) return; const e = camera.projectionMatrix.elements, a = Math.atan(Math.sqrt(1 / (e[0] * e[0]) + 1 / (e[5] * e[5])));
      if (a > lens) { if (a > last.angle - .02) dirty = true; lens = a; } else lens += (a - lens) * .02;   // (several cameras may look: the widest counts, and fades)
    }
    const sun = { rx: 1, ry: 0, rz: 0, ux: 0, uy: 0, uz: 1, cx: 0, cy: 0, hw: 64, hh: 64, reach: 90 }, sunWas = { rx: 0, ux: 0, uz: 0, cx: 0, cy: 0 };
    let sunKnown = false;
    function meetSun(camera) {
      if (!camera || !camera.isOrthographicCamera) return; const e = camera.matrixWorld.elements;
      sun.rx = e[0]; sun.ry = e[1]; sun.rz = e[2]; sun.ux = e[4]; sun.uy = e[5]; sun.uz = e[6]; sun.hw = (camera.right - camera.left) / 2; sun.hh = (camera.top - camera.bottom) / 2;
      const x = e[12] - origin.x - eyeU.value.x, y = e[13] - eyeU.value.y, z = e[14] - origin.z - eyeU.value.z;
      sun.cx = x * sun.rx + y * sun.ry + z * sun.rz + (camera.right + camera.left) / 2; sun.cy = x * sun.ux + y * sun.uy + z * sun.uz + (camera.top + camera.bottom) / 2;
      // how far off on the ground (and up to a tree's height over it) the box still reaches
      const flat = Math.max(.15, Math.sqrt(sun.ux * sun.ux + sun.uz * sun.uz)); sun.reach = Math.sqrt(sun.hw * sun.hw + ((sun.hh + 14 * Math.abs(sun.uy)) / flat) ** 2) + Math.sqrt(sun.cx * sun.cx + sun.cy * sun.cy) * .2;
      sunKnown = true;
      if (Math.abs(sun.cx - sunWas.cx) + Math.abs(sun.cy - sunWas.cy) > 3 || Math.abs(sun.rx - sunWas.rx) + Math.abs(sun.ux - sunWas.ux) + Math.abs(sun.uz - sunWas.uz) > .03) dirty = true;
    }

    /* ---------- the list, made anew ---------- */
    const see = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: -1, angle: 1 }, from = { x: 1e9, y: 0, z: 0, n: -1, world: null }; let quick = false;   // (from: where the walls were looked at last)
    // How far the eye is from there, squared. FAR: too far for the list, or the walls, of that place.
    const off = p => (see.x - p.x) ** 2 + (see.y - p.y) ** 2 + (see.z - p.z) ** 2, FAR = STEP * STEP * .9; let soon = false;      // (soon: the walls are looked at, the list is due)
    // What the next list needs to know of the place, not of where one looks: the walls round it.
    function lookOut() {
      for (let i = 0; i < activeN; i++) if (!active[i].screens) active[i].screens = P.screens(active[i]);
      list.skyline(active, activeN, see.x, see.y, see.z); from.x = see.x; from.y = see.y; from.z = see.z; from.n = activeN; from.world = world;
    }
    function refill() {
      const t0 = performance.now(), ox = origin.x, oz = origin.z;
      if (towersOf !== world) {
        // the towers and the Crown, in squares of a kilometre
        towersOf = world; towers.length = 0; const squares = new Map();
        for (const f of world.fixed) { if (!f.part.macro || !batches.has(f.part)) continue; const i = Math.floor(f.x / 1024), j = Math.floor(f.z / 1024), k = i * 4096 + j; let s = squares.get(k); if (!s) squares.set(k, s = { x0: i * 1024, z0: j * 1024, by: new Map() }); const id = batches.get(f.part).id; if (!s.by.has(id)) s.by.set(id, []); s.by.get(id).push(f.x - s.x0, f.y, f.z - s.z0, f.s, f.yaw, f.tx, f.tz, f.seed); }
        for (const s of squares.values()) towers.push(pack(s.x0, s.z0, 1024, [...s.by].map(([kind, data]) => ({ kind, data }))));
      }
      let n = 0; for (let i = 0; i < activeN; i++) { const b = active[i]; packs[n++] = drawn(b); if (b.doors.length || b.tied.length) packs[n++] = lively(b); } for (let i = 0; i < towers.length; i++) packs[n++] = towers[i];
      if (movers.length) packs[n++] = moverPack || (moverPack = pack(movers[0].x - 512, movers[0].z - 512, 1024, movers.map(m => ({ kind: batches.get(P.PARTS.get(m.part)).id, data: [m.x - movers[0].x + 512, m.y || 0, m.z - movers[0].z + 512, m.s || 1, m.yaw || 0, m.tx || 0, m.tz || 0, 0] }))));
      see.angle = Math.min(1.55, lens + LOOSE); last.angle = lens + LOOSE - TURN;
      if (!sunKnown) { sun.hw = sun.hh = tier.near; sun.reach = tier.near * 1.42; }
      sunWas.cx = sun.cx; sunWas.cy = sun.cy; sunWas.rx = sun.rx; sunWas.ux = sun.ux; sunWas.uz = sun.uz;
      // (blocks that arrive one by one only add walls: they are looked at once the last has come, or at the next step)
      // (nor do they change when one only turns: what was seen from less than a STEP away still holds)
      if (P.screens && (off(from) > FAR || from.n !== activeN && !stats.waiting || from.world !== world)) lookOut();
      let count = list.make(packs, n, see, tier.shadows ? sun : null, ox, oz); write(count);
      // too many triangles (a forest from above): shapes give way sooner, little by little, or at once if it is far too many
      for (let i = 0; i < 4; i++) {
        const all = stats.triangles + stats.shadowTriangles; if (all < tier.most * .75) { list.ease = Math.min(1, list.ease * 1.03); break; }
        if (all <= tier.most || list.ease <= .3) break;
        list.ease = Math.max(.3, list.ease * Math.max(.7, Math.sqrt(tier.most / all) * .98)); if (all < tier.most * 1.2) break;
        count = list.make(packs, n, see, tier.shadows ? sun : null, ox, oz); write(count);
      }
      stats.ease = list.ease; if (lamps && (dirty || (see.x - lampsAt.x) ** 2 + (see.z - lampsAt.z) ** 2 > FAR)) lightLamps(see.x, see.z, ox, oz);
      dirty = soon = false; last.x = see.x; last.y = see.y; last.z = see.z; last.fx = see.fx; last.fy = see.fy; last.fz = see.fz;
      stats.blocks = activeN; stats.instances = count; stats.clipped = list.clipped; stats.hidden = list.hidden; stats.refillMs = performance.now() - t0; stats.refills++;
    }
    // Each object's two lists of draws: what is seen, what casts. On WebGPU a draw's things begin where the last one's end: so
    // each object has its own copy of what it draws, in its own order, first what is seen, then what casts (a draw of a triangle
    // of no size steps over the first part when the shadows are drawn).
    // And most kinds in a street are there once: a bus stop, a chemist's. Those of few triangles (tiers: `ones`, how many) are
    // drawn together: their corners are laid one after the other in the spare end of the list of corners, and each finds its
    // place in the table `alone` by the number of its shape.
    function copy(to, at, from, n) { const a = list.out; for (let i = at * THING, o = from * THING, e = i + n * THING; i < e; i++, o++) to[i] = a[o]; return at + n; }
    const gather = { from: 0, end: 0 };
    // Puts the shape p, whose thing is the from-th of the list, with those drawn together. false: no room, or its place is another's.
    function join1(p, from) {
      if (p.count > tier.ones * 3 || gather.end + p.count > aloneAt + ONES || holder[p.id] >= 0 && holder[p.id] !== from) return false;
      if (holder[p.id] < 0) { holder[p.id] = from; copy(alone.image.data, p.id, from, 1); }
      joined.index.array.copyWithin(gather.end, p.start, p.start + p.count); gather.end += p.count; return true;
    }
    function together(to, l, at, n) {                // the one draw of all of them, if there are any
      if (gather.end === gather.from) return at; const o = at * THING; to.fill(0, o, o + THING); to[o + 3] = -1;
      l.starts[n] = gather.from; l.counts[n] = gather.end - gather.from; l.many[n] = 1; gather.from = gather.end; return at + 1;
    }
    // What an object draws, the nearest first, so that what they hide is never painted. Houses of one kind that stand near are
    // drawn one by one (WebGPU; not on the lowest quality, where the draws cost what the pixels save): the one across the street must not come before what stands in front of the other.
    // CLOSE: metres off; WIDE: half their width; SINGLES: how many draws more an object may make of them.
    // Last time's order (`order`) is nearly right, so each finds its place in a step or two; what is not seen waits at the end.
    const CLOSE = 20, WIDE = 3, SINGLES = 24;
    function put(turn, k, p, from, n, d, lead) {
      const t = turn[k]; let j = k; for (; j > 0 && turn[j - 1].d > d; j--) turn[j] = turn[j - 1];
      turn[j] = t; t.p = p; t.from = from; t.n = n; t.d = d; t.lead = lead;
    }
    function inTurns(m, singly) {                    // how many draws there are in m.turns
      if (!m.turns) { const n = m.pieces.length; m.turns = Array.from({ length: n + SINGLES }, () => ({ p: null, from: 0, n: 0, d: 0, lead: false })); m.order = m.pieces.slice(); m.spare = new Array(n); }
      const { n0, n1, n2, start, close, away, flip } = list, turn = m.turns, was = m.order, next = m.spare; let k = 0, o = 0, spare = SINGLES;
      for (let q = 0; q < was.length; q++) {
        const p = was[q], g = p.level, n = n0[g] + n1[g]; if (n === 0) continue; const from = start[g] + (flip[g] === 1 ? n2[g] : 0);
        if (singly && n > 1 && n <= spare + 1 && p.wide > WIDE && close[g] < CLOSE) { spare -= n - 1; for (let i = from; i < from + n; i++) put(turn, k++, p, i, 1, away[i], i === from); } else put(turn, k++, p, from, n, close[g], true);
      }
      for (let i = 0; i < k; i++) if (turn[i].lead) next[o++] = turn[i].p;
      for (let q = 0; q < was.length; q++) { const p = was[q], g = p.level; if (n0[g] + n1[g] === 0) next[o++] = p; }
      m.order = next; m.spare = was; return k;
    }
    function write(count) {
      const { n0, n1, n2, start } = list, unit = webgpu ? 1 : joined.index.array.BYTES_PER_ELEMENT, T = webgpu ? null : things.image.data, nil = aloneAt - 3, ones = webgpu && alone !== null, singly = webgpu && !tier.bare; let draws = 0, tris = 0, cd = 0, ct = 0;
      if (ones) { gather.from = gather.end = aloneAt; holder.fill(-1); }
      for (let k = 0; k < meshes.length; k++) {
        const m = meshes[k], s = m.seen, c = m.cast, cs = m.casts, F = list.flip, to = webgpu ? m.things.array : null; let a = 0, b = 0, at = 0, cb = 0, one = -1;
        const many = m.many = inTurns(m, singly), turn = m.turns;
        for (let i = 0; i < many; i++) {
          const { p, from, n: seen, d } = turn[i]; tris += seen * p.count;
          if (ones && seen === 1 && !(singly && d < CLOSE && p.wide > WIDE) && join1(p, from)) continue;
          if (webgpu) at = copy(to, at, from, seen); else T[(s.table + a) * 4] = from;
          s.starts[a] = p.start * unit; s.counts[a] = p.count; s.many[a++] = seen; draws++;
        }
        if (ones && gather.end > gather.from) { at = together(to, s, at, a++); draws++; }
        const first = at;
        if (tier.shadows) for (let i = 0; i < cs.length; i++) {
          const p = cs[i], g = p.level, cast = n1[g] + n2[g]; if (cast === 0) continue; ct += cast * p.count;
          const from = start[g] + (F[g] === 1 ? 0 : n0[g]); if (ones && cast === 1 && join1(p, from)) continue;
          if (webgpu) { if (b === 0 && first > 0) { c.starts[0] = nil; c.counts[0] = 3; c.many[b++] = first; } at = copy(to, at, from, cast); }
          if ((webgpu || from === cb) && p.start === one) { c.many[b - 1] += cast; cb = from + cast; continue; }      // (the same shape goes on)
          if (!webgpu) T[(c.table + b) * 4] = from;
          c.starts[b] = p.start * unit; c.counts[b] = p.count; c.many[b++] = cast; cd++; cb = from + cast; one = p.start;
        }
        if (ones && gather.end > gather.from) { if (b === 0 && first > 0) { c.starts[0] = nil; c.counts[0] = 3; c.many[b++] = first; } at = together(to, c, at, b++); cd++; }
        s.n = a; c.n = b; m.draw(s); if (webgpu && at > 0) send(m.things, at * THING);
      }
      layDown(unit, T);
      if (ones) { const x = joined.index; x.updateRanges.length = 0; if (gather.end > aloneAt) { x.addUpdateRange(aloneAt, gather.end - aloneAt); x.needsUpdate = true; stats.bytes += (gather.end - aloneAt) * 4; } alone.needsUpdate = true; stats.bytes += alone.image.data.byteLength; }
      for (const bt of kinds) for (let l = 0; l < bt.lods.length; l++) { const g = bt.first + l; bt.lods[l].n = n0[g] + n1[g]; }
      if (!webgpu) { things.needsUpdate = true; stats.bytes += things.image.data.byteLength; }
      stats.draws = draws; stats.triangles = Math.round(tris / 3); stats.shadowDraws = cd; stats.shadowTriangles = Math.round(ct / 3); stats.objects = meshes.length + 1;
    }
    // Before anything is painted, what is big and near says how far away it is (`first`: no colours, no light, one short
    // shader). Whatever lies behind it, the ground, the sky, a monster or the far side of the same house, then costs nothing.
    // Only what can hide a good part of the picture is worth its corners twice over. AHEAD: metres off; BROAD: half its width; FIRSTS: how many things.
    const AHEAD = 25, BROAD = 1, FIRSTS = 96;
    function layDown(unit, T) {
      const s = first.seen, to = webgpu ? first.things.array : null; let a = 0, at = 0, left = tier.most * 3 / 4;
      for (let k = 0; k < meshes.length; k++) {
        const m = meshes[k], turn = m.turns; if (m.wears[1] === 2) continue;
        for (let i = 0; i < m.many; i++) {
          const { p, from, n } = turn[i]; if (p.wide <= BROAD) continue; let next = -1;
          for (let j = from; j < from + n; j++) {
            if (list.away[j] > AHEAD || at === FIRSTS || left < p.count) continue; left -= p.count;
            if (webgpu) copy(to, at, j, 1); at++; if (j === next) { s.many[a - 1]++; next++; continue; }
            if (webgpu && next >= 0) { s.many[a - 1]++; continue; }                // (they lie one after the other in its own list, whatever stands between them in the common one)
            if (!webgpu) T[(s.table + a) * 4] = j;
            s.starts[a] = p.start * unit; s.counts[a] = p.count; s.many[a++] = 1; next = j + 1;
          }
        }
      }
      s.n = a; first.draw(s); stats.first = at; stats.firstTriangles = Math.round((tier.most * 3 / 4 - left) / 3); if (webgpu && at > 0) send(first.things, at * THING);
    }
    let moved = true;
    // The local origin: the 1024 m window's corner nearest the survivor. Everything is measured from it.
    function rebase(x, z) {
      x = Math.round(x / WINDOW) * WINDOW; z = Math.round(z / WINDOW) * WINDOW;
      // (half a window and a bit before it moves back, so that a survivor pacing on the line does not move it to and fro)
      if (!moved && Math.abs(see.x - origin.x) < WINDOW * .55 && Math.abs(see.z - origin.z) < WINDOW * .55) return;
      if (x === origin.x && z === origin.z && !moved) return;
      origin.set(x, 0, z); moved = false; dirty = true;
      for (const c of group.children) if (!c.matrixAutoUpdate) { c.position.set(x, 0, z); c.updateMatrix(); c.matrixWorldNeedsUpdate = true; }
    }
    function look(eye, forward) {
      const l = Math.sqrt(forward.x * forward.x + forward.y * forward.y + forward.z * forward.z);
      if (l > .001) { see.fx = forward.x / l; see.fy = (forward.y || 0) / l; see.fz = forward.z / l; }
      see.x = eye.x; see.y = eye.y; see.z = eye.z; rebase(eye.x, eye.z); eyeU.value.set(eye.x - origin.x, eye.y, eye.z - origin.z);
    }
    function replan() {
      const h = Math.sqrt(see.fx * see.fx + see.fz * see.fz) || 1, bx = Math.floor(see.x / 32), bz = Math.floor(see.z / 32);
      if (bx !== at.bx || bz !== at.bz) { at.bx = bx; at.bz = bz; plan(see.x, see.z, see.fx / h, see.fz / h); return true; }
      return false;
    }
    function update(eye, forward, dt) {
      if (!world || !loaded) return;
      stats.bytes = 0; look(eye, forward);
      if (fresh) { fill(eye, forward); return; }     // the level's start, nothing drawn yet: everything at once
      hear(); const planned = replan();
      if (planned && activeN < 4) { fill(eye, forward); return; }   // a jump: nothing of the place is there yet (prepare() makes this cheap)
      if (planned || wantN || stats.waiting || dirty || maker && maker.inbox.length) make(BUDGET, see.x, see.z);
      stats.missing = 1e9; for (let i = 0; i < wantN; i++) stats.missing = Math.min(stats.missing, edgeDistance(wantX[i], wantZ[i], see.x, see.z));
      const gone = P.screens ? Math.max(off(last), off(from)) : off(last);
      if (soon || dirty || gone > FAR || see.fx * last.fx + see.fy * last.fy + see.fz * last.fz < COS_TURN) refill();
      // In a town the walls take as long to look at as the list to make: so they come first, and the list with the next picture.
      else if (P.screens && gone > SOON * SOON) { lookOut(); if (lamps) lightLamps(see.x, see.z, origin.x, origin.z); soon = true; }
    }
    const COS_TURN = Math.cos(TURN);
    function fill(eye, forward) {
      if (!world || !loaded) return;
      look(eye, forward); hear(); at.bx = 1e9; replan(); make(1e9, see.x, see.z);
      if (bulk) { bulk = false; maskA.needsUpdate = maskB.needsUpdate = true; if (fine) lightA.needsUpdate = lightB.needsUpdate = true; }
      fresh = false; stats.missing = 1e9; if (list) list.ease = 1; refill();
      // (the first rounds of it are ten times as slow, until the browser has compiled them: they are over before anybody plays)
      if (P.screens && list && !quick) { quick = true; for (let i = 0; i < 6; i++) { from.x = 1e9; refill(); } }
    }
    // Everything round (x, z) made in the worker, for a jump or a level's start. Resolves when a fill() there would cost next to nothing.
    async function prepare(x, z) {
      if (!world || !maker) return; const w = world, seed = w.seed, ahead = tier.view + 70, n = Math.ceil(ahead / BLOCK), bx0 = Math.floor(x / BLOCK), bz0 = Math.floor(z / BLOCK), need = [], t0 = performance.now();
      while (!maker.ready && !maker.dead && performance.now() - t0 < 8000) await breathe();
      if (!maker.ready) return;
      for (let bx = bx0 - n; bx <= bx0 + n; bx++) for (let bz = bz0 - n; bz <= bz0 + n; bz++) if (edgeDistance(bx, bz, x, z) <= ahead && !(w.has(bx, bz) && w.block(bx, bz).masks && (!fine || w.block(bx, bz).glow))) need.push([bx, bz]);
      hear(); need.sort((a, b) => edgeDistance(a[0], a[1], x, z) - edgeDistance(b[0], b[1], x, z));
      for (const [bx, bz] of need) maker.ask(seed, bx, bz);
      while (world === w && !maker.dead && maker.asked.length && performance.now() - t0 < 15000) {
        await breathe(); const t = performance.now();
        while (maker.inbox.length && performance.now() - t < 4 && world === w) { const b = receive(maker.inbox.shift()); if (b && loaded) drawn(b); }
      }
    }
    // Every pipeline this module will ever need belongs to one of its six objects or the lamps, in the colour or the shadow
    // pass, and these are never hidden: one frame drawn the way the game draws it builds them all, and none is built later.
    // This does it ahead of time. draw: how the game draws a frame, where it does not go straight to the canvas (() => fx.render());
    // compile its pass beforehand if the page must not stop meanwhile, as is done here for the canvas.
    async function warm(camera, draw) {
      if (!loaded || !camera) return;
      if (!draw && typeof renderer.compileAsync === 'function') await renderer.compileAsync(scene, camera);
      if (draw) draw(); else renderer.render(scene, camera);
    }
    function use(w) {
      world = w; active = []; activeN = 0; spare = []; wantN = 0; seat.fill(null); painted.fill(null); lit.fill(null); heard = 0; bulk = fresh = moved = dirty = true; at.bx = at.bz = 1e9; towersOf = null; stats.worstMake = stats.painted = 0; stats.waiting = 0; if (maker) maker.drop();
    }
    function setQuality(q) {
      if (q === quality || !TIER[q]) return;
      quality = q; tier = TIER[q]; version++; for (const bt of kinds) reach(bt); if (list) list.tune(); for (const m of meshes) m.castShadow = tier.shadows && m.casts.length > 0;
      at.bx = 1e9; dirty = true;
      if (loaded && wardrobe && wardrobe() !== mats) { mats = wardrobe(); for (const m of meshes) m.material = mats[m.wears[0]][m.wears[1]]; }
      if (lean && loaded && q !== 'low') { loading = null; load(); }   // the finer shapes and pictures come after, and take the coarse ones' place
    }
    // Things of the kit that something else moves (the gate's leaves): [{ part, x, z, y, yaw, s }], all within 500 m of the
    // first. Call it again when one has moved: it costs what a refill costs, a fifth of a millisecond.
    function move(list) { movers = list || []; moverPack = null; dirty = true; }
    // The browser dropped the graphics card and the game has another renderer. The masks' and the lamps' windows were filled
    // whole only once and then changed on the card alone (lay()), so everything round the survivor is laid once more; and
    // what was made for the one kind of card is no use to the other.
    const done = P.anew(async r => {
      renderer = r; if (loading) await loading; if (!loaded || gone) return; teach();
      if (webgpu !== (r.backend.isWebGPUBackend === true)) { loading = null; await load(); }
      const laid = !fresh; if (world && loaded) use(world); if (world && loaded && laid) fill({ x: see.x, y: see.y, z: see.z }, { x: see.fx, y: see.fy, z: see.fz });
    });
    // The level is left: every buffer and picture of the world goes, and the worker with it.
    let gone = false;
    function free() {
      gone = true; done(); if (maker && !maker.dead) maker.end(); world = null; if (loading && !loaded) return;
      for (const m of [...meshes, first, lamps && lamps.mesh]) if (m) { group.remove(m); m.geometry.dispose(); m.material.dispose(); }
      for (const m of made) m.dispose();
      for (const t of [...pictures, maskA, maskB, ...patch, lightA, lightB, ...(spot || []), things && things.isTexture ? things : null, alone]) if (t) t.dispose();
      if (field) { group.remove(field); field.dispose(); } if (group.parent) group.parent.remove(group);
      meshes = []; pictures = []; first = lamps = joined = list = null; kinds.length = 0; batches.clear(); shapes.clear(); active = []; activeN = 0; seat.fill(null); painted.fill(null); lit.fill(null); loaded = false;
    }
    function memory() {
      const mb = v => +(v / 1048576).toFixed(1), tex = t => t.image.width * t.image.height * (t.image.depth || 1) * (t.format === THREE.RGFormat ? 2 : 4) * (t.generateMipmaps ? 4 / 3 : 1); let shapesB = 0;
      if (joined) { for (const k in joined.attributes) shapesB += joined.attributes[k].array.byteLength; shapesB += joined.index.array.byteLength; }
      return { surfaces: mb(pictures.reduce((n, t) => n + tex(t), 0)), masks: mb(tex(maskA) + tex(maskB)), light: mb(fine ? tex(lightA) + tex(lightB) : 0), shapes: mb(shapesB), things: mb(!list ? 0 : webgpu ? meshes.reduce((n, m) => n + m.things.array.byteLength, 0) : list.room * 32), triangles: joined ? joined.index.count / 3 - 1 : 0 };
    }
    return {
      group, load, use, update, setQuality, night, stats, eye: eyeU, origin, thin: THIN, wrap, prepare, fill, warm, move, memory, free,
      masks: { a: maskA, b: maskB, size: WINDOW }, light: fine ? { a: lightA, b: lightB, size: WINDOW } : null, lamps: field,
      materials: () => mats, batches, get loaded() { return loaded; }, get active() { return active; }, get quality() { return quality; }, get tier() { return tier; }, precise, sober, bare, spread, blades, thrift,
      // the sun's shadow box, as { right, left, top, bottom } half sides: what it holds is what casts
      get sun() { return sun; }
    };
  }
  const setOf = n => n.includes('/') ? n : 'plain/' + n;                // (a surface by its bare name is one of the plain's)
  // The files of a world only fetched, one after another behind everything else, for the level that comes next: they are
  // then on the machine, and nothing of them is in memory. more: other files the level wants, from the page's own folder.
  async function ahead(P, quality, more = []) {
    const root = new URL('../', SCRIPT || location.href), T = tiersOf(P)[quality] || TIERS.high, get = async f => { const r = await fetch(stamped(new URL(f, root).href), { priority: 'low' }); return r.ok ? r : null; };
    try {
      const kit = await get(`models/${P.id}/kit.json`), info = kit && await kit.json(), sets = info ? [...info.layers.tile.map(n => [setOf(n), T.tile]), ...info.layers.atlas.map(n => [setOf(n), T.atlas])] : [];
      for (const f of [`models/${P.id}/${quality === 'low' && info?.lo ? 'kit_lo' : 'kit'}.glb`, ...sets.flatMap(([n, size]) => [`textures/${n}/c-${size}.webp`, `textures/${n}/n-${size}.webp`]), ...more]) await (await get(f))?.arrayBuffer();
    } catch (e) { /* the level asks again itself */ }
  }
  Plain.tool(P => ({ ahead: (quality, more) => ahead(P, quality, more), stream: env => typeof env === 'number' ? P.dice(env) : stream(P, env), TIERS: tiersOf(P), lister, outside, packer }));
  return Plain;
});
