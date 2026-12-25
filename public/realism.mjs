// The Hollow: realistic lighting layer. HollowRealism.create({ THREE, TSL, scene, camera, spot, quality, effects }) -> rl.
// Three things, all optional (the game runs the same without this module):
//  1. A projected flashlight cookie on the torch: a hot centre, the reflector's dark and bright rings, a soft rim and
//     a dim wide spill, with small dents and dust in the lens, the way a real torch paints a wall.
//  2. A height fog: the scene's own fog (colour and density stay owned by game.js / eclipse.js) plus a slow, patchy
//     ground mist that pools near the floor, and torch in-scattering so the beam turns the haze it passes through pale.
//  3. Shadow tuning per quality tier: the torch (normal bias against acne on curved bodies, softer filter at higher maps)
//     and, on high, the nearest ceiling lamp (setPracticals) casting real shadows of creatures and props across the room.
// Call rl.update(dt) once per frame and rl.setQuality(level) when the quality tier changes. No allocations per frame.

// The torch's cone: the cookie spans this half-angle; the bright core ends near CORE_ANGLE, the rest is spill.
export const TORCH_ANGLE = 0.6;
export const CORE_ANGLE = 0.3;

export const STATIC_LAYER = 5;
const TIERS = Object.freeze({
  // detail: noise in the mist. haze: torch in-scattering strength. radius: PCF radius in shadow-map texels.
  // lampShadow: shadow-map size of the nearest practical lamp (0 = the lamps cast none).
  low: Object.freeze({ detail: 0, haze: 0.035, radius: 1, normalBias: 0.03, lampShadow: 0 }),
  medium: Object.freeze({ detail: 1, haze: 0.045, radius: 2, normalBias: 0.025, lampShadow: 0 }),
  high: Object.freeze({ detail: 1, haze: 0.05, radius: 3, normalBias: 0.02, lampShadow: 512 })
});
const tierOf = q => (Object.prototype.hasOwnProperty.call(TIERS, q) ? q : 'medium');
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Seeded PRNG so the cookie and the mist are the same on every machine (and in tests).
function prng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Flashlight cookie as RGBA8 pixels (size x size). r = radius in the map, 0 at the beam axis, 1 at TORCH_ANGLE.
export function cookiePixels(size = 256) {
  const rand = prng(0x70c4), data = new Uint8Array(size * size * 4);
  const rc = Math.tan(CORE_ANGLE) / Math.tan(TORCH_ANGLE);   // core edge in map radius (~0.45)
  // Reflector dents: a few low harmonics around the ring; lens dust: soft dark specks inside the core.
  const harm = Array.from({ length: 5 }, (_, i) => ({ k: i + 2, a: (rand() - 0.5) * 0.05 / (i + 1), p: rand() * Math.PI * 2 }));
  const specks = Array.from({ length: 14 }, () => { const a = rand() * Math.PI * 2, d = Math.sqrt(rand()) * rc * 0.9; return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.008 + rand() * 0.022, k: 0.03 + rand() * 0.06 }; });
  const hx = 0.012, hy = -0.008;   // the hot spot sits a hair off-axis, like a real reflector
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const x = (i + 0.5) / size * 2 - 1, y = (j + 0.5) / size * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x);
    let dent = 0; for (const h of harm) dent += h.a * Math.sin(h.k * a + h.p);
    const q = r / rc * (1 + dent);   // core-relative radius, slightly wobbly
    // Core: hot centre falling to a plateau, a darker ring then the bright reflector ring at the rim.
    const hot = Math.exp(-((x - hx) ** 2 + (y - hy) ** 2) / (2 * (rc * 0.22) ** 2));
    // (art direction: a broad fall-off across the core and a long soft edge, so the beam reads as a real lens on a
    // wall instead of a flat stamped disc)
    let core = (0.74 + 0.26 * hot) * (1 - 0.22 * q * q);
    core -= 0.08 * Math.exp(-(((q - 0.74) / 0.07) ** 2));
    core += 0.1 * Math.exp(-(((q - 0.93) / 0.05) ** 2));
    core *= 1 - smooth(0.86, 1.28, q);
    // Spill: what the reflector misses, wide and dim, with a faint second ring.
    let spill = 0.24 * (1 - smooth(0.5, 1, r)) + 0.03 * Math.exp(-(((r - 0.7) / 0.05) ** 2));
    spill *= smooth(0.85, 1.1, q) * 0.6 + 0.4;
    let v = Math.max(core, spill);
    for (const s of specks) { const d = Math.hypot(x - s.x, y - s.y) / s.r; if (d < 1) v *= 1 - s.k * (1 - d * d); }
    v *= 1 - smooth(0.95, 1, r);   // nothing outside the map's circle
    v = Math.min(1, Math.max(0, v));
    // LED colour shift: the core rim runs a touch cool, the spill a touch warm (multiplies the torch's own colour).
    const rim = Math.exp(-(((q - 0.98) / 0.08) ** 2)), warm = smooth(0.95, 1.3, q);
    const cr = 1 - 0.05 * rim, cg = 1 - 0.02 * rim - 0.04 * warm, cb = 1 - 0.14 * warm;
    const o = (j * size + i) * 4;
    data[o] = Math.round(v * cr * 255); data[o + 1] = Math.round(v * cg * 255); data[o + 2] = Math.round(v * cb * 255); data[o + 3] = 255;
  }
  return data;
}

