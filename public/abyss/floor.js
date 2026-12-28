// The Hollow: the ground of The Hollow Heart. One mesh for ten kilometres of cave rock, gravestones, clay, bone, hide, wax
// and standing blood; which lies where, the eight masks of the blocks say (map.js `channels`).
//
//   P.floor(env) -> { group, load(), use(world), update(eye, dt, night, state), setQuality(q), drain(x, z, r, k), free(), stats }
//   P.FLOOR      the mean colour of each surface, linear, by the names of the masks (and rock), for pictures made without it
//
//   - The nine surfaces (scripts/abyss/ground.mjs) are ordered by who lies on whom: wax over ash over bone over paving ...
//     over bare rock. A pixel ranks them by their share there and reads only the first two; the higher texel of the two
//     stands, so that a border runs along stones, plates and bones.
//   - No repeat shows: each surface is laid twice, once turned and larger, in broad blotches; slow stains, damp and the lie
//     of the ground go over all of it.
//   - `wet` darkens what is porous, then fills the hollows, and over about .7 the ground is a dark mirror: blood. It shows
//     the vault (vault.js `mirror`), the lamps' own light glances off it, and it shivers with every beat of the Heart.
//     Where it drew back it left rims.
//   - What it costs: 2 masks, 2 noise, 2 of the surface (colour; relief and roughness), 2 more in the seams between two, in a
//     branch: 8 texture reads at most; on the mirror the 2 of the vault instead, its bed has no second surface. Low: 2 masks,
//     1 noise, 2, and 1 in the seams: 6. The lamps' light (light.js) comes on top, as for everything.
//   - Everything is measured from a corner near the eye, moved in steps of 4 m and wrapped to the period of whatever
//     repeats (1024 m, 64 m), so that no shader sees a large number (public/plain/ground.js says more).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./map.js'));
  else factory(root.HollowAbyss);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const WINDOW = 1024, SMALL = 64, SNAP = 4;          // metres: the masks' period, the surfaces' period, the corner's step

  // As ground.mjs leaves them. (wet: what stands over .75.)
  P.FLOOR = Object.freeze({
    rock: [.045, .050, .052], flags: [.115, .108, .095], ash: [.021, .021, .021], bone: [.270, .238, .182], skin: [.085, .046, .042],
    silt: [.200, .185, .155], blood: [.021, .008, .007], wax: [.420, .345, .215], loam: [.028, .022, .017], wet: [.014, .006, .006]
  });
  // From what lies on top down to what lies under all. tile: metres a repeat (64 m must be a whole number of them; ground.mjs
  // SIZE); turned: metres a repeat of the second, larger laying, turned by a 3-4-5 triangle (12.8 m must be a whole number;
  // 0: paving, see `row`). bump: the relief's gain. rough: the range its roughness is spread over.
  // soaks: how much water darkens it. lift: how much lighter than its picture it is drawn: there is no torch, and one must
  // see where one treads.
  const LAYERS = [
    { id: 'wax', tile: 64 / 26, turned: 12.8 / 4, bump: 1.2, rough: [.02, .95], soaks: 0, lift: 0 },
    { id: 'blood', tile: 2, turned: 12.8 / 5, bump: 1.15, rough: [.02, .95], soaks: .1, lift: 0.2 },
    { id: 'ash', tile: 64 / 28, turned: 12.8 / 4, bump: 1.25, rough: [.2, 1], soaks: .8, lift: 1.1 },
    { id: 'bone', tile: 2, turned: 12.8 / 5, bump: 1.25, rough: [.1, 1], soaks: .7, lift: 0 },
    { id: 'flags', tile: 3.2, turned: 0, bump: 1.35, rough: [.02, 1], soaks: .6, lift: 0.42 },
    { id: 'skin', tile: 64 / 25, turned: 12.8 / 3, bump: 1.15, rough: [0, .95], soaks: .3, lift: 0.4 },
    { id: 'loam', tile: 2, turned: 12.8 / 5, bump: 1.15, rough: [.1, 1], soaks: .6, lift: 1.3 },
    { id: 'silt', tile: 64 / 24, turned: 12.8 / 4, bump: 1.25, rough: [.1, 1], soaks: 1, lift: 1 },
    { id: 'rock', tile: 64 / 22, turned: 12.8 / 3, bump: 1.3, rough: [0, 1], soaks: .35, lift: 0.6 }
  ], N = LAYERS.length, NTH = Object.fromEntries(LAYERS.map((l, i) => [l.id, i]));
  // reach: metres over which the masks hold (stream.js); size, fine: texels a side of the colour and of the relief.
  const TIERS = { high: { reach: 400, size: 1024, fine: 512, sharp: 4 }, medium: { reach: 340, size: 1024, fine: 512, sharp: 4 }, low: { reach: 262, size: 512, fine: 256, sharp: 2 } };

  P.floor = function floor(env) {
    const { THREE, TSL, scene, plain } = env;
    const { Fn, If, positionGeometry, cameraViewMatrix, vec2, vec3, vec4, float, int, mix, select, sin, step, smoothstep, clamp, floor, fract, abs, max, min, pow, sqrt, exp, dot, length, normalize, texture, varying, property, uniform, time, dFdx, dFdy } = TSL;
    const group = new THREE.Group(); group.name = 'abyss-floor'; scene.add(group);
    let quality = TIERS[env.quality] ? env.quality : 'high', loading = null, ready = false;

    /* ---------- what the shader knows ---------- */
    const corner = new THREE.Vector3(1e9, 0, 1e9);     // the local corner everything is measured from
    const U = {
      big: uniform(new THREE.Vector2()), small: uniform(new THREE.Vector2()), corner: uniform(new THREE.Vector2()),   // the corner in the 1024 m and 64 m windows, and in the world
      eye: uniform(new THREE.Vector3()), reach: uniform(400), beat: uniform(0),
      drain: uniform(new THREE.Vector4(0, 0, 1, 0)),                                  // where it ran dry: x, z from the corner, metres round, how much of it (0..1)
      zenith: uniform(new THREE.Color()), horizon: uniform(new THREE.Color())
    };
    const drained = { x: 0, z: 0, r: 1, k: 0 };
    const one = float(1), turn = v => vec2(v.x.mul(.6).sub(v.y.mul(.8)), v.x.mul(.8).add(v.y.mul(.6)));
    const grey = c => dot(c, vec3(.2126, .7152, .0722)), band = (v, at, wide) => { const d = v.sub(at).div(wide); return exp(d.mul(d).negate()); };

    // One noise for all of it, 256 texels: r, g the slope of a lumpy little land (hummocks a metre or two across), b its
    // height, a slow blotches. Read once over 64 m (the lie of the ground underfoot) and once, turned, over 204.8 m.
    const LIE = (() => {
      const S = 256, M = 26, h = new Float32Array(S * S), data = new Uint8Array(S * S * 4), H = P.hash, wrap = (v, n) => ((v % n) + n) % n;
      const value = (x, y, n, salt) => {
        const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
        const at = (p, q) => H(wrap(p, n), wrap(q, n), salt, 23);
        return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
      };
      const domes = (x, y) => {
        const u = x / S * M, v = y / S * M, i = Math.floor(u), j = Math.floor(v); let top = 0;
        for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
          const a = wrap(p, M), b = wrap(q, M), r = .45 + .5 * H(a, b, 3, 23), dx = p + H(a, b, 1, 23) - u, dy = q + H(a, b, 2, 23) - v, d = 1 - (dx * dx + dy * dy) / (r * r);
          if (d > 0) top = Math.max(top, d * (2 - d) * (.35 + .65 * H(a, b, 4, 23)));
        }
        return top;
      };
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) h[y * S + x] = domes(x, y) * .2 + value(x, y, 7, 21) * .36 + value(x, y, 19, 22) * .27 + value(x, y, 53, 23) * .17;
      let lo = 1e9, hi = -1e9; for (const v of h) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
      const byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const o = y * S + x, sx = h[y * S + (x + 1) % S] - h[y * S + (x + S - 1) % S], sy = h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x];
        data[o * 4] = byte(.5 - sx * 3.2); data[o * 4 + 1] = byte(.5 - sy * 3.2); data[o * 4 + 2] = byte((h[o] - lo) / (hi - lo));
        data[o * 4 + 3] = byte((value(x, y, 13, 31) * .6 + value(x, y, 29, 32) * .4 - .5) * 1.5 + .5);
      }
      const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
      t.anisotropy = 1; t.colorSpace = THREE.NoColorSpace; t.name = 'abyss-lie'; t.needsUpdate = true; return t;
    })();

    /* ---------- the surfaces ---------- */
    // The sets, straight into two array textures. A texel's height is how much lighter than its fellows it is (ground.mjs
    // paints them so): it goes into the colour's alpha.
    const bitmap = async url => {
      const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
      const blob = await r.blob(); try { return await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { return createImageBitmap(blob); }
    };
    const pixels = (image, size) => {
      const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d', { willReadFrequently: true });
      x.imageSmoothingQuality = 'high'; x.drawImage(image, 0, 0, size, size); if (image.close) image.close(); return x.getImageData(0, 0, size, size).data;
    };
    function height(out, o0, src) {
      let n = 0, m1 = 0, m2 = 0; const light = o => (src[o] * 2 + src[o + 1] * 5 + src[o + 2]) >> 3;
      for (let o = 0; o < src.length; o += 52) { const g = light(o); m1 += g; m2 += g * g; n++; }
      m1 /= n; const spread = 52 / Math.max(3, Math.sqrt(m2 / n - m1 * m1));
      for (let i = 0, o = o0; i < src.length; i += 4, o += 4) { const h = 128 + (light(i) - m1) * spread; out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; out[o + 3] = h < 0 ? 0 : h > 255 ? 255 : h; }
    }
    function relief(out, o0, src, l) {
      const bump = new Uint8Array(256), rough = new Uint8Array(256);
      for (let i = 0; i < 256; i++) { bump[i] = Math.max(0, Math.min(255, Math.round(127.5 + (i - 127.5) * l.bump))); rough[i] = Math.round(255 * (l.rough[0] + (l.rough[1] - l.rough[0]) * i / 255)); }
      for (let i = 0, o = o0; i < src.length; i += 4, o += 4) { out[o] = bump[src[i]]; out[o + 1] = bump[src[i + 1]]; out[o + 2] = rough[src[i + 2]]; out[o + 3] = 255; }
    }
    const jobs = new Map(), keyOf = q => TIERS[q].size;
    function surfaces(q) {
      const { size, fine, sharp } = TIERS[q]; if (jobs.has(size)) return jobs.get(size);
      const job = (async () => {
        const base = new URL('../textures/abyss/', SCRIPT || location.href), color = new Uint8Array(size * size * 4 * N), detail = new Uint8Array(fine * fine * 4 * N);
        const one = async (id, file, px, file512) => pixels(await bitmap(stamped(new URL(`g_${id}/${file}-${file512}.webp`, base).href)), px);
        await Promise.all(LAYERS.map(async (l, i) => { height(color, i * size * size * 4, await one(l.id, 'c', size, size)); relief(detail, i * fine * fine * 4, await one(l.id, 'n', fine, 512), l); }));
        const make = (data, px, srgb, name) => {
          const t = new THREE.DataArrayTexture(data, px, px, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
          t.anisotropy = sharp; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.name = name; t.needsUpdate = true;
          t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };      // (it lies on the GPU now: some forty megabytes given back)
          return t;
        };
        return { size, color: make(color, size, true, 'abyss-floor/c'), detail: make(detail, fine, false, 'abyss-floor/n') };
      })().catch(e => { console.warn('[The Hollow] the ground of the Heart has no surfaces:', e.message || e); return null; });
      jobs.set(size, job); return job;
    }
    const blank = (v, srgb) => { const t = new THREE.DataArrayTexture(new Uint8Array(N * 4).map((_, i) => v[i % 4]), 1, 1, N); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
    const bare = () => ({ size: 0, color: blank([72, 76, 78, 128], true), detail: blank([128, 128, 190, 255]) });
    let { color: arrColor, detail: arrDetail } = bare(), worn = 0; const samplers = [];   // every node that reads them, to hand them another size

    /* ---------- the ground ---------- */
    // What stands in it: below 0 the ground is above it. The hollows of the lie fill first.
    const pool = (wet, n, far) => wet.mul(2.3).sub(1.5).sub(n.b.sub(.5).mul(.8)).sub(far.b.sub(.5).mul(.35));

    const OWN = TSL.uniformArray(LAYERS.map(l => new THREE.Vector4(l.soaks, l.lift, 1 / l.tile, l.turned ? 1 / l.turned : 0)), 'vec4');       // each surface's own numbers: how much it drinks, how much lighter it lies here, its repeats a metre as it lies and turned (0: paving, never turned)
    function material(low) {
      const m = plain.precise(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 })); m.name = 'abyss-floor' + (low ? '-low' : '');
      const at = varying(positionGeometry.xz, 'vFloor');
      const gN = property('vec3', 'fNormal'), gR = property('float', 'fRough'), gE = property('vec3', 'fShine'), gS = property('float', 'fSpecular');
      m.setupSpecular = () => { TSL.specularColor.assign(vec3(.04).mul(gS)); TSL.specularColorBlended.assign(vec3(.04).mul(gS)); TSL.specularF90.assign(gS); };
      const { even, reads } = P.groundwork.shares(TSL), own = t => { samplers.push(t); return t; };
      const read = (q, layer, alike, arrs = [arrColor, arrDetail]) => reads(alike, quick => arrs.map(arr => { const t = texture(arr, q.st).depth(layer); return own(quick ? t : t.grad(q.gx, q.gy)); }));
      m.colorNode = Fn(() => {
        const p = at.toVar(), toEye = p.sub(U.eye.xz), dist = length(toEye).toVar(), dx = dFdx(p).toVar(), dy = dFdy(p).toVar();
        const hold = one.sub(smoothstep(U.reach.sub(70), U.reach, dist)).toVar(), near = one.sub(smoothstep(24, 60, dist)).toVar();
        const n = texture(LIE, p.add(U.small).div(SMALL)).toVar(), far = (low ? vec4(.5, .5, n.a, n.b) : texture(LIE, turn(p.add(U.big)).div(204.8))).toVar();
        const w = p.add(U.big).add(n.xy.sub(.5).mul(2.6)).div(WINDOW), a = texture(plain.masks.a, w).mul(hold).toVar(), b = mix(vec4(.2, .15, 0, .2), texture(plain.masks.b, w), hold).toVar();      // flags, ash, bone, skin; silt, wet, wax, loam (read a little aside, as the hummocks lead: no edge is a clean curve)
        const dry = one.sub(smoothstep(U.drain.z.mul(.82), U.drain.z, length(p.sub(U.drain.xy)))).mul(U.drain.w), wet = b.y.mul(one.sub(dry.mul(.62))).toVar();
        // what breaks every border: blotches of a metre or two and the lie of the ground
        const e = n.a.sub(.5).mul(.9).add(n.b.sub(.5).mul(.7)).toVar(), over = (v, by) => smoothstep(.02, .96, v.add(e.mul(by).mul(v.mul(one.sub(v)).mul(5).min(1))));   // (a wide seam: the two reliefs settle in it who stands)
        // Bones do not lie about evenly: they gather in drifts, and where a road is walked there are nearly none.
        a.z.assign(a.z.mul(smoothstep(.36, .60, far.b.mul(.55).add(n.a.mul(.45))).mul(1.1).add(.06)).mul(one.sub(a.x.mul(.72))));
        const water = pool(wet, n, far).toVar(), film = smoothstep(0, mix(.16, .02, near), water).toVar(), bloody = smoothstep(.5, .68, wet).toVar();

        // Shares, the upper surface first; each covers what lies under it.
        // The two strongest are found without a single branch (a `select` is one, and nine surfaces would make forty of them for
        // every pixel): share and number are packed into one figure, and the greatest three are kept by max and min alone.
        const first = float(0).toVar(), second = float(0).toVar(), last = float(0).toVar(), left = float(1).toVar();
        const enter = (id, share) => {
          const s = left.mul(share).toVar(), key = floor(s.mul(4095)).mul(16).add(NTH[id]).toVar(); left.subAssign(s);
          const low1 = min(first, key).toVar(), low2 = min(second, low1).toVar(); first.assign(max(first, key)); second.assign(max(second, low1)); last.assign(max(last, low2));
        };
        enter('wax', over(b.z, .9)); enter('blood', smoothstep(-.20, -.05, water.add(n.a.sub(.5).mul(.12))).mul(bloody).mul(one.sub(dry.mul(.4)))); enter('ash', over(a.y, .9)); enter('bone', over(a.z, .9));
        enter('flags', over(a.x, .5)); enter('skin', over(a.w, .9)); enter('loam', over(b.w, .9)); enter('silt', over(b.x, .9)); enter('rock', one);

        // Two layings of the same surface, one turned and larger, lie in broad blotches: no repeat shows. The second read
        // serves whichever is the stronger: the same surface turned, or the next surface. Less the third's share both ways,
        // so that where second and third change places neither has any weight and nothing jumps.
        // (Paving cannot be laid through itself. Its repeat ends in a straight joint: it lies in courses of 3.2 m, each pushed
        // along by its own number of slabs and a half, and every other one or so mirrored.)
        const row = floor(fract(p.y.add(U.big.y).div(WINDOW)).mul(320).add(.0005)).toVar(), dice = fract(sin(vec2(1.713, 3.171).mul(row.add(1))).mul(917.3)).toVar(), flip = step(.5, dice.y).mul(2).sub(1).toVar();
        const push = floor(dice.x.mul(16)).add(fract(row.mul(.5))).div(16);
        const share = v => floor(v.div(16)).div(4095), nth = v => v.sub(floor(v.div(16)).mul(16)).add(.5).floor().toVar();
        const t1 = nth(first), t2 = nth(second), h1 = share(first).toVar(), h2 = share(second).toVar(), h3 = share(last), own1 = OWN.element(int(t1)).toVar(), own2 = OWN.element(int(t2)).toVar();
        const blot = smoothstep(.41, .59, low ? n.a : n.a.mul(.5).add(far.b.mul(.5))).toVar(), turned = step(.5, blot).toVar(), strong = mix(max(blot, one.sub(blot)), one, step(own1.w, .01)).toVar();
        const same = h1.mul(one.sub(strong)).toVar(), next = h2.mul(strong).toVar(), self = step(next, same).toVar();                // (self 1: the second read is the same surface turned)
        const rest = max(min(same, next), h3.mul(strong)).toVar(), s1 = h1.mul(strong).sub(rest), s2 = max(same, next).sub(rest);
        const part = s2.div(s1.add(s2).add(1e-5)).toVar(), other = mix(t2, t1, self).toVar(), ownO = mix(own2, own1, self).toVar(), oturned = turned.add(self).sub(turned.mul(self).mul(2)).toVar(), small = p.add(U.small);
        const lay = (own, t) => {                        // -> where on the surface, and how fast that changes. t: 1 turned, 0 as it lies
          const paving = step(own.w, .01).toVar(), k = t.mul(one.sub(paving)).toVar(), C = mix(one, float(.6), k).toVar(), S = k.mul(.8).toVar(), F = mix(one, flip, paving).toVar(), scale = mix(own.z, own.w, k).toVar();
          const way = v => vec2(v.x.mul(C).mul(F).sub(v.y.mul(S)), v.x.mul(S).add(v.y.mul(C)));
          return { st: way(small).mul(scale).add(vec2(push.mul(paving).add(k.mul(.5)), k.mul(.31))), gx: way(dx).mul(scale), gy: way(dy).mul(scale), C, S, F };
        };
        const slopeOf = (d, q) => { const v = d.xy.mul(2).sub(1).toVar(); return vec2(v.x.mul(q.C).mul(q.F).add(v.y.mul(q.S)), v.y.mul(q.C).sub(v.x.mul(q.S))); };   // the relief's slope, turned back to the land's axes
        // (what tells two layings apart: the surface, how it lies, and paving by its course as well)
        const wear = (t, own, turned) => t.mul(4).add(turned.mul(2)).add(step(own.w, .01).mul(row.add(1)).mul(64));
        const q1 = lay(own1, turned), [c, d] = read(q1, int(t1), even(wear(t1, own1, turned))), slope = slopeOf(d, q1).toVar(), k = float(0).toVar();
        const both = part.greaterThan(.06).and(water.lessThan(.02)).toVar(), alike = even(TSL.select(both, wear(other, ownO, oturned).add(1), 0));
        If(both, () => {                     // (under a closed film nobody sees the bed)
          const q2 = lay(ownO, oturned), [c2, d2] = read(q2, int(other.add(.5)), alike, low ? [arrColor] : undefined);
          // the higher texel of the two stands: slabs out of clay, bones on ash, wax in the joints, a broken edge instead of a soft one
          const seam = mix(.34, .13, near); k.assign(smoothstep(float(.5).sub(seam), seam.add(.5), part.add(c2.a.sub(c.a).mul(min(part.mul(1.9), .85))))); c.assign(mix(c, c2, k));
          if (low) slope.mulAssign(one.sub(k)); else { slope.assign(mix(slope, slopeOf(d2, q2), k)); d.assign(mix(d, d2, k)); }
        });
        const is = i => mix(step(abs(t1.sub(i)), .5), step(abs(other.sub(i)), .5), k), waxen = is(NTH.wax).toVar();
        const own = mix(own1.xy, ownO.xy, k).toVar(), soaks = own.x, col = c.rgb.toVar(), rough = d.z.toVar();

        // (old bone: brown and grey, never the brightest thing in sight)
        col.mulAssign(one.sub(is(NTH.bone).mul(smoothstep(.10, .42, col.g)).mul(.62)));
        // Slow stains over everything, so that no field is one colour: light and dark, and between lime and rust.
        col.mulAssign(far.a.mul(.46).add(n.a.mul(.24)).add(.65)); col.mulAssign(mix(vec3(.88, 1.03, 1.06), vec3(1.13, .99, .84), smoothstep(.25, .75, far.b.mul(.6).add(n.a.mul(.4)))));
        col.mulAssign(own.y.add(1));
        // Damp: what is porous goes dark, and all of it shines. The bare rock of a cave is never quite dry.
        const soak = max(smoothstep(.06, .66, wet.add(e.mul(.3))), smoothstep(-.62, -.02, water)).toVar();
        col.mulAssign(one.sub(soak.mul(soaks).mul(.42))); rough.assign(mix(rough, rough.mul(.5).add(.04), soak.mul(soaks.mul(.6).add(.25))));
        // Rims where it stood and drew back: salt round water, a brown line round blood.
        If(water.greaterThan(-.215).and(near.greaterThan(0)), () => {
          const rims = band(water, -.045, .013).add(band(water, -.105, .010).mul(.6)).add(band(water, -.175, .009).mul(.4)).mul(near).mul(n.a.mul(.9).add(.25)).mul(one.sub(waxen.mul(.5))).toVar();
          col.assign(mix(mix(col, col.mul(1.7).add(vec3(.02, .02, .017)), rims.mul(.45)), mix(col, vec3(.024, .008, .007), rims.mul(.85)), bloody));
        });

        // The lie of the land, in light alone: the relief, hummocks, broad swells.
        const flatly = one.sub(is(NTH.flags).mul(.72)), tilt = slope.toVar(); tilt.addAssign(n.xy.sub(.5).mul(.34).mul(flatly)); if (!low) tilt.addAssign(far.xy.sub(.5).mul(.26).mul(flatly));

        // What stands in the hollows, still as glass but for a few slow ripples near the eye; the Heart's beat goes through them.
        gE.assign(vec3(0));
        If(film.greaterThan(.004), () => {
          const calm = one.sub(smoothstep(9, 34, dist)), rip = vec2(sin(small.x.mul(7.07).add(small.y.mul(3.93)).add(time.mul(.8))).add(sin(small.y.mul(9.42).sub(small.x.mul(5.5)).sub(time.mul(1.1)))), sin(small.y.mul(8.64).add(small.x.mul(2.36)).add(time.mul(.7))).add(sin(small.x.mul(10.2).sub(small.y.mul(4.71)).add(time.mul(1)))))
            .mul(calm).mul(U.beat.mul(.011).add(.0035)).toVar();
          const lip = band(water, .012, .013).mul(near), skin = smoothstep(.60, .78, n.a.add(far.a.sub(.5).mul(.3))).mul(bloody);       // (its raised edge; and a dull skin on it here and there)
          const thin = one.sub(smoothstep(0, .16, water)), deep = mix(vec3(.028, .078, .086), vec3(.115, .0190, .0160), bloody), bed = col.mul(mix(vec3(.42, .46, .44), vec3(.30, .045, .035), bloody));
          tilt.assign(mix(tilt, rip.add(n.xy.sub(.5).mul(lip).mul(1.6)), film)); col.assign(mix(col, mix(deep, bed, thin), film)); rough.assign(mix(rough, float(.07).add(skin.mul(.17)), film));
          const steep = U.eye.y.div(sqrt(dist.mul(dist).add(U.eye.y.mul(U.eye.y)))).max(.001), away = toEye.div(max(dist, .05)).mul(sqrt(one.sub(steep.mul(steep)).max(0)));
          const ray = normalize(vec3(away.x.add(rip.x.mul(steep).mul(2)), steep, away.y.add(rip.y.mul(steep).mul(2)))).toVar();
          const fres = pow(one.sub(steep), 5).mul(.88).add(.035).mul(one.sub(skin.mul(.6)));
          let above;
          if (!low && env.vault && env.vault.mirror) above = env.vault.mirror(vec3(p.x.add(U.corner.x), 0, p.y.add(U.corner.y)), ray);
          else {                                         // the vault's haze, and its false stars from numbers alone
            const g = ray.xz.div(ray.y.add(.10)).mul(9).toVar(), id = floor(g), r = fract(sin(vec3(12.9898, 78.233, 37.719).mul(id.x).add(vec3(39.346, 11.135, 83.155).mul(id.y.add(1)))).mul(4375.85)).toVar(), o = length(fract(g).sub(r.xy.mul(.8).add(.1))), lit = smoothstep(.55, 1, r.z);
            above = mix(U.horizon, U.zenith.mul(.5), one.sub(exp(ray.y.mul(-4)))).add(vec3(.08, .50, .44).mul(one.sub(smoothstep(.01, lit.mul(.07).add(.03), o))).mul(lit).mul(smoothstep(.04, .2, ray.y)));
          }
          gE.assign(above.mul(fres).mul(film).mul(mix(float(.45), one, smoothstep(0, .07, water))));      // (the bank's shade along the very edge)
        });
        gS.assign(mix(mix(float(.55), one, max(soak, waxen)), one, film)); gN.assign(normalize(vec3(tilt.x, 1, tilt.y))); gR.assign(clamp(rough, .06, 1));
        return col;
      })();
      m.normalNode = cameraViewMatrix.mul(vec4(gN, 0)).xyz; m.roughnessNode = gR; m.emissiveNode = gE;
      return plain.spread ? plain.spread(m, { normal: gN, gloss: gS, glow: gE }) : m;
    }
    // Faces of a hand's breadth under the eye, widening with distance to 2.6 km (one huge face right under the eye loses its precision).
    function mesh() {
      const A = 48, R = 46, end = 2600, pos = new Float32Array((R * A + 1) * 3), nor = new Float32Array(pos.length), index = [];
      nor[1] = 1;
      for (let i = 0; i < R; i++) { const t = (i + 1) / R, r = (Math.exp(t * 8.2) - 1) / (Math.exp(8.2) - 1) * (end - 12) + t * 12; for (let j = 0; j < A; j++) { const o = (1 + i * A + j) * 3, g = (j + (i & 1) * .5) / A * Math.PI * 2; pos[o] = Math.cos(g) * r; pos[o + 2] = Math.sin(g) * r; nor[o + 1] = 1; } }
      for (let j = 0; j < A; j++) index.push(0, 1 + (j + 1) % A, 1 + j);
      for (let i = 0; i < R - 1; i++) for (let j = 0; j < A; j++) { const a = 1 + i * A + j, b = 1 + i * A + (j + 1) % A, c = a + A, d = b + A; if (i & 1) index.push(a, b, d, a, d, c); else index.push(a, b, c, b, d, c); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index);
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
      return g;
    }
    const mats = [null, null], ground = new THREE.Mesh(mesh(), new THREE.MeshStandardNodeMaterial()); ground.name = 'abyss-floor'; ground.renderOrder = 2;
    ground.receiveShadow = true; ground.frustumCulled = false; ground.matrixAutoUpdate = false; ground.visible = false; group.add(ground);
    function wear(q) { quality = q; const low = q === 'low' ? 1 : 0; ground.material = mats[low] || (mats[low] = material(!!low)); U.reach.value = TIERS[q].reach; }

    /* ---------- per frame ---------- */
    const wrap = (v, n) => ((v % n) + n) % n, stats = { draws: 1, triangles: ground.geometry.index.count / 3 }; let hemi = null, looked = 0;
    const place = () => U.drain.value.set(drained.x - corner.x, drained.z - corner.z, drained.r, drained.k);
    function update(eye, dt, night, state) {
      if (!ready) return;
      const x = Math.round(eye.x / SNAP) * SNAP, z = Math.round(eye.z / SNAP) * SNAP;
      if (x !== corner.x || z !== corner.z) {
        corner.set(x, 0, z); U.corner.value.set(x, z); U.big.value.set(wrap(x, WINDOW), wrap(z, WINDOW)); U.small.value.set(wrap(x, SMALL), wrap(z, SMALL)); place();
        ground.position.copy(corner); ground.updateMatrix(); ground.matrixWorldNeedsUpdate = true;
      }
      U.eye.value.set(eye.x - x, eye.y, eye.z - z); U.beat.value = state && state.beat || 0;
      if (!hemi && looked++ % 120 === 0) scene.traverse(o => { if (o.isHemisphereLight && !hemi) hemi = o; });
      if (scene.fog) U.horizon.value.copy(scene.fog.color); if (hemi) U.zenith.value.copy(hemi.color).multiplyScalar(hemi.intensity / Math.PI);
    }
    // The lake runs out (or in again): what stands within r metres of (x, z) sinks away by k (0..1) and leaves its clots and rims.
    function drain(x, z, r, k) { drained.x = x; drained.z = z; drained.r = Math.max(1, r); drained.k = Math.max(0, Math.min(1, k)); place(); }
    function handOver(arr) {
      if (!arr || arr.color === arrColor) return; const was = [arrColor, arrDetail];
      for (const t of samplers) t.value = t.value === arrColor ? arr.color : arr.detail;
      arrColor = arr.color; arrDetail = arr.detail; worn = arr.size; for (const t of was) t.dispose();
      for (const [key, job] of jobs) job.then(a => { if (a !== arr) jobs.delete(key); });       // (fetched again if it is ever wanted back)
    }
    function load() { return loading || (loading = surfaces(quality).then(arr => { if (arr) { arrColor = arr.color; arrDetail = arr.detail; worn = arr.size; } wear(quality); corner.x = 1e9; ground.visible = true; ready = true; })); }
    // (the card dropped them, and nothing of them is in memory: read once more)
    const off = P.anew(async () => {
      if (arrColor.image.data && arrDetail.image.data) return; const size = worn; jobs.delete(size);
      const arr = await surfaces(Object.keys(TIERS).find(q => TIERS[q].size === size)); if (worn === size) handOver(arr || bare());
    });
    // Another tier: its material is built the first time only; sharper surfaces follow when they have arrived.
    function setQuality(q) { if (!TIERS[q] || q === quality) return; if (!ready) { quality = q; return; } wear(q); surfaces(q).then(arr => { if (keyOf(quality) === keyOf(q)) handOver(arr); }); }
    function free() { ready = false; off(); scene.remove(group); group.removeFromParent(); ground.geometry.dispose(); for (const m of mats) if (m) m.dispose(); for (const t of [arrColor, arrDetail, LIE]) t.dispose(); }
    return { group, load, use() { drain(0, 0, 1, 0); }, update, setQuality, drain, free, stats, uniforms: U };
  };
  return P;
});
