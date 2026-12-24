// The Hollow: how the dead find their way round walls. The ground a creature can stand on is drawn once a block, two cells a
// metre; round everybody who is hunted a field is spread over it, metres to go from every cell, and the whole horde reads
// the same field. A street full of them costs a street full of look-ups. A field that must be spread anew, because the
// hunted moved or a door did, is spread a little a frame while the old one still serves.
//
//   P.nav(world, { patient }) -> { steer(from, to, radius, out) -> { x, z, far }, sees(a, b, height), open(x, z, radius), settle(), reach }
//
// steer: where to walk next from `from` to come to `to` ({ x, z } both), a few metres ahead; far: metres still to go, round
// everything (Infinity: no way there within reach, and the point is then straight ahead). radius: the walker's own (up to
// .5: through a door; more: only where a big body fits). patient: a field to somewhere new is spread over the next frames too,
// and until it is there `out.wait` is true and the walker is told to stay where it is (without it: all at once, some five
// milliseconds). sees: nothing as high as `height` metres stands between two points.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const BLOCK = Plain.BLOCK, SOLID = 9, FINE = 2, W = BLOCK * FINE;             // FINE: cells a metre; W: cells a block
  const REACH = 42, HALF = REACH * FINE, N = HALF * 2 + 1;                       // metres a field reaches from the hunted, cells a side
  const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], COST = [5, 5, 5, 5, 7, 7, 7, 7], MOST = 60000, SLICE = .7;   // (tenths of a metre a step; milliseconds of spreading a frame)

  const STILL = [];                                  // (a world without doors keeps no list of those that moved)

  function nav(world, { patient = false } = {}) {
    /* ---------- where one can stand ---------- */
    // A block's cells: bit 1 no room for a man, bit 2 no room for something twice as wide. Kept on the block; where a door has
    // moved since, drawn again round that door.
    function cells(b) {
      const log = world.hinges || STILL, n = log.length; if (b.walk && b.walkAt === n) return b.walk;
      if (!b.walk) draw(b, b.walk = new Uint8Array(W * W), 0, 0, BLOCK, BLOCK);
      else for (let k = b.walkAt; k < n; k++) { const x = log[k].x - b.x0, z = log[k].z - b.z0; if (x > -5 && z > -5 && x < BLOCK + 5 && z < BLOCK + 5) draw(b, b.walk, x - 5, z - 5, x + 5, z + 5); }
      b.walkAt = n; return b.walk;
    }
    // The cells of a block between two corners, from the solids of the nine blocks round it.
    function draw(b, w, x0, z0, x1, z1) {
      const u0 = Math.max(0, Math.floor(x0 * FINE)), u1 = Math.min(W, Math.ceil(x1 * FINE)) - 1, v0 = Math.max(0, Math.floor(z0 * FINE)), v1 = Math.min(W, Math.ceil(z1 * FINE)) - 1; if (u1 < u0) return; x0 = u0 / FINE; x1 = (u1 + 1) / FINE; z0 = v0 / FINE; z1 = (v1 + 1) / FINE;
      for (let v = v0; v <= v1; v++) w.fill(0, v * W + u0, v * W + u1 + 1);
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        const n = i || j ? world.block(b.bx + i, b.bz + j) : b, s = n.solids, ox = i * BLOCK, oz = j * BLOCK;
        for (let o = 0; o < s.length; o += SOLID) {
          if (s[o + 7] > 1.7) continue; const x = ox + s[o], z = oz + s[o + 1], r = s[o + 2], hx = s[o + 3], hz = s[o + 4], c = s[o + 5], q = s[o + 6], ex = (r || Math.abs(hx * c) + Math.abs(hz * q)) + .8, ez = (r || Math.abs(hx * q) + Math.abs(hz * c)) + .8;
          if (x < x0 - ex || z < z0 - ez || x > x1 + ex || z > z1 + ez) continue;
          const i0 = Math.max(u0, Math.floor((x - ex) * FINE)), i1 = Math.min(u1, Math.floor((x + ex) * FINE)), j0 = Math.max(v0, Math.floor((z - ez) * FINE)), j1 = Math.min(v1, Math.floor((z + ez) * FINE));
          for (let v = j0; v <= j1; v++) for (let u = i0; u <= i1; u++) {
            const dx = (u + .5) / FINE - x, dz = (v + .5) / FINE - z; let d;       // (squared, for a box)
            if (r > 0) { d = Math.max(0, Math.sqrt(dx * dx + dz * dz) - r); d *= d; } else { const a = Math.max(0, Math.abs(dx * c - dz * q) - hx), f = Math.max(0, Math.abs(dx * q + dz * c) - hz); d = a * a + f * f; }
            if (d < .0676) w[v * W + u] = 3; else if (d < .5625) w[v * W + u] |= 2;
          }
        }
      }
    }
    const open = (x, z, radius = .4) => { const b = world.at(x, z); return (cells(b)[Math.floor((z - b.z0) * FINE) * W + Math.floor((x - b.x0) * FINE)] & (radius > .5 ? 2 : 1)) === 0; };

    /* ---------- the fields ---------- */
    // A field: a finished sheet that is read, and one that is being spread. Costs in tenths of a metre from the middle
    // outward: a queue of buckets, so no cell is ever sorted.
    const sheet = () => ({ to: new Uint16Array(N * N), ground: new Uint8Array(N * N), x: 0, z: 0, tx: 1e9, tz: 1e9, changes: -1, k: 0, left: 0, used: 0 });
    const heads = new Int32Array(64), next = new Int32Array(MOST), item = new Int32Array(MOST), fields = [];
    let busy = null, worked = 0, clock = 0;          // busy: the field whose new sheet is being spread (one at a time: they share the queue)
    function begin(f, x, z, changes) {
      const s = f.back, X = Math.floor(x * FINE) - HALF, Z = Math.floor(z * FINE) - HALF; s.x = X; s.z = Z; s.tx = x; s.tz = z; s.changes = changes; s.to.fill(65535); s.k = 0; busy = f;
      // the ground under the whole field, copied block by block
      for (let bz = Math.floor(Z / W); bz <= Math.floor((Z + N - 1) / W); bz++) for (let bx = Math.floor(X / W); bx <= Math.floor((X + N - 1) / W); bx++) {
        const w = cells(world.block(bx, bz)), x0 = Math.max(X, bx * W), x1 = Math.min(X + N, (bx + 1) * W), z0 = Math.max(Z, bz * W), z1 = Math.min(Z + N, (bz + 1) * W);
        for (let v = z0, G = s.ground; v < z1; v++) for (let p = (v - bz * W) * W + x0 - bx * W, q = (v - Z) * N + x0 - X, e = q + x1 - x0; q < e; p++, q++) G[q] = w[p];
      }
      heads.fill(-1); s.to[HALF * N + HALF] = 0; item[0] = HALF * N + HALF; next[0] = -1; heads[0] = 0; s.used = s.left = 1;
    }
    // Spreads the field in hand for so many milliseconds; when it is done it takes the old one's place.
    function work(ms) {
      const f = busy, s = f.back, to = s.to, g = s.ground, bit = f.bit, t0 = performance.now(); let { k, left, used } = s;
      for (; left > 0; k++) {
        const h = k & 63; if ((k & 3) === 0 && performance.now() - t0 > ms) { s.k = k; s.left = left; s.used = used; return false; }
        while (heads[h] >= 0) {
          const e = heads[h], c = item[e]; heads[h] = next[e]; left--; const cost = to[c]; if (cost >> 1 !== k) continue;    // (a better way was found since)
          const i = c % N, j = (c - i) / N;
          for (let d = 0; d < 8; d++) {
            const u = i + DX[d], v = j + DZ[d]; if (u < 0 || v < 0 || u >= N || v >= N) continue; const q = v * N + u, was = to[q], now = cost + COST[d]; if (now >= was) continue;
            // (whoever stands in a wall's shadow may still walk out of it, but nobody walks in; and nobody cuts a corner)
            if (g[q] & bit) { if (was === 65535) to[q] = 60000; continue; } if (d > 3 && (g[j * N + u] & bit || g[v * N + i] & bit) || used === MOST) continue;
            to[q] = now; const b = now >> 1 & 63; item[used] = q; next[used] = heads[b]; heads[b] = used++; left++;
          }
        }
      }
      f.back = f.front; f.front = s; busy = null; return true;
    }
    function field(to, bit) {
      const now = (world.hinges || STILL).length, off = f => { const s = f.front.tx === 1e9 ? f.back : f.front; return (s.tx - to.x) ** 2 + (s.tz - to.z) ** 2; }; let best = null; clock++;
      for (const f of fields) if (f.bit === bit && off(f) < 64 && (!best || off(f) < off(best))) best = f;
      if (!best) {
        if (fields.length < 8) fields.push(best = { bit, front: sheet(), back: sheet(), used: 0 }); else { best = fields.reduce((a, b) => b === busy || a !== busy && a.used < b.used ? a : b); best.bit = bit; }
        if (patient) { best.front.tx = 1e9; best.back.tx = to.x; best.back.tz = to.z; }
        else { while (busy) work(1e9); begin(best, to.x, to.z, now); work(1e9); }  // (somebody new is hunted: there is no old field to go by)
      }
      best.used = clock; const s = best.front; if (!busy && (s.changes !== now || s.tx === 1e9 || off(best) > .8)) begin(best, to.x, to.z, now);
      if (busy) { const t = performance.now(); if (t - worked > 7) { worked = t; work(SLICE); } }
      return best;
    }

    function steer(from, to, radius = .4, out = { x: 0, z: 0, far: 0 }) {
      const dx = to.x - from.x, dz = to.z - from.z, d = Math.sqrt(dx * dx + dz * dz);
      out.x = to.x; out.z = to.z; out.far = d; out.wait = false; if (d < 1.2) return out;
      const f = field(to, radius > .5 ? 2 : 1); if (f.front.tx === 1e9) { out.x = from.x; out.z = from.z; out.wait = true; return out; }
      const { front: s, bit } = f, T = s.to, G = s.ground; let i = Math.floor(from.x * FINE) - s.x, j = Math.floor(from.z * FINE) - s.z;
      if (i < 0 || j < 0 || i >= N || j >= N || T[j * N + i] === 65535) { out.far = Infinity; return out; }
      const way = () => { let best = T[j * N + i], at = -1; for (let q = 0; q < 8; q++) { const u = i + DX[q], v = j + DZ[q]; if (u < 0 || v < 0 || u >= N || v >= N) continue; const w = T[v * N + u]; if (w < best && !(q > 3 && (G[j * N + u] & bit || G[v * N + i] & bit))) { best = w; at = q; } } return at; };
      if (T[j * N + i] === 60000) { const at = way(); if (at < 0) { out.far = Infinity; return out; } i += DX[at]; j += DZ[at]; }   // (pressed against a wall)
      out.far = T[j * N + i] / 10; if (out.far < d * 1.02 + .5) return out;                            // (nothing in between: straight on)
      // a metre and a half down the field, so that the way bends softly
      for (let k = 0; k < 3; k++) { const at = way(); if (at < 0) break; i += DX[at]; j += DZ[at]; }
      out.x = (s.x + i + .5) / FINE; out.z = (s.z + j + .5) / FINE; return out;
    }

    /* ---------- the line of sight ---------- */
    function sees(a, b, height = 1.5) {
      const vx = b.x - a.x, vz = b.z - a.z, L = Math.sqrt(vx * vx + vz * vz); if (L < .3) return true; const ux = vx / L, uz = vz / L;
      const bx0 = Math.floor((Math.min(a.x, b.x) - 8) / BLOCK), bx1 = Math.floor((Math.max(a.x, b.x) + 8) / BLOCK), bz0 = Math.floor((Math.min(a.z, b.z) - 8) / BLOCK), bz1 = Math.floor((Math.max(a.z, b.z) + 8) / BLOCK);
      for (let bz = bz0; bz <= bz1; bz++) for (let bx = bx0; bx <= bx1; bx++) {
        const n = world.block(bx, bz), s = n.solids, px = a.x - n.x0, pz = a.z - n.z0;
        for (let o = 0; o < s.length; o += SOLID) {
          if (s[o + 7] > height || s[o + 8] < height) continue;
          const x = s[o] - px, z = s[o + 1] - pz, along = x * ux + z * uz, off = x * uz - z * ux, r = s[o + 2], e = r || Math.sqrt(s[o + 3] * s[o + 3] + s[o + 4] * s[o + 4]);
          if (off > e || off < -e || along < -e || along > L + e) continue;
          if (r > 0) { const h = Math.sqrt(r * r - off * off); if (along + h > .05 && along - h < L - .05) return false; continue; }
          const c = s[o + 5], q = s[o + 6], hx = s[o + 3], hz = s[o + 4], u = -x * c + z * q, v = -x * q - z * c, p = ux * c - uz * q, w = ux * q + uz * c; let t0 = .05, t1 = L - .05;
          if (Math.abs(p) > 1e-6) { const m = (-hx - u) / p, k = (hx - u) / p; t0 = Math.max(t0, Math.min(m, k)); t1 = Math.min(t1, Math.max(m, k)); } else if (Math.abs(u) > hx) continue;
          if (Math.abs(w) > 1e-6) { const m = (-hz - v) / w, k = (hz - v) / w; t0 = Math.max(t0, Math.min(m, k)); t1 = Math.min(t1, Math.max(m, k)); } else if (Math.abs(v) > hz) continue;
          if (t0 < t1) return false;
        }
      }
      return true;
    }
    // Finishes the field in hand, however long it takes (behind a loading screen, in a test).
    return { steer, sees, open, settle() { while (busy) work(1e9); }, reach: REACH };
  }
  Plain.tool(P => ({ nav }));
  return Plain;
});
