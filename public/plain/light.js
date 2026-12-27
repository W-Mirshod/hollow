// The Hollow: the light of every lamp of a world, on the ground, on walls, on the dead and on the gun in one's hands.
//
// Hundreds of lamps burn in a night town and none of them is a light of the engine's: that would cost every pixel every
// lamp. The worker that makes a block works out, for each half metre of its ground, how much lamplight arrives there and
// from where, past whatever stands in the way: walls, doors, columns. That picture travels with the survivor like the
// ground's own masks, and one single light (LampField) reads it: whatever has a lit material is lit by the lamps round it,
// for the price of two texture reads and one light.
//
//   P.bake(world, block, fine) -> { a, b, fine }   in the worker; fine: texels a metre
//   P.lightAt(world, x, z) -> 0.. (1: as bright as two metres under a lamp)   for the rules: does it stand in the light?
//   P.lampField(env, { a, b, size, live }) -> the light, to be put into the scene (stream.js does)
//
// a: the light, as the square root of a quarter of it, and the height of the lamp it comes from (16 m at 1).
// b: how far off that lamp is, east and south (24 m at either end, finer near by), the height of a roof overhead (16 m at
//    1, 0: open sky), and how much of the light is `live` (lamps that beat or flicker together: env.live).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const BLOCK = Plain.BLOCK, SOLID = 9, RAYS = 256, TURN = Math.PI * 2, FULL = 4, TALL = 16, FAR = 24;
  // 0..3, as the lamps of parts.js have always been called: candle, blood, moon, rot.
  const COLORS = [[1, .52, .16], [1, .1, .04], [.62, .8, 1], [.45, 1, .55]];
  const colorOf = c => Array.isArray(c) ? c : COLORS[c] || COLORS[0];
  const reachOf = l => l.reach || 7 + 3 * Math.min(2, l.size || 1);

  const wall = new Float32Array(RAYS), low0 = new Float32Array(RAYS), low1 = new Float32Array(RAYS), sums = new Map();
  const CX = Float32Array.from({ length: RAYS }, (_, i) => Math.cos(i / RAYS * TURN)), CZ = Float32Array.from({ length: RAYS }, (_, i) => Math.sin(i / RAYS * TURN));

  // What a lamp at (lx, ly, lz) cannot see past, for each of RAYS directions: walls as high as it stands (`wall`: metres to
  // the first), and lower things, whose shadow ends again (from low0 to low1).
  function shade(blocks, lx, ly, lz, reach) {
    wall.fill(1e9); low0.fill(1e9); low1.fill(0);
    for (const b of blocks) {
      const s = b.solids, x0 = b.x0 - lx, z0 = b.z0 - lz;
      for (let o = 0; o < s.length; o += SOLID) {
        if (s[o + 7] > 1.2 || s[o + 8] < .4) continue;
        const x = x0 + s[o], z = z0 + s[o + 1], r = s[o + 2], hx = s[o + 3], hz = s[o + 4], far = r > 0 ? r : Math.sqrt(hx * hx + hz * hz), d = Math.sqrt(x * x + z * z);
        if (d - far > reach) continue;
        const c = s[o + 5], n = s[o + 6], u = -x * c + z * n, v = -x * n - z * c;    // the lamp, as the box sees it
        if (r > 0 ? d < r + .05 || r < .3 && d < .8 : Math.abs(u) < hx + .02 && Math.abs(v) < hz + .02) continue;   // the lamp's own post
        const wide = d <= far ? Math.PI : Math.asin(far / d), mid = Math.atan2(z, x), i0 = Math.ceil((mid - wide) / TURN * RAYS), i1 = Math.floor((mid + wide) / TURN * RAYS), top = s[o + 8], high = top >= ly - .25;
        for (let i = i0; i <= i1; i++) {
          const k = i & RAYS - 1, dx = CX[k], dz = CZ[k]; let near, away;
          if (r > 0) { const t = x * dx + z * dz, q = r * r - (d * d - t * t); if (q <= 0) continue; near = t - Math.sqrt(q); away = t + Math.sqrt(q); }
          else {
            const p = dx * c - dz * n, w = dx * n + dz * c; let a0 = -1e9, a1 = 1e9;
            if (Math.abs(p) > 1e-6) { const e = (-hx - u) / p, f = (hx - u) / p; a0 = Math.min(e, f); a1 = Math.max(e, f); } else if (Math.abs(u) > hx) continue;
            if (Math.abs(w) > 1e-6) { const e = (-hz - v) / w, f = (hz - v) / w; a0 = Math.max(a0, Math.min(e, f)); a1 = Math.min(a1, Math.max(e, f)); } else if (Math.abs(v) > hz) continue;
            if (a1 <= a0) continue; near = a0; away = a1;
          }
          if (away <= 0) continue; if (near < 0) near = 0;
          if (high) { if (near < wall[k]) wall[k] = near; continue; }
          const end = Math.min(away * ly / Math.max(.05, ly - top), 1e3);
          if (near <= low1[k] && end >= low0[k]) { if (near < low0[k]) low0[k] = near; if (end > low1[k]) low1[k] = end; } else if (near < low0[k]) { low0[k] = near; low1[k] = end; }
        }
      }
    }
  }

  function bake(world, b, fine) {
    const N = BLOCK * fine, cells = N * N, key = fine; let S = sums.get(key); if (!S) sums.set(key, S = new Float32Array(cells * 8)); else S.fill(0);
    const A = new Uint8Array(cells * 4), B = new Uint8Array(cells * 4), blocks = []; world.round(b, 'doors', () => {}); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) blocks.push(world.block(b.bx + i, b.bz + j));
    const seen = new Set();
    world.round(b, 'lamps', l => {
      const k = world.strength(l), R = reachOf(l); if (k <= 0 || seen.has(l)) return; seen.add(l);
      const x = l.x - b.x0, z = l.z - b.z0; if (x < -R || z < -R || x > BLOCK + R || z > BLOCK + R) return;
      const c = colorOf(l.color), y = l.y, hh = (y - 1) * (y - 1) + .5, I = (l.power ?? 1) * k, lum = Math.max(c[0], c[1], c[2]), live = l.live === true ? 1 : +l.live || 0;
      shade(blocks, l.x, y, l.z, R);
      const i0 = Math.max(0, Math.floor((x - R) * fine)), i1 = Math.min(N - 1, Math.ceil((x + R) * fine)), j0 = Math.max(0, Math.floor((z - R) * fine)), j1 = Math.min(N - 1, Math.ceil((z + R) * fine)), R2 = R * R;
      for (let j = j0; j <= j1; j++) {
        const dz = (j + .5) / fine - z;
        for (let i = i0; i <= i1; i++) {
          const dx = (i + .5) / fine - x, d2 = dx * dx + dz * dz; if (d2 >= R2) continue;
          const d = Math.sqrt(d2), t = Math.atan2(dz, dx) / TURN * RAYS + RAYS, p = Math.floor(t), f = t - p, r0 = p & RAYS - 1, r1 = p + 1 & RAYS - 1;
          // (the two rays on either side, each lit or not: an edge half a metre soft and more, as a lantern's is)
          const s = (d < wall[r0] + .3 && (d < low0[r0] || d > low1[r0]) ? 1 - f : 0) + (d < wall[r1] + .3 && (d < low0[r1] || d > low1[r1]) ? f : 0); if (s === 0) continue;
          const q = d2 / R2, w = 1 - q * q, e = I * s * w * w / (d2 + hh), m = e * lum, o = (j * N + i) * 8;
          S[o] += c[0] * e; S[o + 1] += c[1] * e; S[o + 2] += c[2] * e; S[o + 3] += m; S[o + 4] -= dx * m; S[o + 5] -= dz * m; S[o + 6] += y * m; S[o + 7] += live * m;
        }
      }
    });
    for (let i = 0, o = 0, p = 0; i < cells; i++, o += 8, p += 4) {
      const m = S[o + 3]; if (m <= 0) { B[p] = B[p + 1] = 128; continue; }
      A[p] = Math.min(255, Math.sqrt(S[o] / FULL) * 255 + .5); A[p + 1] = Math.min(255, Math.sqrt(S[o + 1] / FULL) * 255 + .5); A[p + 2] = Math.min(255, Math.sqrt(S[o + 2] / FULL) * 255 + .5); A[p + 3] = Math.min(255, S[o + 6] / m / TALL * 255 + .5);
      const x = S[o + 4] / m / FAR, z = S[o + 5] / m / FAR; B[p] = 128 + Math.sign(x) * Math.sqrt(Math.abs(x)) * 127; B[p + 1] = 128 + Math.sign(z) * Math.sqrt(Math.abs(z)) * 127; B[p + 3] = S[o + 7] / m * 255;
    }
    // under a roof
    for (const n of blocks) for (let k = 0, r = n.roofs; k < r.length; k += 7) {
      const x = r[k] - b.x0, z = r[k + 1] - b.z0, hx = r[k + 2], hz = r[k + 3], c = r[k + 4], s = r[k + 5], e = Math.sqrt(hx * hx + hz * hz), top = Math.min(255, r[k + 6] / TALL * 255);
      for (let j = Math.max(0, Math.floor((z - e) * fine)), j1 = Math.min(N - 1, Math.ceil((z + e) * fine)); j <= j1; j++) for (let i = Math.max(0, Math.floor((x - e) * fine)), i1 = Math.min(N - 1, Math.ceil((x + e) * fine)); i <= i1; i++) {
        const dx = (i + .5) / fine - x, dz = (j + .5) / fine - z, p = (j * N + i) * 4 + 2; if (Math.abs(dx * c - dz * s) < hx && Math.abs(dx * s + dz * c) < hz && top > B[p]) B[p] = top;
      }
    }
    return { a: A, b: B, fine };
  }

  // How much lamplight falls on somebody standing at (x, z), walls and doors in between counted: a monster that fears the
  // light, a survivor who hides in the dark. About 1 two metres from a lamp of power 1.
  function lightAt(world, x, z) {
    let sum = 0; const b = world.at(x, z);
    world.round(b, 'lamps', l => {
      const R = reachOf(l), dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz; if (d2 >= R * R) return; const k = world.strength(l) * (l.power ?? 1); if (k <= 0) return;
      const d = Math.sqrt(d2), n = Math.ceil(d / .45); for (let i = 1; i < n - 1; i++) if (world.blocks(x + dx * i / n, Math.min(l.y - .1, 1.5), z + dz * i / n)) return;
      const q = d2 / (R * R), w = 1 - q * q; sum += 4 * k * w * w / (d2 + (l.y - 1) * (l.y - 1) + .5);
    });
    return sum;
  }

  /* ================================================================ the one light that reads it */
  function lampField(env, { a, b, size, live, cheap = false }) {
    const { THREE, TSL } = env, { texture, positionWorld, normalWorld, cameraViewMatrix, vec2, vec3, vec4, float, uniform, max, sign, mix } = TSL;
    const gain = uniform(9), dim = uniform(.72);     // gain: how strong lamplight is against the sun; dim: how much of the open sky's light a roof keeps out
    class LampLight extends THREE.Light { constructor() { super(0xffffff, 1); this.isLampField = true; this.type = 'LampField'; this.gain = gain; this.dim = dim; } }
    // The lamplight at a point p of a surface that looks along n: { l (metres to the lamp, in the world), light (its colour), open
    // (how much of the open sky's light a roof leaves it) }.
    // wink: how brightly what is `live` burns at p, from whoever has worked that out already: a function (how much of the light
    // is live) -> a node. For short lights the same in two parts: dye (its colour, three numbers), much (how strong, one).
    const at = (p, n, wink = null) => {
      const flat = vec2(n.x, n.z).mul(.42);            // (read a hand's breadth off the wall, on the side one looks at)
      const where = p.xz.add(flat).div(size), A = texture(a, where).level(0).toVar('lampA'), B = texture(b, where).level(0).toVar('lampB');     // (they have but one size, and may be read behind an If)
      const q = B.xy.mul(255 / 127).sub(128 / 127).toVar(), off = q.mul(q.abs()).mul(FAR).sub(flat).toVar(), h = A.w.mul(TALL).toVar();
      const l = vec3(off.x, h.sub(p.y), off.y).toVar(), flat2 = off.dot(off).toVar(), up = h.sub(1);
      // (what was baked is the light a metre up; higher and lower it is nearer or farther)
      const near = flat2.add(up.mul(up)).add(.5).div(flat2.add(l.y.mul(l.y)).add(.5)).min(3);
      let much = near.mul(gain).mul(FULL);
      if (live) much = much.mul(mix(float(1), wink ? wink(B.w) : live(p), B.w));
      const dye = A.xyz.mul(A.xyz);
      return { l, light: dye.mul(much), dye, much, open: float(1).sub(B.z.mul(TALL).sub(p.y).add(.15).mul(4).clamp(0, 1).mul(dim)) };
    };
    class LampNode extends THREE.AnalyticLightNode {
      static get type() { return 'LampFieldNode'; }
      setup(builder) {
        const n = normalWorld, { l, light, open } = at(positionWorld, n);
        builder.context.ambientOcclusion.mulAssign(open);
        const dir = l.normalize().toVar(), color = light.mul(this.colorNode).toVar('lampLight');
        if (cheap) { const face = max(0, n.dot(dir).mul(.7).add(.3)); builder.context.reflectedLight.directDiffuse.addAssign(color.mul(face).mul(TSL.diffuseColor.rgb).mul(1 / Math.PI)); return; }
        // some of it comes from all round: other lamps, and what the walls throw back
        builder.context.reflectedLight.directDiffuse.addAssign(color.mul(TSL.diffuseColor.rgb).mul(.25 / Math.PI));
        builder.lightsNode.setupDirectLight(builder, this, { lightDirection: cameraViewMatrix.mul(vec4(dir, 0)).xyz.normalize(), lightColor: color });
      }
    }
    if (LampLight.registerNode) LampLight.registerNode(LampNode); else env.renderer.library.addLight(LampNode, LampLight);
    const light = new LampLight(); light.name = 'lamps'; light.at = at; light.cheap = cheap; return light;
  }
  Plain.tool(P => ({ bake, lampField, lightAt, lampColor: colorOf, lampReach: reachOf }), true);
  return Plain;
});
