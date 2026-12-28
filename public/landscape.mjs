// The Hollow: landscape kit. Real surfaces for the levels, built from photo-scanned PBR sets (Poly Haven, CC0) that
// scripts/landscape/textures.mjs packs into two WebP images per set and size:
//   textures/<set>/c-<size>.webp   colour (sRGB), its ambient occlusion folded in
//   textures/<set>/n-<size>.webp   R, G: the normal's x and y (OpenGL: +y runs up the image); B: roughness
// The shader rebuilds the normal's z. Sizes: 1024 (medium, high) and 512 (low, phones).
//
// window.HollowLandscape = { create({ THREE, TSL, renderer, quality }) -> kit }. Optional, like the other effect modules:
// a level that finds no kit (or a set that fails to load) keeps its own procedural look.
//
// kit.surface(set, opts) -> MeshStandardNodeMaterial
//   mapping 'box' (default): projected in world space on the face's dominant axis, `scale` metres per tile; no uvs
//            needed, ideal for walls, floors and boxes that do not move.
//   mapping 'top': world xz only (ground, roads).
//   mapping 'uv':  the geometry's own uvs times `repeat` ([u, v]); for things that move or bend.
//   tint (hex, sRGB), bright (multiplier), rough ([min, max] the map's roughness is remapped to), normal (strength),
//   metal (0..1), color(node) / roughness(node): hooks that may rewrite the colour or roughness node (wetness, grime).
// kit.preload(sets): starts downloading sets now (the next level's, while this one is played).
// kit.layers(sets): a DataArrayTexture pair (colour, detail) holding several sets for one blended material (terrain).
// kit.size: the texture size this quality tier loads.

const VERSION = new URL(import.meta.url).search;
const BASE = new URL('./', import.meta.url);
const stamped = url => (typeof window !== 'undefined' && window.HollowStamp ? window.HollowStamp(url, VERSION) : url + VERSION);

export const SIZES = Object.freeze({ low: 512, medium: 1024, high: 1024 });
export const sizeFor = quality => SIZES[quality] || 1024;

// The ACES filmic curve as three.js applies it (with the game's exposure), undone: the linear radiance that shows as
// a given display colour. Used for photographed skies, which arrive already tone mapped (scripts/landscape/sky.mjs).
export function untoneLinear(r, g, b, exposure = 1.12) {
  // inverse(ACES output matrix) . c
  const o = [1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602];
  const i = [0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777];
  const v = solve3(o, [r, g, b]);
  const fit = y => { y = Math.min(y, 0.985); const a = 0.983729 * y - 1, bb = 0.432951 * y - 0.0245786, k = 0.238081 * y + 0.000090537; return (-bb - Math.sqrt(bb * bb - 4 * a * k)) / (2 * a); };
  const w = solve3(i, v.map(fit)), s = 0.6 / exposure;
  return [Math.max(0, w[0] * s), Math.max(0, w[1] * s), Math.max(0, w[2] * s)];
}
function solve3(m, v) { // m row-major 3x3, solves m x = v
  const [a, b, c, d, e, f, g, h, k] = m, A = e * k - f * h, B = -(d * k - f * g), C = d * h - e * g, det = a * A + b * B + c * C;
  const inv = [A, -(b * k - c * h), b * f - c * e, B, a * k - c * g, -(a * f - c * d), C, -(a * h - b * g), a * e - b * d].map(x => x / det);
  return [inv[0] * v[0] + inv[1] * v[1] + inv[2] * v[2], inv[3] * v[0] + inv[4] * v[1] + inv[5] * v[2], inv[6] * v[0] + inv[7] * v[1] + inv[8] * v[2]];
}

