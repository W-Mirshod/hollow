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
  const { texture, uv, positionWorld, normalWorldGeometry, cameraViewMatrix, vec2, vec3, vec4, float, mix, select, abs, max, sqrt, normalize, sign, normalMap } = TSL;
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

  return {
    get size() { return sizeFor(quality); },
    get quality() { return quality; },
    setQuality(q) { if (SIZES[q]) quality = q; },
    textures, surface, layers, untone: untoneLinear,
    preload(list, size) { for (const set of list) textures(set, size); },
    planeNormal, toView
  };
}

if (typeof window !== 'undefined') window.HollowLandscape = { create, sizeFor, untoneLinear, SIZES };