// Tileable value noise, two channels at different scales, for the drifting mist.
export function mistPixels(size = 64) {
  const rand = prng(0x5a17), data = new Uint8Array(size * size * 4);
  const layer = (g, amp, out) => {
    const lat = Array.from({ length: g * g }, rand);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const fx = x / size * g, fy = y / size * g, xi = Math.floor(fx), yi = Math.floor(fy), u = fx - xi, w = fy - yi;
      const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w), x1 = (xi + 1) % g, y1 = (yi + 1) % g;
      const a = lat[yi * g + xi], b = lat[yi * g + x1], c = lat[y1 * g + xi], d = lat[y1 * g + x1];
      out[y * size + x] += (a + (b - a) * su + (c - a) * sw + (a - b - c + d) * su * sw) * amp;
    }
  };
  const r = new Float32Array(size * size), g = new Float32Array(size * size);
  layer(4, 1, r); layer(8, 0.5, r); layer(16, 0.25, r);
  layer(8, 1, g); layer(16, 0.5, g); layer(32, 0.25, g);
  const norm = arr => { let lo = Infinity, hi = -Infinity; for (const v of arr) { lo = Math.min(lo, v); hi = Math.max(hi, v); } return v => (v - lo) / (hi - lo || 1); };
  const nr = norm(r), ng = norm(g);
  for (let i = 0; i < size * size; i++) { data[i * 4] = nr(r[i]) * 255; data[i * 4 + 1] = ng(g[i]) * 255; data[i * 4 + 2] = 0; data[i * 4 + 3] = 255; }
  return data;
}

// Ground mist density per metre at the floor, from the scene's fog density: thick indoor fog pools more mist.
export function mistFromFog(density) {
  const d = Number.isFinite(density) ? density : 0;
  return Math.min(0.18, Math.max(0, d * 4.5));
}