async function bitmap(url, flip) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(url + ' ' + response.status);
  const blob = await response.blob();
  try { return await createImageBitmap(blob, { imageOrientation: flip ? 'flipY' : 'from-image', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
  catch (e) { return await createImageBitmap(blob); }
}
function pixels(image, size) {
  const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(size, size) : Object.assign(document.createElement('canvas'), { width: size, height: size });
  const x = canvas.getContext('2d', { willReadFrequently: true });
  x.drawImage(image, 0, 0, size, size);
  return x.getImageData(0, 0, size, size).data;
}

export function create(o = {}) {
  const { THREE, TSL, renderer } = o;
  if (!THREE || !TSL) throw new Error('HollowLandscape.create needs { THREE, TSL }');
  const { texture, uv, positionWorld, normalWorldGeometry, cameraViewMatrix, vec2, vec3, vec4, float, mix, select, abs, max, sqrt, normalize, sign, normalMap, uniform } = TSL;
  let quality = o.quality || 'medium';
  const anisotropy = () => Math.min(quality === 'low' ? 4 : 8, renderer && renderer.getMaxAnisotropy ? renderer.getMaxAnisotropy() : 8);
  const sets = new Map();       // set@size -> { color, detail, ready }

  // One set at one size: two textures, empty until their images arrive (the renderer draws a default texture until then).
  function textures(set, size = sizeFor(quality)) {
    const key = set + '@' + size;
    let entry = sets.get(key);
    if (entry) return entry;
    const make = srgb => {
      const t = new THREE.Texture();
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.flipY = false; t.anisotropy = anisotropy();
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.name = set + (srgb ? '/c' : '/n');
      return t;
    };
    const color = make(true), detail = make(false);
    const load = (t, file) => bitmap(stamped(new URL(`textures/${set}/${file}-${size}.webp`, BASE).href), true).then(image => { t.image = image; t.needsUpdate = true; });
    const ready = Promise.all([load(color, 'c'), load(detail, 'n')]).catch(error => { console.warn('[The Hollow] surface unavailable:', set, error); });
    entry = { color, detail, ready, size };
    sets.set(key, entry);
    return entry;
  }

  // Tangent-space normal (x, y from the map, z rebuilt) placed on a projection plane: t, b, n are world directions.
  const planeNormal = (d, strength, t, b, n) => {
    const x = d.r.mul(2).sub(1).mul(strength), y = d.g.mul(2).sub(1).mul(strength);
    const z = sqrt(max(float(0), float(1).sub(x.mul(x)).sub(y.mul(y)))).max(0.05);
    return normalize(t.mul(x).add(b.mul(y)).add(n.mul(z)));
  };
  const toView = n => normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);

  function surface(set, opts = {}) {
    const mapping = opts.mapping || 'box', strength = opts.normal ?? 1, [r0, r1] = opts.rough || [0.35, 1];
    const tex = textures(set, opts.size);
    const material = new THREE.MeshStandardNodeMaterial({ metalness: opts.metal || 0, roughness: 1, side: opts.side ?? THREE.FrontSide });
    material.name = 'surface:' + set;
    let col, det;
    if (mapping === 'uv') {
      const rep = opts.repeat || [1, 1], st = uv().mul(vec2(rep[0], rep[1]));
      col = texture(tex.color, st); det = texture(tex.detail, st);
      const x = det.r.mul(2).sub(1), y = det.g.mul(2).sub(1), z = sqrt(max(float(0), float(1).sub(x.mul(x)).sub(y.mul(y))));
      material.normalNode = normalMap(vec3(det.r, det.g, z.mul(0.5).add(0.5)), float(strength));
    } else {
      const k = 1 / (opts.scale || 2), p = positionWorld.mul(k), n = normalWorldGeometry, a = abs(n);
      const onY = mapping === 'top' ? null : a.y.greaterThan(max(a.x, a.z)), onX = a.x.greaterThanEqual(a.z);
      const st = mapping === 'top' ? p.xz : select(onY, p.xz, select(onX, p.zy, p.xy));
      col = texture(tex.color, st); det = texture(tex.detail, st);
      const X = vec3(1, 0, 0), Y = vec3(0, 1, 0), Z = vec3(0, 0, 1);
      let world;
      if (mapping === 'top') world = planeNormal(det, strength, X, Z, Y);
      else {
        const top = planeNormal(det, strength, X, Z, vec3(0, sign(n.y), 0));
        const side = select(onX, planeNormal(det, strength, Z, Y, vec3(sign(n.x), 0, 0)), planeNormal(det, strength, X, Y, vec3(0, 0, sign(n.z))));
        world = select(onY, top, side);
      }
      material.normalNode = toView(world);
    }
    const tint = new THREE.Color(opts.tint ?? 0xffffff).multiplyScalar(opts.bright ?? 1);
    let color = col.rgb.mul(vec3(tint.r, tint.g, tint.b));
    let rough = mix(float(r0), float(r1), det.b);
    if (typeof opts.color === 'function') color = opts.color(color, { col, det, TSL }) || color;
    if (typeof opts.roughness === 'function') rough = opts.roughness(rough, { col, det, TSL }) || rough;
    material.colorNode = color;
    material.roughnessNode = rough;
    material.userData.ready = tex.ready;
    return material;
  }

  // Several sets in two array textures (one sample each per layer index): a blended material stays within the GPU's
  // sampler budget however many sets it mixes. Resolves to { color, detail, index: { set: layer } }.
  const arrays = new Map();
  function layers(list, size = sizeFor(quality)) {
    const key = list.join(',') + '@' + size;
    if (arrays.has(key)) return arrays.get(key);
    const promise = (async () => {
      const n = list.length, color = new Uint8Array(size * size * 4 * n), detail = new Uint8Array(size * size * 4 * n);
      await Promise.all(list.map(async (set, i) => {
        const [c, d] = await Promise.all(['c', 'n'].map(f => bitmap(stamped(new URL(`textures/${set}/${f}-${size}.webp`, BASE).href), true)));
        color.set(pixels(c, size), i * size * size * 4); detail.set(pixels(d, size), i * size * size * 4);
        c.close && c.close(); d.close && d.close();
      }));
      const make = (data, srgb) => {
        const t = new THREE.DataArrayTexture(data, size, size, n);
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.anisotropy = anisotropy(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true;
        return t;
      };
      return { color: make(color, true), detail: make(detail, false), index: Object.fromEntries(list.map((s, i) => [s, i])), size };
    })();
    arrays.set(key, promise);
    return promise;
  }
  // Whoever has taken such a pair over for good (and will dispose of it) says so: the next one to ask gets its own.
  function handOver(list, size = sizeFor(quality)) { arrays.delete(list.join(',') + '@' + size); }

  /* ---------- cheap noise ---------- */
  // A tileable value-noise texture (128², four periods, one per channel: r 8 cells, g 16, b 32, a 4), shared by every
  // shader that needs broad irregularity: one texture fetch costs far less than evaluating gradient noise per pixel.
  let noiseTex = null;
  function noise() {
    if (noiseTex) return noiseTex;
    const S = 128, data = new Uint8Array(S * S * 4), periods = [8, 16, 32, 4];
    const h = (i, j, c) => { let x = Math.imul(i * 73856093 ^ j * 19349663 ^ c * 83492791, 0x27d4eb2d); x ^= x >>> 15; x = Math.imul(x, 0x85ebca6b); x ^= x >>> 13; return ((x >>> 0) % 1000) / 999; };
    for (let c = 0; c < 4; c++) {
      const P = periods[c], cell = S / P;
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        const fx = x / cell, fy = y / cell, i = Math.floor(fx), j = Math.floor(fy), tx = fx - i, ty = fy - j;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const a = h(i % P, j % P, c), b = h((i + 1) % P, j % P, c), d = h(i % P, (j + 1) % P, c), e = h((i + 1) % P, (j + 1) % P, c);
        data[(y * S + x) * 4 + c] = Math.round(255 * (a + (b - a) * sx + (d - a) * sy + (a - b - d + e) * sx * sy));
      }
    }
    noiseTex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.UnsignedByteType);
    noiseTex.wrapS = noiseTex.wrapT = THREE.RepeatWrapping; noiseTex.magFilter = THREE.LinearFilter; noiseTex.minFilter = THREE.LinearMipmapLinearFilter;
    noiseTex.generateMipmaps = true; noiseTex.colorSpace = THREE.NoColorSpace; noiseTex.needsUpdate = true; noiseTex.name = 'noise';
    return noiseTex;
  }

  /* ---------- photographed skies ---------- */
  // scripts/landscape/sky.mjs output: equirectangular, the upper hemisphere and `span` degrees below the horizon, the
  // sun in the middle column, already tone mapped with the game's curve. sky(name) -> { texture, span, ready, sample }:
  // `sample` (once ready) is a small linear copy for image lighting ({ w, h, data: Float32Array rgb, row 0 = zenith })
  // and `horizon` the photo's mean colour just above the horizon (linear THREE.Color), for the fog.
  const skies = new Map();
  function sky(name, opts = {}) {
    const width = opts.width || (quality === 'low' ? 2048 : 4096), span = opts.span ?? 12, key = name + '@' + width;
    if (skies.has(key)) return skies.get(key);
    const t = new THREE.Texture();
    t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.flipY = false;
    t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.name = 'sky/' + name;
    const entry = { texture: t, span, width, sample: null, horizon: null, ready: null };
    const url = w => stamped(new URL(`textures/sky/${name}-${w}.webp`, BASE).href);
    entry.ready = Promise.all([
      bitmap(url(width), true).then(image => { t.image = image; t.needsUpdate = true; }),
      bitmap(url(2048), false).then(image => {
        const w = 512, h = Math.max(8, Math.round(w * image.height / image.width));
        const canvas = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
        const x = canvas.getContext('2d', { willReadFrequently: true }); x.drawImage(image, 0, 0, w, h);
        const px = x.getImageData(0, 0, w, h).data, data = new Float32Array(w * h * 3);
        const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        for (let i = 0; i < w * h; i++) {
          const c = untoneLinear(lin(px[i * 4]), lin(px[i * 4 + 1]), lin(px[i * 4 + 2]));
          data[i * 3] = c[0]; data[i * 3 + 1] = c[1]; data[i * 3 + 2] = c[2];
        }
        entry.sample = { w, h, data };
        // mean colour from 0.5 to 3 degrees above the horizon
        const row = e => Math.round((90 - e) / (90 + span) * (h - 1));
        let r = 0, g = 0, b = 0, n = 0;
        for (let y = row(3); y <= row(0.5); y++) for (let i = 0; i < w; i++) { const o = (y * w + i) * 3; r += data[o]; g += data[o + 1]; b += data[o + 2]; n++; }
        entry.horizon = new THREE.Color(r / n, g / n, b / n);
        image.close && image.close();
      })
    ]).then(() => entry).catch(error => { console.warn('[The Hollow] sky unavailable:', name, error); return null; });
    skies.set(key, entry);
    return entry;
  }

  // TSL: the linear radiance that shows as the display colour `c` (linear sRGB) after the game's ACES tone mapping at
  // `exposure`; inputs are clamped below `top` so near-white photo pixels do not explode into blooming suns.
  const M_OUT = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602).invert();
  const M_IN = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.076, 0.90834, 0.01566, 0.0284, 0.13383, 0.83777).invert();
  const rows = m => { const e = m.elements; return [vec3(e[0], e[3], e[6]), vec3(e[1], e[4], e[7]), vec3(e[2], e[5], e[8])]; };
  const [o0, o1, o2] = rows(M_OUT), [i0, i1, i2] = rows(M_IN);
  function untoneNode(c, { exposure = 1.12, top = 0.95 } = {}) {
    const { dot } = TSL;
    const v = vec3(dot(o0, c), dot(o1, c), dot(o2, c)).max(0).min(top);
    const a = v.mul(0.983729).sub(1), b = v.mul(0.432951).sub(0.0245786), k = v.mul(0.238081).add(0.000090537);
    const fit = b.negate().sub(sqrt(b.mul(b).sub(a.mul(k).mul(4)))).div(a.mul(2));
    return vec3(dot(i0, fit), dot(i1, fit), dot(i2, fit)).mul(0.6 / exposure).max(0);
  }

  // TSL: the photographed sky's display colour (linear sRGB) in the normalised direction `d`; `sun` is the direction the
  // level's sun shines from (the photo's sun is turned onto it).
  function skyNode(entry, d, sun) {
    const { atan, asin, fract, clamp } = TSL;
    const azSun = Math.atan2(sun.z, sun.x), span = entry.span * Math.PI / 180;
    const u = fract(atan(d.z, d.x).sub(azSun).div(Math.PI * 2).add(0.5));
    const e = asin(clamp(d.y, -1, 1));
    const v = float(1).sub(float(Math.PI / 2).sub(e).div(Math.PI / 2 + span));
    return texture(entry.texture, vec2(u, clamp(v, 0.002, 0.998))).level(0).rgb;
  }

  // Image lighting from a photographed sky (after sky(...).ready): an equirectangular HalfFloat map of linear radiance,
  // the photo above the horizon and `ground` (linear rgb) below it, turned so its sun lies along `sun`.
  function skyEnvironment(entry, sun, { width = 256, ground = [0.045, 0.04, 0.03], dim = 1 } = {}) {
    if (!entry || !entry.sample) return null;
    const W = width, H = width / 2, { w, h, data } = entry.sample, span = entry.span;
    const out = new Uint16Array(W * H * 4), half = THREE.DataUtils.toHalfFloat, azSun = Math.atan2(sun.z, sun.x);
    const at = (u, e) => {
      const x = Math.min(w - 1, Math.max(0, Math.floor(u * w))), y = Math.min(h - 1, Math.max(0, Math.round((90 - e) / (90 + span) * (h - 1))));
      const o = (y * w + x) * 3; return [data[o], data[o + 1], data[o + 2]];
    };
    for (let j = 0; j < H; j++) {
      const e = ((j + 0.5) / H - 0.5) * 180;
      for (let i = 0; i < W; i++) {
        const az = ((i + 0.5) / W - 0.5) * Math.PI * 2;
        const u = (((az - azSun) / (Math.PI * 2) + 0.5) % 1 + 1) % 1;
        let c = at(u, Math.max(e, 0.5));
        if (e < 0.5) {
          const k = Math.min(1, (0.5 - e) / 9), s = k * k * (3 - 2 * k);
          c = [c[0] + (ground[0] - c[0]) * s, c[1] + (ground[1] - c[1]) * s, c[2] + (ground[2] - c[2]) * s];
        }
        const o = (j * W + i) * 4;
        out[o] = half(c[0] * dim); out[o + 1] = half(c[1] * dim); out[o + 2] = half(c[2] * dim); out[o + 3] = half(1);
      }
    }
    const t = new THREE.DataTexture(out, W, H, THREE.RGBAFormat, THREE.HalfFloatType);
    t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace;
    t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; t.name = 'env/sky';
    return t;
  }

  /* ---------- sun shadow over a wide level ---------- */
  // A directional light's shadow following a point (the player): an orthographic box `range` metres either side, its
  // centre snapped to whole shadow-map texels so the edges do not crawl as you walk. set(mapSize, range) when the
  // quality tier changes; follow(x, y, z, sunDir) each frame.
  function sunShadow(light, opts = {}) {
    const cam = light.shadow.camera, right = new THREE.Vector3(), up = new THREE.Vector3(), at = new THREE.Vector3(), dir = new THREE.Vector3();
    let size = 0, range = 1, height = 1;
    return {
      get size() { return size; },
      // r: half the box across the sun; tall: half its height (by default r). Ground within r of the point covers
      // only r * sin(elevation) of the height seen from a low sun, so a low sun needs far less than r (sharper texels).
      set(mapSize, r, tall = r) {
        // (The picture itself stays the light's: it takes its new size when it is next drawn. All levels share one light, and the
        // surfaces of the next one ask for that picture: take it away here and they are built without any light at all.)
        if (mapSize !== size) { light.shadow.mapSize.set(mapSize, mapSize); light.shadow.needsUpdate = true; size = mapSize; }
        range = r; height = tall; cam.left = -r; cam.right = r; cam.top = tall; cam.bottom = -tall;
        cam.near = opts.near ?? 1; cam.far = opts.far ?? 420; cam.updateProjectionMatrix();
      },
      follow(x, y, z, sunDir) {
        dir.copy(sunDir).normalize(); right.set(0, 1, 0).cross(dir).normalize(); up.copy(dir).cross(right);
        const tx = 2 * range / Math.max(1, size), ty = 2 * height / Math.max(1, size);
        at.set(x, y, z);
        const a = at.dot(right), b = at.dot(up);
        at.addScaledVector(right, Math.round(a / tx) * tx - a).addScaledVector(up, Math.round(b / ty) * ty - b);
        light.target.position.copy(at); light.position.copy(at).addScaledVector(dir, opts.distance ?? 210);
        light.target.updateMatrixWorld(); light.updateMatrixWorld();
      }
    };
  }

  /* ---------- grass ---------- */
  // Clumps of curved blades on a grid that follows the camera, placed, bent and blown in the vertex shader (no work on
  // the CPU per frame). opts: count (grid side: count² clumps), cell (metres per clump), blades (per clump), height
  // (metres, tallest blade), density(w) -> float node 0..1 where grass grows (w: world xz node), color(w, h) -> vec3
  // albedo node per clump (h: a 0..1 random), sun { dir: uniform(Vector3), color: uniform(Color) } for light through the
  // blades, wind (metres of sway at the tips). update(x, z) moves the grid (cheap: two uniforms).
  function grass(opts = {}) {
    const { instanceIndex, uint, hash, sin, cos, step, smoothstep, length, time, uv: uvNode, positionLocal, varying, cameraPosition, pow, dot } = TSL;
    const N = opts.count || 96, cell = opts.cell || 0.38, B = opts.blades || 5, SEG = opts.segments || 3, H = opts.height || 0.5;
    // one clump, built once: blades round a small disc, each a tapered strip bent forward, tip to a point
    const pos = [], nrm = [], uvs = [], tint = [], index = [];
    let r = 0x2f6b1e; const rand = () => { r = (r * 1664525 + 1013904223) >>> 0; return r / 4294967296; };
    for (let b = 0; b < B; b++) {
      const face = rand() * Math.PI * 2, fx = Math.cos(face), fz = Math.sin(face), sx = -fz, sz = fx;
      const rr = Math.sqrt(rand()) * (opts.spread || 0.13), oa = rand() * Math.PI * 2, ox = Math.cos(oa) * rr, oz = Math.sin(oa) * rr;
      const h = H * (0.45 + 0.55 * rand()), wd = (opts.width || 0.007) * (0.8 + 0.6 * rand()), bend = 0.2 + 0.35 * rand(), base = pos.length / 3, bt = rand();
      for (let s = 0; s <= SEG; s++) {
        const t = s / SEG, y = h * t * (1 - 0.12 * t * bend), fwd = bend * h * t * t, half = wd * Math.pow(1 - t, 0.8);
        const cx = ox + fx * fwd, cz = oz + fz * fwd;
        if (s < SEG) {
          pos.push(cx - sx * half, y, cz - sz * half, cx + sx * half, y, cz + sz * half);
          nrm.push(fx, 0.3, fz, fx, 0.3, fz); uvs.push(0, t, 1, t); tint.push(bt, bt);
        } else { pos.push(cx, y, cz); nrm.push(fx, 0.3, fz); uvs.push(0.5, 1); tint.push(bt); }
      }
      for (let s = 0; s < SEG - 1; s++) { const a = base + s * 2; index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      const a = base + (SEG - 1) * 2; index.push(a, a + 1, a + 2);
    }
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('bladeTint', new THREE.Float32BufferAttribute(tint, 1));
    g.setIndex(index); g.instanceCount = N * N;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const origin = uniform(new THREE.Vector2(0, 0)), reach = N * cell * 0.5;
    const iz = instanceIndex.div(uint(N)), ix = instanceIndex.sub(iz.mul(uint(N)));
    const cx = ix.toFloat().add(origin.x), cz = iz.toFloat().add(origin.y);
    const seed = cx.add(16384).toUint().add(cz.add(16384).toUint().mul(uint(32768)));
    const h1 = hash(seed), h2 = hash(seed.add(uint(7919))), h3 = hash(seed.add(uint(15485))), h4 = hash(seed.add(uint(32452))), h5 = hash(seed.add(uint(49979)));
    const w = vec2(cx.add(h1).mul(cell), cz.add(h2).mul(cell));
    const density = opts.density ? opts.density(w) : float(1);
    const fade = float(1).sub(smoothstep(reach * 0.7, reach, length(w.sub(cameraPosition.xz))));
    const s = step(h5, density).mul(fade).mul(h4.mul(0.7).add(0.65)).mul(density.mul(0.45).add(0.55));
    const rot = h3.mul(Math.PI * 2), c = cos(rot), sn = sin(rot), p = positionLocal;
    const lx = p.x.mul(c).sub(p.z.mul(sn)), lz = p.x.mul(sn).add(p.z.mul(c));
    // wind: a travelling sway plus slow gusts rolling over the field, strongest at the tips
    const phase = w.x.mul(0.23).add(w.y.mul(0.17));
    // gusts: slow waves rolling across the field (two crossing sines, no noise: this runs for every vertex)
    const gust = sin(w.x.mul(0.07).add(w.y.mul(0.03)).sub(time.mul(0.9))).mul(sin(w.y.mul(0.05).sub(w.x.mul(0.02)).sub(time.mul(0.55)))).max(0);
    const sway = sin(time.mul(2.1).add(phase).add(h1.mul(6.28))).mul(0.3).add(sin(time.mul(0.8).add(phase.mul(0.41))).mul(0.45)).add(gust.mul(1.8));
    const tip = p.y.mul(p.y).div(H * H).mul(s).mul(opts.wind ?? 0.22).mul(sway);
    // physical only for its specular strength: blades seen edge on into a low sun must not shine like a wet floor
    const material = new THREE.MeshPhysicalNodeMaterial({ side: THREE.DoubleSide, roughness: 1, metalness: 0 });
    material.name = 'grass'; material.specularIntensityNode = float(opts.specular ?? 0.18);
    material.positionNode = vec3(w.x.add(lx.mul(s)).add(tip.mul(0.8)), p.y.mul(s), w.y.add(lz.mul(s)).add(tip.mul(0.55)));
    // the blade's facing, turned with the clump and rounded across its width (the side is the facing turned 90 degrees),
    // leaned toward the sky so the field shades as one surface with a sheen of blades in it
    const n = normalLocalFrom(TSL);
    const fx = n.x.mul(c).sub(n.z.mul(sn)), fz = n.x.mul(sn).add(n.z.mul(c)), across = uvNode().x.sub(0.5).mul(1.4);
    const bn = varying(vec3(fx.sub(fz.mul(across)), 0, fz.add(fx.mul(across))), 'vGrassBlade');
    // a blade has two sides: the one seen is lit as itself (the stored normal is the back's: the strip winds the other
    // way), so a blade with the sun behind it is dark from the front and lit from behind, never dark from both
    const nWorld = normalize(bn.mul(TSL.faceDirection.negate()).mul(opts.facing ?? 0.55).add(vec3(0, 1, 0)));
    material.normalNode = toView(nWorld);
    const albedo = varying(opts.color ? opts.color(w, h4) : vec3(0.09, 0.1, 0.04), 'vGrassColor');
    const v = uvNode().y, bt = TSL.attribute('bladeTint', 'float');
    // each blade its own shade, a few gone yellow; darker toward the root, where the clump shades itself
    const blade = mix(albedo, albedo.mul(vec3(1.3, 1.08, 0.55)), bt.mul(bt).mul(0.6)).mul(bt.mul(0.44).add(0.78));
    material.colorNode = blade.mul(v.mul(0.75).add(0.25));
    if (opts.sun) {
      const view = normalize(positionWorld.sub(cameraPosition));
      const back = pow(dot(view, opts.sun.dir).max(0), 3);
      material.emissiveNode = opts.sun.color.mul(albedo).mul(back.mul(v).mul(v).mul(opts.glow ?? 0.6));
    }
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'grass';
    return {
      mesh, material, count: N * N, cell, reach,
      update(x, z) { origin.value.set(Math.floor(x / cell) - (N >> 1), Math.floor(z / cell) - (N >> 1)); }
    };
  }

  return {
    get size() { return sizeFor(quality); },
    get quality() { return quality; },
    setQuality(q) { if (SIZES[q]) quality = q; },
    textures, surface, layers, handOver, untone: untoneLinear,
    preload(list, size) { for (const set of list) textures(set, size); },
    planeNormal, toView,
    sky, skyNode, untoneNode, skyEnvironment, sunShadow, grass, noise
  };
}

// The geometry normal attribute (local space), read directly: grass turns it itself.
const normalLocalFrom = TSL => TSL.attribute('normal', 'vec3');

if (typeof window !== 'undefined') window.HollowLandscape = { create, sizeFor, untoneLinear, SIZES };
