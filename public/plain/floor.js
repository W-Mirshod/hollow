// The Hollow: the ground of a world: what is shared by all of them, and a ground any realm can call for.
//
//   P.floor(env, def) -> { group, load(), use(), update(eye, dt, night), setQuality(q), free(), mesh, mirror, stats }
//
// One mesh that goes with the eye, and up to nine kinds of ground laid by the eight masks the blocks paint (world.js),
// blended by the height of their own texels, lit by the sun and the lamps (light.js) like everything else. Per pixel: two
// masks, two readings of one noise and the two grounds that have most to say there (colour, relief), at most eight reads;
// on low five. def:
//   layers   the upper ones first; the last lies under everything. Each:
//     set        its pictures, textures/<set>/ ('town/cobble', 'plain/g_mud')
//     mask       the mask that lays it, or a function ({ mask(name), rag, n, N, TSL }) -> its share 0..1 (a node)
//     at         [from, to]: the mask's values between which it comes (default [.3, .6]); rag: how far the noise frays its edge (.5)
//     sharp      a made edge (a kerb, paving): cut where the mask passes the middle of `at`, not frayed
//     tile       metres a repeat (made to fit 64 m); turned: metres a repeat of a second sampling, turned, that hides the
//                repetition (default 1.27 x tile; 0: only mirrored, for a surface with rows in it)
//     mean, pull the mean colour it is pulled toward (linear), and how far (.8); bump, rough: [from, to]; metal: 0..1
//     soaks      how much darker and smoother it is when wet, 0..1 (1); lie: how much of the land's own unevenness it shows (1)
//   water    { mask: 'wet', level: 0, hollows: .75, color: [r, g, b], ripple: 1 }: where it stands, black, a mirror of the sky.
//            level: more or less of it; hollows: how much the lie of the land decides (0: only the mask). false: none.
//   lie, swell, stain   how uneven the land looks near and far, and how much its colour drifts (.3, .26, .36)
//   frugal   true: a pixel where two grounds meet shows one of them, chosen by a grain (not both mixed), and the two noises are read
//            once each at the detail that fits, not stretched: a slow machine pays for every read a pixel might have needed
//   aniso    how many reads a surface may take to stay sharp seen at a slant (8): the dearest thing about it on a slow machine
//   dress    ({ TSL, col, rough, tilt, glow, metal, mask, is, n, N, at, dist, eye, water, low }) -> nothing: may assign to
//            col, rough, tilt (the slope, east and south) and glow (light it gives off). is(i): layer i's share here.
//            at: the place, from a corner that moves in steps of 1024 m, so it is fit for anything that repeats in that.
//   sky      (direction, up: a node vec3) -> the colour a water mirrors there. Default: mirror.horizon to mirror.zenith (two
//            colours on what is returned; the first follows the fog).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./world.js'));
  else factory(root.HollowPlain);
})(typeof self !== 'undefined' ? self : this, function (Plain) {
  'use strict';
  const SCRIPT = typeof document !== 'undefined' && document.currentScript ? document.currentScript.src : '';
  const QUERY = SCRIPT.includes('?') ? SCRIPT.slice(SCRIPT.indexOf('?')) : '';
  const stamped = url => typeof self !== 'undefined' && self.HollowStamp ? self.HollowStamp(url, QUERY) : url + QUERY;
  const WINDOW = 1024, SMALL = 64, SNAP = 4;          // metres: the masks' period, the surfaces' period, the corner's step
  const SMALLER = 512, FULLER = 1024;                  // texels a side of a surface's colour, on low and otherwise
  const GREY = .1;                                     // the mean light of a `tinted` surface once graded: its tint is laid over it

  /* ================================================================ shared with the plain's own ground (ground.js) */
  // One noise for all of it, 256 texels: r, g the slope of a lumpy little land (hummocks a metre or two across), b its
  // height, a slow blotches. Read once over 64 m (the lie of the ground underfoot) and once, turned, over 204.8 m.
  function lie(THREE) {
    const S = 256, h = new Float32Array(S * S), data = new Uint8Array(S * S * 4), H = Plain.hash, wrap = (v, n) => ((v % n) + n) % n;
    const value = (x, y, n, salt) => {
      const u = x / S * n, v = y / S * n, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g);
      const at = (p, q) => H(wrap(p, n), wrap(q, n), salt, 11);
      return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
    };
    const N = 26;                                     // hummocks a side
    const domes = (x, y) => {
      const u = x / S * N, v = y / S * N, i = Math.floor(u), j = Math.floor(v); let top = 0;
      for (let q = j - 1; q <= j + 1; q++) for (let p = i - 1; p <= i + 1; p++) {
        const a = wrap(p, N), b = wrap(q, N), r = .45 + .5 * H(a, b, 3, 11), dx = p + H(a, b, 1, 11) - u, dy = q + H(a, b, 2, 11) - v, d = 1 - (dx * dx + dy * dy) / (r * r);
        if (d > 0) top = Math.max(top, d * (2 - d) * (.35 + .65 * H(a, b, 4, 11)));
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
    t.anisotropy = 4; t.colorSpace = THREE.NoColorSpace; t.name = 'floor-lie'; t.needsUpdate = true; return t;
  }

  const LUM = [.2126, .7152, .0722];
  const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, srgb = v => Math.round(255 * Math.min(1, v <= .0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - .055));
  // The sets, straight into two array textures, graded on the way: colour pulled to its mean, the texel's height (how
  // much lighter than its fellows it is) into the colour's alpha, relief and roughness spread as the table says. The
  // detail stays at 512 (relief is seen by its light, not its texels) and saves a third of the memory.
  const bitmap = async url => {
    const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status);
    const blob = await r.blob(); try { return await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); } catch (e) { return createImageBitmap(blob); }
  };
  const pixels = (image, size) => {
    const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size }), x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(image, 0, 0, size, size); if (image.close) image.close(); return x.getImageData(0, 0, size, size).data;
  };
  const L = new Float32Array(256); for (let i = 0; i < 256; i++) L[i] = lin(i);
  function gradeColor(out, o0, src, l) {
    const n = src.length, mean = [0, 0, 0]; let count = 0, m2 = 0, m1 = 0;
    for (let o = 0; o < n; o += 52) { for (let c = 0; c < 3; c++) mean[c] += L[src[o + c]]; const g = (src[o] * 2 + src[o + 1] * 5 + src[o + 2]) >> 3; m1 += g; m2 += g * g; count++; }
    m1 /= count; const spread = 52 / Math.max(4, Math.sqrt(m2 / count - m1 * m1));
    const gain = l.mean ? mean.map((v, c) => Math.pow(l.mean[c] / Math.max(1e-4, v / count), l.pull ?? .8)) : [1, 1, 1];
    if (l.tinted) { const y = gain.reduce((s, g, c) => s + g * mean[c] / count * LUM[c], 0); for (let c = 0; c < 3; c++) gain[c] *= GREY / y; }
    const [R, G, B] = gain.map(g => { const t = new Uint8Array(256); for (let i = 0; i < 256; i++) t[i] = srgb(L[i] * g); return t; });
    for (let i = 0, o = o0; i < n; i += 4, o += 4) {
      const h = 128 + (((src[i] * 2 + src[i + 1] * 5 + src[i + 2]) >> 3) - m1) * spread;
      out[o] = R[src[i]]; out[o + 1] = G[src[i + 1]]; out[o + 2] = B[src[i + 2]]; out[o + 3] = h < 0 ? 0 : h > 255 ? 255 : h;
    }
  }
  function gradeDetail(out, o0, src, { bump: gain = 1.2, rough: [r0, r1] = [.4, 1] }) {
    const bump = new Uint8Array(256), rough = new Uint8Array(256);
    for (let i = 0; i < 256; i++) { bump[i] = Math.max(0, Math.min(255, Math.round(127.5 + (i - 127.5) * gain))); rough[i] = Math.round(255 * (r0 + (r1 - r0) * i / 255)); }
    for (let i = 0, o = o0; i < src.length; i += 4, o += 4) { out[o] = bump[src[i]]; out[o + 1] = bump[src[i + 1]]; out[o + 2] = rough[src[i + 2]]; out[o + 3] = 255; }
  }
  // layers: [{ set: where its pictures are under textures/, stand: another when they are not there, mean, pull, bump, rough, tinted }]
  async function surfaces(THREE, layers, size, name, aniso) {
    const base = new URL('../textures/', SCRIPT || location.href), n = layers.length, D = 512, color = new Uint8Array(size * size * 4 * n), detail = new Uint8Array(D * D * 4 * n);
    const one = async (set, file, px) => pixels(await bitmap(stamped(new URL(`${set}/${file}-${px}.webp`, base).href)), px);
    await Promise.all(layers.map(async (l, i) => {
      let set = l.set, c; try { c = await one(set, 'c', size); } catch (e) { if (!l.stand) throw e; set = l.stand; c = await one(set, 'c', size); }
      gradeColor(color, i * size * size * 4, c, l); gradeDetail(detail, i * D * D * 4, await one(set, 'n', D), l);
    }));
    const make = (data, px, srgb, part) => {
      const t = new THREE.DataArrayTexture(data, px, px, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
      t.anisotropy = size > 512 ? aniso : Math.ceil(aniso / 2); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.name = name + part; t.needsUpdate = true;
      t.onUpdate = () => { t.image.data = null; t.onUpdate = null; };        // (it lies on the GPU now: some forty megabytes given back)
      return t;
    };
    return { size, color: make(color, size, true, '/c'), detail: make(detail, D, false, '/n') };
  }
  // The two array textures of a ground, at the size a quality wants: each read once, handed over when it has arrived.
  function wardrobe(THREE, layers, name, aniso = 8) {
    let worn = 0; const sizes = new Map(), blank = v => { const t = new THREE.DataArrayTexture(new Uint8Array(layers.length * 4).map((_, i) => v[i % 4]), 1, 1, layers.length); t.needsUpdate = true; return t; };
    const bare = () => ({ size: 0, color: blank([90, 80, 60, 128]), detail: blank([128, 128, 230, 255]) }), self = {
      ...bare(), samplers: [],      // samplers: every node that reads them, to hand them another size
      get(size) { if (!sizes.has(size)) sizes.set(size, surfaces(THREE, layers, size, name, aniso).catch(e => { console.warn('[The Hollow] a ground without surfaces:', name, e.message || e); return null; })); return sizes.get(size); },
      wear(arr) {
        if (!arr || arr.color === self.color) return; const was = [self.color, self.detail];
        for (const t of self.samplers) t.value = t.value === self.color ? arr.color : arr.detail;
        self.color = arr.color; self.detail = arr.detail; worn = arr.size; for (const t of was) t.dispose();
        for (const [size, job] of sizes) job.then(a => { if (a !== arr) sizes.delete(size); });      // (fetched again if it is ever wanted back)
      },
      free() { off(); self.color.dispose(); self.detail.dispose(); for (const job of sizes.values()) job.then(a => { if (a) { a.color.dispose(); a.detail.dispose(); } }); sizes.clear(); }
    };
    // (the card dropped them, and nothing of them is in memory: read once more)
    const off = Plain.anew(async () => {
      if (self.color.image.data && self.detail.image.data) return; const size = worn; sizes.delete(size);
      const arr = await self.get(size); if (worn === size) self.wear(arr || bare());
    });
    return self;
  }

  // What the grounds' shaders share.
  //   ranks()         who has the most to say at a spot: enter(i, share) lays one ground under those entered before it. Share and
  //                   number lie in one figure, and the greatest three are kept by max and min alone: no choice is made for any pixel.
  //   digits(i, v)    v[i], for a whole number i (a node): the row lies in one or two whole numbers, a few bits each, and is shifted into place.
  //   even(key)       whether a pixel and its neighbours all have the same key (a node): then the graphics card finds by itself how
  //                   finely to read a picture, which it does four times as fast as when it is told by the pixel (.grad()).
  //   reads(even, l)  the pictures l reads, a list: l(true) as the card finds best, l(false) told by the pixel.
  function shares(TSL) {
    const { If, float, vec4, int, floor, min, max, abs, select, dFdx, dFdy } = TSL, FINE = 1 << 18;
    const ranks = () => {
      const three = [0, 0, 0].map(() => float(0).toVar()), left = float(1).toVar(), [a, b, c] = three;
      return {
        enter(i, share) {
          const s = left.mul(share).toVar(), key = floor(s.mul(FINE)).mul(16).add(i).toVar(), low = min(a, key).toVar(); left.subAssign(s);
          c.assign(max(c, min(b, low))); a.assign(max(a, key)); b.assign(max(b, low));
        },
        get() { return three.map(v => { const s = floor(v.div(16)).toVar(); return { share: s.div(FINE).toVar(), id: int(v.sub(s.mul(16)).add(.5)).toVar() }; }); }
      };
    };
    const digits = (i, v) => {
      if (v.every(x => x === v[0])) return float(v[0]);
      const by = [1, 2, 4, 10, 20, 100, 200, 1000].find(q => v.every(x => Math.abs(x * q - Math.round(x * q)) < 1e-6)), low = Math.min(...v), whole = v.map(x => Math.round((x - low) * by)), bits = Math.max(...whole).toString(2).length, room = Math.floor(31 / bits);
      if (!by || v.length > room * 2) return v.slice(0, -1).reduceRight((rest, x, k) => x === v[v.length - 1] ? rest : select(i.equal(int(k)), float(x), rest), float(v[v.length - 1]));
      const table = part => int(part.reduce((sum, x, k) => sum + x * 2 ** (k * bits), 0)), two = v.length > room, past = two ? i.greaterThanEqual(int(room)).toVar() : null;
      const from = two ? select(past, table(whole.slice(room)), table(whole.slice(0, room))) : table(whole), at = (two ? select(past, i.sub(int(room)), i) : i).mul(int(bits));
      return float(from.shiftRight(at).bitAnd(int((1 << bits) - 1))).mul(1 / by).add(low);
    };
    const even = key => { const k = float(key).toVar(); return abs(dFdx(k)).add(abs(dFdy(k))).lessThan(.5).toVar(); };
    const reads = (even, list) => {
      const quick = list(true), told = list(false), out = quick.map(() => vec4(0).toVar());
      If(even, () => quick.forEach((t, i) => out[i].assign(t))).Else(() => told.forEach((t, i) => out[i].assign(t))); return out;
    };
    return { ranks, digits, even, reads };
  }

  // Faces of a hand's breadth under the eye, widening with distance to 2.6 km.
  function disc(THREE) {
    const A = 48, R = 46, far = 2600, pos = new Float32Array((R * A + 1) * 3), nor = new Float32Array(pos.length), index = [];
    nor[1] = 1;
    for (let i = 0; i < R; i++) { const t = (i + 1) / R, r = (Math.exp(t * 8.2) - 1) / (Math.exp(8.2) - 1) * (far - 12) + t * 12; for (let j = 0; j < A; j++) { const o = (1 + i * A + j) * 3, g = (j + (i & 1) * .5) / A * Math.PI * 2; pos[o] = Math.cos(g) * r; pos[o + 2] = Math.sin(g) * r; nor[o + 1] = 1; } }
    for (let j = 0; j < A; j++) index.push(0, 1 + (j + 1) % A, 1 + j);
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < A; j++) { const a = 1 + i * A + j, b = 1 + i * A + (j + 1) % A, c = a + A, d = b + A; if (i & 1) index.push(a, b, d, a, d, c); else index.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    return g;
  }

  /* ================================================================ the ground of a realm */
  function floor(P, env, def) {
    const { THREE, TSL, scene, camera, plain } = env, LAYERS = def.layers, water = def.water === false ? null : { mask: 'wet', level: 0, hollows: .75, color: [.010, .010, .008], ripple: 1, ...def.water };
    const frugal = !!def.frugal, { Fn, If, log2, positionGeometry, cameraViewMatrix, vec2, vec3, vec4, float, int, mix, select, sin, step, smoothstep, clamp, abs, max, min, pow, sqrt, exp, dot, length, normalize, texture, varying, property, uniform, time, dFdx, dFdy } = TSL;
    if (LAYERS.length < 2 || LAYERS.length > 9) throw new Error(P.id + ': a floor has two to nine layers');
    const fit = (period, v) => period / Math.max(1, Math.round(period / v)), S = LAYERS.map(l => { const tile = fit(SMALL, l.tile || 2.5); return { rag: .5, soaks: 1, lie: 1, metal: 0, ...l, at: l.at || [.3, .6], tile, turned: l.turned === 0 ? 0 : fit(12.8, l.turned || tile * 1.27) }; });
    const group = new THREE.Group(); group.name = P.id + '-ground'; (plain.group.parent || scene).add(group);
    let quality = env.quality || 'high', loading = null, ready = false;
    const corner = new THREE.Vector3(1e9, 0, 1e9), wrap = (v, n) => ((v % n) + n) % n;
    const U = { big: uniform(new THREE.Vector2()), small: uniform(new THREE.Vector2()), eye: uniform(new THREE.Vector3()), zenith: uniform(new THREE.Color(.2, .22, .25)), horizon: uniform(new THREE.Color(.1, .1, .1)), level: uniform(water ? water.level : 0) };
    const NOISE = lie(THREE), cloth = wardrobe(THREE, S, P.id + '-ground', def.aniso), one = float(1), LIE = def.lie ?? .3, SWELL = def.swell ?? .26, STAIN = def.stain ?? .36;
    const turn = v => vec2(v.x.mul(.6).sub(v.y.mul(.8)), v.x.mul(.8).add(v.y.mul(.6))), back = v => vec2(v.x.mul(.6).add(v.y.mul(.8)), v.y.mul(.6).sub(v.x.mul(.8)));
    const { ranks, digits, even, reads } = shares(TSL), row = (i, f) => digits(i, S.map(f));      // (one number a layer, looked up by its place in the row)

    function material(low) {
      const m = plain.precise(new THREE.MeshStandardNodeMaterial({ metalness: 0, roughness: 1 })); m.name = P.id + '-ground' + (low ? '-low' : '');
      const bare = low && !!plain.tier && !!plain.tier.bare;      // (as little as will do: see bare() in stream.js)
      const place = varying(positionGeometry.xz, 'vGround'), gN = property('vec3', 'gNormal'), gR = property('float', 'gRough'), gE = property('vec3', 'gShine'), gM = property('float', 'gMetal');
      // (frugal on low: once, at the detail two reads along the slant would have shown, and not those two; .6 is as sharp and as calm in motion)
      const once = low && frugal, own = t => { cloth.samplers.push(t); return t; }, arrs = () => low ? [cloth.color] : [cloth.color, cloth.detail];      // (asked for as the shader is made: by then it may wear another size)
      const read = (q, layer, alike) => once ? arrs().map(arr => own(texture(arr, q.st)).depth(layer).level(log2(max(dot(q.gx, q.gx), dot(q.gy, q.gy)).max(1e-12)).mul(.5).add(Math.log2(SMALLER) - .6)))
        : reads(alike, quick => arrs().map(arr => { const t = texture(arr, q.st).depth(layer); return own(quick ? t : t.grad(q.gx, q.gy)); }));
      m.colorNode = Fn(() => {
        const p = place.toVar(), toEye = p.sub(U.eye.xz), dist = length(toEye).toVar(), w = p.add(U.big).div(WINDOW), dx = dFdx(p).toVar(), dy = dFdy(p).toVar();
        const a = texture(plain.masks.a, w).level(0).toVar(), b = texture(plain.masks.b, w).level(0).toVar(), mask = name => { const i = P.CHANNELS[name]; if (i === undefined) throw new Error(P.id + ': the ground has no mask named ' + name); return (i < 4 ? a : b)['xyzw'[i & 3]]; };
        // (frugal: the finer picture that fits half a pixel's length, read once; else as sharp as the machine can)
        const wide = frugal ? log2(max(dot(dx, dx), dot(dy, dy)).max(1e-8)).mul(.5).sub(1).toVar() : null, noise = (at, metres) => frugal ? texture(NOISE, at.div(metres)).level(wide.sub(Math.log2(metres / 256)).clamp(0, 7)) : texture(NOISE, at.div(metres));
        const n = noise(p.add(U.small), SMALL).toVar(), N = (low ? vec4(.5, .5, n.a, n.b) : noise(turn(p.add(U.big)), 204.8)).toVar();
        const fray = n.a.sub(.5).mul(.9).add(n.b.sub(.5).mul(.7)).toVar();       // what breaks every border: blotches of a metre or two and the lie of the ground

        // Who has the most to say here, and who comes second; each layer covers those under it.
        const rank = ranks();
        S.forEach((l, i) => {
          let share = one;
          if (typeof l.mask === 'function') share = l.mask({ TSL, mask, rag: fray, n, N, at: p.add(U.big), dist });
          else if (l.mask && i < S.length - 1) {
            const v = mask(l.mask), mid = (l.at[0] + l.at[1]) / 2;
            share = l.sharp ? smoothstep(-1, 1, v.sub(mid).div(abs(dFdx(v)).add(abs(dFdy(v))).add(.012))) : smoothstep(l.at[0], l.at[1], v.add(fray.mul(l.rag).mul(smoothstep(0, .12, v))));
          }
          rank.enter(i, share);
        });
        const [top, sec, third] = rank.get();
        // Standing water: the hollows of the lie fill first.
        const wet = water ? mask(water.mask).toVar() : float(0), pool = water ? wet.mul(1.7).sub(1.2).add(U.level).sub(n.b.sub(.5).add(N.b.sub(.5).mul(.45)).mul(water.hollows)).toVar() : float(-1);

        // Two samplings of the same ground, one turned and larger, lie in broad blotches: no repeat shows. The second read
        // serves whichever is the stronger: the same ground turned, or the next ground. Less the third's share both ways,
        // so that where second and third change places neither has any weight and nothing jumps.
        const blot = smoothstep(.41, .59, low ? n.a : n.a.mul(.5).add(N.b.mul(.5))).toVar(), turned = blot.greaterThan(.5).toVar(), strong = max(blot, one.sub(blot)).toVar();
        const same = top.share.mul(one.sub(strong)).toVar(), next = sec.share.mul(strong).toVar(), itself = same.greaterThan(next).toVar();
        const rest = max(min(same, next), third.share.mul(strong)).toVar(), s1 = top.share.mul(strong).sub(rest), s2 = max(same, next).sub(rest);
        const part = s2.div(s1.add(s2).add(1e-5)).toVar(), other = select(itself, top.id, sec.id).toVar(), oturned = select(itself, turned.not(), turned).toVar(), small = p.add(U.small);
        const sample = (i, t) => {
          const larger = row(i, l => l.turned ? SMALL / 5 / l.turned : 0).toVar(), rows = larger.lessThan(.5).toVar(), k = select(t.and(rows.not()), larger.mul(5 / SMALL), row(i, l => SMALL / l.tile).mul(1 / SMALL)).toVar(), lay = v => select(t, select(rows, vec2(v.x.negate(), v.y), turn(v)), v);
          return { st: lay(small).mul(k).add(select(t, vec2(.5, .31), vec2(0))), gx: lay(dx).mul(k), gy: lay(dy).mul(k), rows };
        };
        const relief = (d, t, q) => { const v = d.xy.mul(2).sub(1); return select(t, select(q.rows, vec2(v.x.negate(), v.y), back(v)), v); };
        // (frugal: which of the two this pixel shows is settled before anything is read, by a grain where they meet)
        const pick = frugal ? smoothstep(.42, .58, part).greaterThan(TSL.interleavedGradientNoise(TSL.screenCoordinate.xy)).toVar() : null, seen = frugal ? select(pick, other, top.id).toVar() : top.id, tseen = frugal ? select(pick, oturned, turned).toVar() : turned;
        const wear = (i, t) => float(i).mul(2).add(float(t)), q1 = sample(seen, tseen), r1 = read(q1, seen, once ? null : even(wear(seen, tseen))), c = r1[0].toVar(), d = (low ? vec4(.5, .5, .75, 1) : r1[1]).toVar();
        const slope = (low ? vec2(0) : relief(d, tseen, q1)).toVar(), k = float(0).toVar();
        const both = frugal ? null : part.greaterThan(.02).and(pool.lessThan(.025)).toVar(), alike = frugal ? null : even(select(both, wear(other, oturned).add(1), 0));
        if (!frugal) If(both, () => {       // (under a closed film of water nobody sees the bed)
          const q2 = sample(other, oturned), [c2, d2] = read(q2, other, alike);
          // the higher texel of the two stands: stones out of mud, a crumbled edge instead of a soft one
          k.assign(smoothstep(.42, .58, part.add(c2.a.sub(c.a).mul(min(part.mul(1.7), .75)))));
          c.assign(mix(c, c2, k));
          if (!low) { slope.assign(mix(slope, relief(d2, oturned, q2), k)); d.assign(mix(d, d2, k)); }
        });
        if (low) {                                       // relief from the height itself, by how it changes from pixel to pixel
          const hx = dFdx(c.a), hy = dFdy(c.a), det = dx.x.mul(dy.y).sub(dx.y.mul(dy.x)), g = vec2(hx.mul(dy.y).sub(hy.mul(dx.y)), hy.mul(dx.x).sub(hx.mul(dy.x))).div(select(abs(det).lessThan(1e-9), float(1e-9), det));
          slope.assign(clamp(g.mul(-.006), -.35, .35).mul(one.sub(smoothstep(4, 13, dist))));
        }
        const own = (n, i) => float(n.equal(int(i))), is = i => frugal ? own(seen, i) : mix(own(top.id, i), own(other, i), k), each = f => frugal ? row(seen, f) : S.every(l => f(l) === f(S[0])) ? float(f(S[0])) : mix(row(top.id, f), row(other, f), k);
        const col = c.rgb.toVar(), rough = d.z.toVar(), metal = each(l => l.metal).toVar(), uneven = each(l => l.lie).toVar();
        col.mulAssign(N.a.sub(.5).add(n.a.sub(.5).mul(.55)).mul(STAIN).add(1));                          // broad stains, so that no field is one colour
        // Damp darkens and smooths, before the water stands.
        const soak = water ? max(smoothstep(.3, .6, wet.add(fray.mul(.3))), smoothstep(-.3, -.02, pool)).mul(each(l => l.soaks)).toVar() : float(0);
        if (water) { col.mulAssign(one.sub(soak.mul(.45))); rough.assign(mix(rough, rough.mul(.5), soak)); }
        const tilt = slope.toVar(); tilt.addAssign(n.xy.sub(.5).mul(LIE).mul(uneven)); if (!low) tilt.addAssign(N.xy.sub(.5).mul(SWELL).mul(uneven));
        const glow = vec3(0).toVar(), film = water ? smoothstep(0, .025, pool).toVar() : float(0);
        if (def.dress) def.dress({ TSL, col, rough, tilt, glow, metal, mask, is, n, N, at: p.add(U.big), dist, eye: U.eye, water: film, soak, low, bare });
        gE.assign(glow);
        if (water) {
          // Still as glass, a few slow ripples near the eye. It mirrors the sky by itself: the game has no reflections to
          // lend; the lamps' own light glitters on it like the sun's.
          const up = U.eye.y.div(sqrt(dist.mul(dist).add(U.eye.y.mul(U.eye.y)))).max(.001).toVar(), shore = smoothstep(-.12, 0, pool).mul(one.sub(film));
          const rip = vec2(0).toVar(); if (!bare) If(film.greaterThan(0), () => { rip.assign(vec2(sin(small.x.mul(7.07).add(small.y.mul(3.93)).add(time.mul(1.1))).add(sin(small.y.mul(9.42).sub(small.x.mul(5.5)).sub(time.mul(1.4)))), sin(small.y.mul(8.64).add(small.x.mul(2.36)).add(time.mul(.9))).add(sin(small.x.mul(10.2).sub(small.y.mul(4.71)).add(time.mul(1.3))))).mul(one.sub(smoothstep(8, 30, dist))).mul(.006 * water.ripple)); });
          col.mulAssign(one.sub(shore.mul(.35))); rough.assign(mix(rough, float(.35), shore.mul(.6)));
          tilt.assign(mix(tilt, rip, film)); col.assign(mix(col, vec3(...water.color), film)); rough.assign(mix(rough, float(.07), film)); metal.mulAssign(one.sub(film));
          const wetness = max(film, soak.mul(.35)).toVar();       // (a soaked ground has a sheen of the sky as well)
          If(wetness.greaterThan(.004), () => {
            const way = toEye.div(max(dist, .05)), flat = sqrt(one.sub(up.mul(up)).max(0)), t = mix(tilt, rip, film).mul(up).mul(2);
            const seen = normalize(vec3(way.x.mul(flat).add(t.x), up, way.y.mul(flat).add(t.y))).toVar(), fres = pow(one.sub(up), 5).mul(.9).add(.03);
            const above = def.sky ? def.sky(seen, bare) : mix(U.horizon.mul(.6), U.zenith.mul(.8), one.sub(exp(seen.y.mul(-6))));
            gE.addAssign(above.mul(fres).mul(mix(wetness.mul(one.sub(rough)), 1, film)).mul(mix(float(.5), one, smoothstep(0, .05, pool)).max(one.sub(film))));
          });
        }
        gN.assign(normalize(vec3(tilt.x, 1, tilt.y))); gR.assign(clamp(rough, .05, 1)); gM.assign(metal);
        return col;
      })();
      m.normalNode = cameraViewMatrix.mul(vec4(gN, 0)).xyz; m.roughnessNode = gR; m.emissiveNode = gE; if (S.some(l => l.metal)) m.metalnessNode = gM;
      return bare ? plain.bare(m, gN, gR) : plain.spread ? plain.spread(m, { normal: gN, metal: m.metalnessNode ? gM : null, glow: gE }) : m;
    }
    const mats = {}, wear = q => { const k = q === 'low' ? 'low' : 'full'; mesh.material = mats[k] || (mats[k] = material(k === 'low')); quality = q; };
    const mesh = new THREE.Mesh(disc(THREE), null); mesh.name = group.name; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; mesh.renderOrder = 2; group.add(mesh);
    const lamps = { hemi: null, looked: 0 };
    function update(eye) {
      if (!ready) return;
      const x = Math.round(eye.x / SNAP) * SNAP, z = Math.round(eye.z / SNAP) * SNAP;
      if (x !== corner.x || z !== corner.z) { corner.set(x, 0, z); U.big.value.set(wrap(x, WINDOW), wrap(z, WINDOW)); U.small.value.set(wrap(x, SMALL), wrap(z, SMALL)); mesh.position.copy(corner); mesh.updateMatrix(); mesh.matrixWorldNeedsUpdate = true; }
      U.eye.value.set(eye.x - x, eye.y, eye.z - z);
      if (def.sky) return;
      if (!lamps.hemi && lamps.looked++ % 120 === 0) scene.traverse(o => { if (o.isHemisphereLight && !lamps.hemi) lamps.hemi = o; });
      if (scene.fog) U.horizon.value.copy(scene.fog.color); if (lamps.hemi) U.zenith.value.copy(lamps.hemi.color).multiplyScalar(lamps.hemi.intensity * .2);
    }
    const load = () => loading || (loading = (async () => { cloth.wear(await cloth.get(quality === 'low' ? SMALLER : FULLER)); if (!mesh.geometry) return; wear(quality); corner.x = 1e9; mesh.visible = true; ready = true; })());
    function setQuality(q) { if (q === quality) return; if (!ready) { quality = q; return; } wear(q); cloth.get(q === 'low' ? SMALLER : FULLER).then(arr => { if (quality === q) cloth.wear(arr); }); }
    function free() { ready = false; if (group.parent) group.parent.remove(group); mesh.geometry.dispose(); for (const k in mats) mats[k].dispose(); cloth.free(); NOISE.dispose(); }
    return { group, mesh, load, use() {}, update, setQuality, free, mirror: { zenith: U.zenith, horizon: U.horizon }, level: U.level, stats: { draws: 1, triangles: mesh.geometry.index.count / 3 } };
  }
  Plain.tool(P => ({ floor: (env, def) => floor(P, env, def), groundwork: { lie, wardrobe, disc, shares } }));
  return Plain;
});