function create(o = {}) {
  const { THREE, TSL, scene, camera, spot } = o;
  if (!THREE || !TSL || !scene || !camera) throw new Error('HollowRealism.create needs { THREE, TSL, scene, camera }');
  const { Fn, output, vec2, vec3, vec4, float, uniform, texture, positionWorld, positionView, cameraPosition, mix, smoothstep, dot, min, varying } = TSL;
  let quality = tierOf(o.quality), effects = o.effects !== false, disposed = false, time = 0, mistOverride = null;

  // 1. flashlight cookie
  let cookie = null, spotWas = null;
  if (spot && spot.isSpotLight) {
    const size = 256;
    cookie = new THREE.DataTexture(cookiePixels(size), size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
    cookie.magFilter = THREE.LinearFilter; cookie.minFilter = THREE.LinearMipmapLinearFilter; cookie.generateMipmaps = true;
    cookie.wrapS = cookie.wrapT = THREE.ClampToEdgeWrapping; cookie.colorSpace = THREE.NoColorSpace; cookie.needsUpdate = true;
    spotWas = { map: spot.map, angle: spot.angle, penumbra: spot.penumbra, normalBias: spot.shadow.normalBias, radius: spot.shadow.radius };
    spot.map = cookie; spot.angle = TORCH_ANGLE; spot.penumbra = 0.08;
  }

  // 2. height fog with ground mist and torch in-scattering (replaces the renderer's plain FogExp2 node, reading it live)
  const mistTex = new THREE.DataTexture(mistPixels(64), 64, 64, THREE.RGBAFormat, THREE.UnsignedByteType);
  mistTex.wrapS = mistTex.wrapT = THREE.RepeatWrapping; mistTex.magFilter = mistTex.minFilter = THREE.LinearFilter;
  mistTex.generateMipmaps = false; mistTex.colorSpace = THREE.NoColorSpace; mistTex.needsUpdate = true;
  const U = {
    color: uniform(new THREE.Color(0, 0, 0)), density: uniform(0), mist: uniform(0), height: uniform(0.85), floor: uniform(0),
    detail: uniform(TIERS[quality].detail), time: uniform(0), torchDir: uniform(new THREE.Vector3(0, 0, -1)),
    torch: uniform(new THREE.Color(0, 0, 0)), coneIn: uniform(Math.cos(CORE_ANGLE * 0.55)), coneOut: uniform(Math.cos(CORE_ANGLE * 1.25)),
    reach: uniform(18), eyeMist: uniform(0)
  };
  const torchTint = spot ? spot.color.clone() : new THREE.Color(1, 0.94, 0.84);
  const mistAt = y => y.max(0).div(U.height).negate().exp();
  // Two builds of the same fog: with the drifting noise that makes the mist patchy, and (low tier, phones) without it,
  // which saves two texture reads per pixel. Swapping scene.fogNode changes the materials' cache key, so they rebuild.
  const makeFog = noisy => Fn(builder => {
    const viewZ = positionView.z.negate();
    const base = U.density.mul(U.density).mul(viewZ).mul(viewZ).negate().exp().oneMinus();
    const m = builder && builder.material;
    // Blended effects (sprites, beams, sparks) keep the plain fog they were authored for: mist and haze on their
    // quads would show the quads themselves.
    if (m && (m.transparent === true || (m.blending !== undefined && m.blending !== THREE.NormalBlending))) return vec4(mix(output.rgb, U.color, base), output.a);
    // The open worlds' own surfaces (material.clearAir) fill the whole picture: the same mist, even and without the torch's beam, for
    // two powers of e a pixel instead of six and two reads.
    if (m && m.clearAir) {
      // (material.airAtCorners: the same, for phones. How far off a thing is, is settled at its corners, and only how the mist
      // thins with height is worked out for the pixel, as x + y h + z h h: h, the root of how thick it lies there.)
      if (m.airAtCorners) {
        const far = U.density.mul(viewZ), k = U.mist.mul(positionView.length()).div(6), air = varying(vec3(far.mul(far).add(k.mul(U.eyeMist)), k.mul(U.eyeMist.sqrt()).mul(4), k), 'vAir'), h = positionWorld.y.sub(U.floor).max(0).div(U.height).mul(-.5).exp().toVar();
        return vec4(mix(output.rgb, U.color, air.z.mul(h).add(air.y).mul(h).add(air.x).negate().exp().oneMinus()), output.a);
      }
      const own = m.clearAir, low = (own.y || positionWorld.y).sub(U.floor).max(0).div(U.height).negate().exp().toVar(), lies = U.eyeMist.add(low).add(U.eyeMist.mul(low).sqrt().mul(4)).div(6), far = U.density.mul(own.z || viewZ).toVar();       // (a surface that knows its height and its way from the eye already says so)
      return vec4(mix(output.rgb, U.color, far.mul(far).add(U.mist.mul(lies).mul(own.far || positionView.length())).negate().exp().oneMinus()), output.a);
    }
    const toFrag = positionWorld.sub(cameraPosition), dist = toFrag.length().max(1e-3);
    const y0 = cameraPosition.y.sub(U.floor), y1 = positionWorld.y.sub(U.floor);
    const shape = mistAt(y0).add(mistAt(y0.add(y1).mul(0.5)).mul(4)).add(mistAt(y1)).div(6);
    let patchy = float(1);
    if (noisy) {
      const drift = vec2(U.time.mul(0.021), U.time.mul(0.013));
      const n1 = texture(mistTex, positionWorld.xz.mul(0.075).add(drift)).r;
      const n2 = texture(mistTex, cameraPosition.xz.add(positionWorld.xz).mul(0.06).sub(drift.mul(0.7))).g;
      patchy = mix(float(1), n1.add(n2).mul(0.85).add(0.15), U.detail);
    }
    const mistD = U.mist.mul(shape).mul(patchy);
    const total = base.oneMinus().mul(mistD.mul(dist).negate().exp()).oneMinus();
    // torch in-scattering: light from the beam scattered back by the haze it passes through, within the torch's reach
    const beam = smoothstep(U.coneOut, U.coneIn, dot(toFrag.div(dist), U.torchDir));
    const scatter = U.density.add(mistD).mul(min(dist, U.reach)).negate().exp().oneMinus().mul(beam);
    return vec4(mix(output.rgb, U.color, total).add(U.torch.mul(scatter)), output.a);
  })();
  const fogNodes = [null, null];
  const fogFor = q => { const k = TIERS[q].detail > 0 ? 1 : 0; return fogNodes[k] || (fogNodes[k] = makeFog(k === 1)); };
  const priorFogNode = scene.fogNode || null;
  let fogNode = fogFor(quality);
  scene.fogNode = fogNode;

  // 3. torch and lamp shadows
  // The nearest lamp's point shadow (high tier) sees only static casters, the walls and fittings under the level's
  // root (tagged onto STATIC_LAYER), so it is rendered once when the lamp moves or the level is rebuilt instead of six
  // passes every frame. Monsters and players still cast the torch's shadow.
  let lamps = [], staticRoot = null, staticSig = '', lampAt = new THREE.Vector3(Infinity, 0, 0), lampLit = false, lampRenders = 0;
  function applyShadows() {
    const t = TIERS[quality];
    if (spot && spot.shadow) {
      spot.shadow.normalBias = t.normalBias; spot.shadow.radius = t.radius;
      spot.shadow.camera.far = Math.max(spot.shadow.camera.far, 26);
    }
    // Only the first (nearest) lamp: a point shadow is six renders. castShadow stays fixed between tier changes, so
    // materials never recompile mid-play because a lamp went dark.
    lamps.forEach((l, i) => {
      const on = i === 0 && t.lampShadow > 0;
      if (on) {
        l.shadow.mapSize.set(t.lampShadow, t.lampShadow); l.shadow.bias = -0.002; l.shadow.normalBias = 0.035; l.shadow.radius = 2;
        l.shadow.camera.near = 0.15; l.shadow.camera.far = Math.max(4, l.distance || 13);
        if (staticRoot) { l.shadow.camera.layers.set(STATIC_LAYER); l.shadow.autoUpdate = false; l.shadow.needsUpdate = true; lampLit = false; }
        else l.shadow.camera.layers.set(0);
      } else l.shadow.camera.layers.set(0);
      l.castShadow = on;
    });
  }
  applyShadows();

  const _a = new THREE.Vector3(), _b = new THREE.Vector3();
  const rootSignature = () => staticRoot ? staticRoot.children.length + ':' + (staticRoot.children[0] ? staticRoot.children[0].id : 0) + ':' + (staticRoot.children.length ? staticRoot.children[staticRoot.children.length - 1].id : 0) : '';
  function tagStatic() { if (staticRoot) staticRoot.traverse(o => { if (o.isMesh && o.castShadow && !o.isSkinnedMesh) o.layers.enable(STATIC_LAYER); }); }
  const rl = {
    uniforms: U,
    tuning: { haze: TIERS[quality].haze, mistScale: 1 },
    get quality() { return quality; },
    update(dt) {
      if (disposed) return;
      if (Number.isFinite(dt) && dt > 0) time += Math.min(dt, 0.25);
      U.time.value = time;
      const f = scene.fog;
      if (f) { U.color.value.copy(f.color); U.density.value = f.isFogExp2 ? f.density : 0.012; }
      else { U.density.value = 0; }
      U.mist.value = (mistOverride == null ? mistFromFog(f && f.density) : mistOverride) * rl.tuning.mistScale;
      if (camera) U.eyeMist.value = Math.exp(-Math.max(0, camera.matrixWorld.elements[13] - U.floor.value) / U.height.value);
      // a lamp that is dark or hidden renders no shadow map (castShadow itself never flips mid-play)
      for (let i = 0; i < lamps.length; i++) {
        const l = lamps[i]; if (!l.castShadow) continue;
        const lit = l.visible && l.intensity > 0;
        if (!staticRoot) { l.shadow.autoUpdate = lit; continue; }
        l.shadow.autoUpdate = false;
        if (!lit) { lampLit = false; continue; }
        const sig = rootSignature();
        l.getWorldPosition(_a);
        if (sig !== staticSig) { tagStatic(); staticSig = sig; lampLit = false; }
        if (!lampLit || _a.distanceToSquared(lampAt) > 0.0004) { lampAt.copy(_a); lampLit = true; l.shadow.needsUpdate = true; lampRenders++; }
      }
      if (spot) {
        // A dark or hidden torch renders no 2048px shadow map (castShadow itself never flips mid-play).
        if (spot.castShadow && spot.shadow) spot.shadow.autoUpdate = !!(spot.visible && spot.intensity > 0);
        // beam axis in world space (the spot hangs off the camera and aims at its target)
        spot.getWorldPosition(_a); spot.target.getWorldPosition(_b);
        U.torchDir.value.subVectors(_b, _a).normalize();
        const level = spot.userData && Number.isFinite(spot.userData.level) ? spot.userData.level : spot.intensity > 0 ? 4 : 0;
        const k = Math.max(0, level / 4) * rl.tuning.haze * (effects ? 1 : 0.8);
        U.torch.value.setRGB(torchTint.r * k, torchTint.g * k, torchTint.b * k);
      }
    },
    setQuality(level) {
      quality = tierOf(level);
      U.detail.value = TIERS[quality].detail; rl.tuning.haze = TIERS[quality].haze;
      const next = fogFor(quality);
      if (next !== fogNode) { if (scene.fogNode === fogNode) scene.fogNode = next; fogNode = next; }
      applyShadows();
    },
    setEffects(on) { effects = on !== false; },
    // The game's practical (ceiling) point lights, nearest first, and the group that holds the level's static geometry
    // (optional; without it the nearest lamp's shadow is rendered every frame it is lit).
    setPracticals(list, root) {
      for (const l of lamps) { l.castShadow = false; l.shadow.camera.layers.set(0); }
      lamps = Array.isArray(list) ? list.filter(l => l && l.isPointLight && l.shadow) : [];
      staticRoot = root && root.isObject3D ? root : null; staticSig = '';
      applyShadows();
    },
    // Override the ground mist (density per metre at the floor; null = follow the fog) and its height falloff (m).
    setMist(density, height) {
      mistOverride = density == null ? null : Math.max(0, +density || 0);
      if (Number.isFinite(height) && height > 0) U.height.value = height;
    },
    snapshot() {
      return { quality, cookie: !!(spot && spot.map === cookie && cookie), torchAngle: spot ? +spot.angle.toFixed(3) : 0,
        heightFog: scene.fogNode === fogNode, mistNoise: fogNode === fogNodes[1], mist: +U.mist.value.toFixed(4), haze: rl.tuning.haze,
        shadowRadius: spot ? spot.shadow.radius : 0, normalBias: spot ? spot.shadow.normalBias : 0,
        lampShadows: lamps.filter(l => l.castShadow).length, lampShadowStatic: !!staticRoot, lampShadowRenders: lampRenders };
    },
    dispose() {
      if (disposed) return; disposed = true;
      if (scene.fogNode === fogNode) scene.fogNode = priorFogNode;
      for (const l of lamps) { l.castShadow = false; l.shadow.autoUpdate = true; l.shadow.camera.layers.set(0); } lamps = []; staticRoot = null;
      if (spot && spotWas) { if (spot.map === cookie) spot.map = spotWas.map; spot.angle = spotWas.angle; spot.penumbra = spotWas.penumbra; spot.shadow.normalBias = spotWas.normalBias; spot.shadow.radius = spotWas.radius; spot.shadow.autoUpdate = true; }
      if (cookie) cookie.dispose(); mistTex.dispose();
    }
  };
  rl.update(0);
  return rl;
}

if (typeof window !== 'undefined') window.HollowRealism = Object.freeze({ create, cookiePixels, mistPixels, mistFromFog, TORCH_ANGLE, CORE_ANGLE, STATIC_LAYER });
export default { create, cookiePixels, mistPixels, mistFromFog, TORCH_ANGLE, CORE_ANGLE, STATIC_LAYER };
