// HollowWeather: dynamic weather for The Hollow. Drizzle, rain and thunderstorms roll in and out on a seeded schedule;
// lightning strikes the land around the survivors, lights the clouds from inside, throws the fog back for a moment
// (whatever stands in it shows, a black shape against lit mist) and its thunder arrives as late as the distance says.
//
// The top half is pure rules (the weather's schedule, each strike's flash, the look it lends the level, the co-op frame)
// and runs in node for tests/weather.test.js. create() draws it on the game's scene with WebGPURenderer node materials:
//   - rain: camera-wrapped streaks moved entirely in the vertex stage (no per-frame CPU or buffer upload), one draw;
//   - splashes: ripples on the ground around the camera, recycled in the vertex stage, one draw (medium and high);
//   - clouds: a dome of scrolling storm cloud lit from inside by each flash, one draw;
//   - the bolt: a branching ribbon rebuilt once per strike (a few hundred vertices), one draw while it shows.
// No light is ever added or removed (that would rebuild every lit material): the flash bends the game's own hemisphere
// and moonlight levels, the fog and the film exposure through the game's look hook. Rain and thunder are synthesized.
// Flashes respect photosensitivity: at most three pulses inside a second, and one soft pulse with effects turned off.

/* ================================================================ rules */
const PHASES = Object.freeze(['calm', 'drizzle', 'rain', 'storm']);
// rain: drops drawn (0..1 of the pool); cloud: cover; fog: density multiplier; wind: 0..1; gap: seconds between strikes
// (none when null); last: how long the phase holds, seconds; next: [phase, weight] pairs.
const PHASE = Object.freeze({
  calm: Object.freeze({ rain: 0, cloud: .35, fog: 1, wind: .15, gap: null, last: [45, 90], next: [['drizzle', 1]] }),
  drizzle: Object.freeze({ rain: .28, cloud: .62, fog: 1.08, wind: .3, gap: [30, 60], last: [30, 55], next: [['rain', .7], ['calm', .3]] }),
  rain: Object.freeze({ rain: .62, cloud: .86, fog: 1.18, wind: .55, gap: [15, 32], last: [35, 70], next: [['storm', .62], ['drizzle', .38]] }),
  storm: Object.freeze({ rain: 1, cloud: 1, fog: 1.3, wind: 1, gap: [4.5, 12], last: [30, 60], next: [['rain', 1]] })
});
// What each level makes of the weather. rain: drops and splashes drawn; sky: clouds and bolts drawn; shelter: how much
// of it is heard through a roof (1 = all muffled); flash: how much a strike lights the level (light through windows);
// cloud: the most cover (The Eclipse keeps its sun in view); start: the weather on arrival; thunder: its loudness.
const OUTDOOR = Object.freeze({ rain: true, sky: true, shelter: 0, flash: 1, cloud: 1, start: 'rain', thunder: 1 });
const PROFILES = Object.freeze({
  outdoor: OUTDOOR,
  hollow: Object.freeze({ ...OUTDOOR, cloud: .6, start: 'drizzle', clear: Object.freeze([0, .4, -.917]) }),   // B2 The Eclipse: an afternoon going dark
  bloodeclipse: Object.freeze({ ...OUTDOOR, start: 'rain', clear: Object.freeze([0, .42, -1]) }),   // L3 keeps its eclipse in a tear in the cloud
  garden: OUTDOOR,
  graveyard: Object.freeze({ ...OUTDOOR, start: 'storm' }),
  // B1 indoors: the storm on the roof and the windows, a lesser flash through them.
  b1: Object.freeze({ rain: false, sky: false, shelter: .8, flash: .45, cloud: 0, start: 'rain', thunder: .85 }),
  // L5 under the hill: only the thunder comes down, slow and deep.
  heart: Object.freeze({ rain: false, sky: false, shelter: .96, flash: 0, cloud: 0, start: 'storm', thunder: .6 })
});
const profileFor = id => PROFILES[id] || PROFILES.b1;
const SOUND = 343, STRIKE_LIFE = 1.2, PULSE_LIMIT = 3, BOLT_REACH = 420;
// A strike's distance band: 15% close (the crack before the roll), half middling, the rest far (sheet lightning).
const BANDS = Object.freeze([[.15, 45, 110], [.65, 110, 300], [1, 300, 700]]);

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const finite = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
function rng(seed) {
  let a = seed >>> 0 || 1;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const span = (r, [a, b]) => a + (b - a) * r();
const thunderDelay = dist => Math.max(0, finite(dist, 0)) / SOUND;

// A strike's flash, from its seed: one to three return strokes (each a fast rise and an exponential fall), the first
// the brightest, spaced so no more than three land inside a second. effects=false: one soft stroke, a third as bright.
function strikePulses(seed, effects = true) {
  const r = rng(seed ^ 0x51ed27), n = effects ? 1 + Math.floor(r() * PULSE_LIMIT) : 1, out = [];
  let at = 0;
  for (let i = 0; i < n; i++) {
    out.push(Object.freeze({ at, peak: (i ? .55 + .35 * r() : 1) * (effects ? 1 : .35), decay: effects ? .055 + .05 * r() : .16 }));
    at += .09 + .12 * r();
  }
  return Object.freeze(out);
}
// Brightness of a flash `age` seconds in (0..~1.1): the strokes plus a dim afterglow in the cloud.
function flashAt(pulses, age) {
  if (!(age >= 0) || age > STRIKE_LIFE || !pulses || !pulses.length) return 0;
  let v = 0;
  for (const p of pulses) {
    const t = age - p.at; if (t < 0) continue;
    v += p.peak * (t < .012 ? t / .012 : Math.exp(-(t - .012) / p.decay));
  }
  return clamp(v + .12 * pulses[0].peak * Math.exp(-age / .35) * (age > .012 ? 1 : 0), 0, 1.4);
}
// How bright a strike reads from `dist` metres: close ones blind, far ones only glow in the cloud.
const strikeGain = dist => clamp(1.35 - finite(dist, 400) / 600, .22, 1.2);

// The look a level takes from the weather and the flash: multipliers and additions the game's look hook applies.
// state: {rain, cloud, fog}; flash: 0..~1.4 (already scaled by distance); profile: the level's.
function lookFor(state, flash, profile) {
  const p = profile || OUTDOOR, f = clamp(finite(flash, 0), 0, 1.4) * p.flash, rain = clamp(finite(state && state.rain, 0), 0, 1);
  const storm = clamp(finite(state && state.cloud, 0), 0, 1) * (p.sky ? 1 : 0);
  return {
    // thicker with rain outside, thrown back by the flash (things hiding in it show)
    fog: (p.rain ? finite(state && state.fog, 1) : 1) * (1 - .62 * clamp(f, 0, 1)),
    fogLift: clamp(f * .6, 0, .7),            // fog colour toward the flash's cold blue: shapes in it go black against it
    hemiDim: p.sky ? 1 - .22 * storm : 1,     // cloud cover takes some of the sky light
    hemiAdd: f * (p.sky ? .7 : .45),          // the flash fills the sky light (through windows indoors)
    moonAdd: p.sky ? f * 2.2 : 0,             // ...and comes down hard from above outside
    moonDim: p.sky ? 1 - .55 * storm : 1,     // the moon behind the cloud
    exposure: 1 + .16 * clamp(f, 0, 1.2)      // the eye takes it in a beat before it adapts
  };
}

// The weather over one level. Authoritative (solo or the co-op host): it moves through the phases on its own schedule
// and throws strikes. A guest's director only eases toward what the host's frames say.
function createDirector(options = {}) {
  const profile = options.profile || PROFILES.outdoor, r = rng(finite(options.seed, 1) ^ 0x9e3779b9);
  const s = { phase: PHASES.includes(options.start) ? options.start : profile.start, rain: 0, cloud: 0, fog: 1, wind: 0, windAngle: r() * Math.PI * 2 };
  let left = span(r, PHASE[s.phase].last), nextStrike = 0, time = 0, strikeId = 0, last = null, frozen = false;
  const target = () => PHASE[s.phase];
  const settle = () => { const T = target(); s.rain = T.rain; s.cloud = Math.min(T.cloud, profile.cloud); s.fog = T.fog; s.wind = T.wind; };
  const schedule = () => { const g = target().gap; nextStrike = g ? time + span(r, g) * (strikeId ? 1 : .35) : Infinity; };
  settle(); schedule();
  function pickNext() {
    const list = target().next; let k = r(), total = 0;
    for (const [, w] of list) total += w;
    k *= total;
    for (const [name, w] of list) { if ((k -= w) <= 0) return name; }
    return list[list.length - 1][0];
  }
  function setPhase(name) { if (!PHASES.includes(name)) return false; s.phase = name; left = span(r, PHASE[name].last); schedule(); return true; }
  // A strike around `anchor` (the host's survivor): a world position everyone hears from their own distance.
  function strike(anchor, opts = {}) {
    const a = anchor || { x: 0, z: 0 }, band = BANDS.find(b => r() <= b[0]) || BANDS[1];
    const dist = finite(opts.dist, band[1] + (band[2] - band[1]) * r()), ang = finite(opts.angle, r() * Math.PI * 2);
    last = Object.freeze({ id: ++strikeId, seed: (r() * 0x7fffffff) | 0, x: finite(a.x, 0) + Math.sin(ang) * dist, z: finite(a.z, 0) - Math.cos(ang) * dist, at: time });
    schedule();
    return last;
  }
  return {
    state: s, profile,
    get time() { return time; }, get lastStrike() { return last; },
    // dt seconds; anchor {x,z} for strikes; authoritative: run the schedule. Returns a new strike, or null.
    step(dt, anchor, authoritative = true) {
      dt = clamp(finite(dt, 0), 0, .25); time += dt;
      let fresh = null;
      if (authoritative && !frozen) {
        left -= dt; if (left <= 0) setPhase(pickNext());
        if (time >= nextStrike) fresh = strike(anchor);
      }
      // ease toward the phase: rain in ~6 s, cloud and fog in ~12 s, the wind in ~4 s
      const T = target(), k6 = 1 - Math.exp(-dt / 6), k12 = 1 - Math.exp(-dt / 12), k4 = 1 - Math.exp(-dt / 4);
      s.rain += (T.rain - s.rain) * k6; s.cloud += (Math.min(T.cloud, profile.cloud) - s.cloud) * k12; s.fog += (T.fog - s.fog) * k12; s.wind += (T.wind - s.wind) * k4;
      s.windAngle += dt * .006 * Math.sin(time * .05);
      return fresh;
    },
    setPhase, strike, settle,
    freeze(on) { frozen = !!on; },
    // The co-op frame (host -> guests): phase, wind angle, and the newest strike with its age in ms.
    frame() {
      const L = last;
      return [PHASES.indexOf(s.phase), Math.round(s.windAngle * 1000), L ? L.id : 0, L ? L.seed : 0, L ? Math.round(L.x * 10) : 0, L ? Math.round(L.z * 10) : 0, L ? Math.round((time - L.at) * 1000) : 0];
    },
    // A guest takes the host's frame: returns a strike the guest has not seen yet (to flash and thunder), or null.
    apply(frame) {
      if (!Array.isArray(frame) || frame.length < 7) return null;
      const ph = PHASES[frame[0] | 0]; if (ph && ph !== s.phase) { s.phase = ph; left = Infinity; }
      const wa = Number(frame[1]); if (Number.isFinite(wa)) s.windAngle = wa / 1000;
      const id = frame[2] | 0, age = Number(frame[6]) / 1000;
      if (id > strikeId && Number.isFinite(age) && age >= 0 && age < STRIKE_LIFE + 2) {
        strikeId = id;
        last = Object.freeze({ id, seed: frame[3] | 0, x: Number(frame[4]) / 10 || 0, z: Number(frame[5]) / 10 || 0, at: time - age });
        return last;
      }
      if (id > strikeId) strikeId = id;
      return null;
    },
    snapshot() { return { phase: s.phase, rain: +s.rain.toFixed(3), cloud: +s.cloud.toFixed(3), fog: +s.fog.toFixed(3), wind: +s.wind.toFixed(3), strikes: strikeId, next: Number.isFinite(nextStrike) ? +(nextStrike - time).toFixed(2) : null }; }
  };
}

// A strike's channel, from its seed: a jagged main stroke from the cloud to the ground with forks. Points are in a
// local frame (x across, y up, metres) scaled to `height`. Returns [{a:[x,y], b:[x,y], w}] segments, w = brightness.
function boltSegments(seed, height = 220, maxSegments = 150) {
  const r = rng(seed ^ 0x2545f491), segs = [];
  const walk = (x, y, len, dir, w, depth) => {
    const steps = Math.max(3, Math.round(len / (height / 28)));
    for (let i = 0; i < steps && segs.length < maxSegments; i++) {
      const dl = len / steps * (.7 + .6 * r());
      dir += (r() - .5) * .9; dir = clamp(dir, -1.15, 1.15) * .92;
      const nx = x + Math.sin(dir) * dl, ny = Math.max(0, y - Math.cos(dir) * dl);
      segs.push({ a: [x, y], b: [nx, ny], w });
      if (depth < 2 && r() < (depth ? .1 : .16) && segs.length < maxSegments - 8) walk(nx, ny, len * (.18 + .25 * r()) * (1 - i / steps), dir + (r() < .5 ? -1 : 1) * (.5 + .5 * r()), w * .45, depth + 1);
      x = nx; y = ny; if (y <= 0) break;
    }
    // the main stroke always finds the ground: the last of the way in one or two jagged steps
    while (depth === 0 && y > 0 && segs.length < maxSegments) {
      const ny = Math.max(0, y - height / 14), nx = x + (r() - .5) * height / 30;
      segs.push({ a: [x, y], b: [nx, ny], w }); x = nx; y = ny;
    }
  };
  walk(0, height, height * 1.12, (r() - .5) * .3, 1, 0);
  return segs;
}

/* ================================================================ drawing and sound */
const QUALITY = Object.freeze({
  low: Object.freeze({ drops: 700, splashes: 0, box: [18, 13, 18], width: .9 }),
  medium: Object.freeze({ drops: 2000, splashes: 96, box: [24, 16, 24], width: 1 }),
  high: Object.freeze({ drops: 3800, splashes: 192, box: [28, 18, 28], width: 1 })
});
const MAX_DROPS = 3800, MAX_SPLASH = 192, MAX_BOLT = 150, MAX_DRY = 4;
const tierOf = q => (Object.prototype.hasOwnProperty.call(QUALITY, q) ? q : 'medium');

class Live { constructor() { this.hold = -1; this.flash = 0; this.bolt = 0; this.age = 9; this.gain = 0; this.shelter = 0; this.cover = 1; this.time = 0; } }

function cloudTexture(THREE, size = 128) {
  const r = rng(0xc10d), data = new Uint8Array(size * size * 4);
  const layer = periods => {
    const out = new Float32Array(size * size); let amp = 1;
    for (const g of periods) {
      const lat = new Float32Array(g * g); for (let i = 0; i < lat.length; i++) lat[i] = r();
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * g, fy = y / size * g, xi = Math.floor(fx), yi = Math.floor(fy), u = fx - xi, w = fy - yi;
        const su = u * u * (3 - 2 * u), sw = w * w * (3 - 2 * w), x1 = (xi + 1) % g, y1 = (yi + 1) % g;
        const a = lat[yi * g + xi], b = lat[yi * g + x1], c = lat[y1 * g + xi], d = lat[y1 * g + x1];
        out[y * size + x] += (a + (b - a) * su + (c - a) * sw + (a - b - c + d) * su * sw) * amp;
      }
      amp *= .5;
    }
    let lo = Infinity, hi = -Infinity; for (const v of out) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < out.length; i++) out[i] = (out[i] - lo) / (hi - lo || 1);
    return out;
  };
  const a = layer([4, 8, 16, 32]), b = layer([8, 16, 32, 64]);
  for (let i = 0; i < size * size; i++) { data[i * 4] = a[i] * 255; data[i * 4 + 1] = b[i] * 255; data[i * 4 + 2] = 0; data[i * 4 + 3] = 255; }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
  tex.colorSpace = THREE.NoColorSpace; tex.needsUpdate = true;
  return tex;
}

function create(options) {
  options = options || {};
  const THREE = options.THREE || globalThis.THREE, TSL = options.TSL || globalThis.TSL, scene = options.scene, camera = options.camera;
  if (!THREE || !TSL || !scene || !camera) throw new Error('HollowWeather.create needs THREE, TSL, a scene and a camera.');
  const { Fn, attribute, uniform, uniformArray, varying, float, vec2, vec3, vec4, mix, smoothstep, step, max, min, exp, sin, fract,
    texture, positionLocal, cameraPosition, screenSize } = TSL;
  let quality = tierOf(options.quality), Q = QUALITY[quality], effects = options.effects !== false, disposed = false;
  let profile = PROFILES.outdoor, levelId = '', director = createDirector({ seed: 1, profile }), pulses = strikePulses(1, effects), strikeNow = null;
  const live = new Live(), disposables = [], meshes = [];
  const own = o => { disposables.push(o); return o; };
  const add = (mesh, order) => { mesh.frustumCulled = false; mesh.renderOrder = order; mesh.matrixAutoUpdate = false; mesh.updateMatrix(); scene.add(mesh); meshes.push(mesh); return mesh; };

  /* ---------- shared uniforms ---------- */
  const U = {
    time: uniform(0), rain: uniform(0), wet: uniform(0), flash: uniform(0), fogDensity: uniform(.02), ambient: uniform(.05),
    wind: uniform(new THREE.Vector3()), center: uniform(new THREE.Vector3()), box: uniform(new THREE.Vector3(...Q.box)),
    ground: uniform(0), torchPos: uniform(new THREE.Vector3()), torchDir: uniform(new THREE.Vector3(0, 0, -1)), torchOn: uniform(0),
    width: uniform(Q.width), cloud: uniform(0), cloudTint: uniform(new THREE.Color(.03, .035, .045)), boltDir: uniform(new THREE.Vector3(0, .3, -1).normalize()),
    clear: uniform(new THREE.Vector3(0, 1, 0)), clearOn: uniform(0), boltGlow: uniform(0), dryCount: uniform(0)
  };
  const dryA = [], dryB = [];
  for (let i = 0; i < MAX_DRY; i++) { dryA.push(new THREE.Vector4(1e6, 1e6, -1e6, -1e6)); dryB.push(new THREE.Vector4(-1e6, 0, 0, 0)); }
  const uDryA = uniformArray(dryA, 'vec4'), uDryB = uniformArray(dryB, 'vec4');
  const pixelSize = float(2 * Math.tan(THREE.MathUtils.degToRad(35))).div(max(screenSize.y, 1));
  const fogFade = d => { const k = d.mul(U.fogDensity); return exp(k.mul(k).negate()); };
  const fade = (lo, hi, x) => float(1).sub(smoothstep(lo, hi, x));
  const dry = P => {   // 0 inside a sheltered box (under its roof), 1 elsewhere
    let wet = float(1);
    for (let i = 0; i < MAX_DRY; i++) {
      const A = uDryA.element(i), B = uDryB.element(i);
      const inside = step(A.x, P.x).mul(step(P.x, A.z)).mul(step(A.y, P.z)).mul(step(P.z, A.w)).mul(step(P.y, B.x)).mul(step(float(i), U.dryCount.sub(.5)));
      wet = wet.mul(float(1).sub(inside));
    }
    return wet;
  };
  const torch = P => {
    const toP = P.sub(U.torchPos), d = max(toP.length(), .05);
    return smoothstep(.86, .95, toP.dot(U.torchDir).div(d)).mul(U.torchOn).div(d.mul(d).mul(.05).add(1));
  };
  const additive = () => own(new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: true }));

  /* ---------- rain: streaks wrapped around the camera, moved in the vertex stage ---------- */
  const rainGeo = own(new THREE.BufferGeometry());
  {
    const corner = new Float32Array(MAX_DROPS * 8), seeds = new Float32Array(MAX_DROPS * 16), idx = new Uint16Array(MAX_DROPS * 6), r = rng(0x5eed);
    for (let i = 0; i < MAX_DROPS; i++) {
      // w: the drop's rank, so a lighter rain draws the first share of the pool; spread so any share is even in space
      const sd = [r(), r(), r(), i / MAX_DROPS];
      corner.set([-1, 0, 1, 0, -1, 1, 1, 1], i * 8);
      for (let k = 0; k < 4; k++) seeds.set(sd, i * 16 + k * 4);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    rainGeo.setAttribute('corner', new THREE.BufferAttribute(corner, 2)); rainGeo.setAttribute('rSeed', new THREE.BufferAttribute(seeds, 4));
    rainGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    rainGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_DROPS * 12), 3));
  }
  const rainMat = additive();
  {
    const seed = attribute('rSeed', 'vec4'), corner = attribute('corner', 'vec2'), B = U.box, C = U.center;
    const speed = seed.x.mul(.3).add(.85).mul(9);
    const vel = vec3(U.wind.x, speed.negate(), U.wind.z);
    const base = seed.xyz.mul(B).add(vel.mul(U.time));
    const rel = fract(base.sub(C).div(B).add(.5)).sub(.5), wp = C.add(rel.mul(B));
    const dir = vel.normalize(), len = vel.length().mul(.038);
    const toCam = cameraPosition.sub(wp), depth = max(toCam.length(), .05);
    const side = dir.cross(toCam.div(depth)).normalize();
    const w = max(U.width.mul(.006), pixelSize.mul(depth).mul(.5));
    const on = step(seed.w, U.rain).mul(dry(wp)).mul(step(U.ground, wp.y));
    rainMat.positionNode = wp.add(side.mul(corner.x.mul(w).mul(on))).add(dir.mul(corner.y.mul(len).mul(on)));
    const edge = fade(.38, .5, max(max(rel.x.abs(), rel.y.abs()), rel.z.abs()));
    // thin streaks lose energy when they are wider than they should be (far ones, a pixel wide): keep the sum honest
    const thin = U.width.mul(.006).div(w).clamp(.2, 1);
    const light = U.ambient.add(torch(wp).mul(1.6)).add(U.flash.mul(1.4));
    const lum = light.mul(edge).mul(thin).mul(smoothstep(1.2, 3.2, depth)).mul(fogFade(depth)).mul(.55);
    const vLum = varying(lum, 'vRain'), vC = varying(corner, 'vRainC');
    rainMat.colorNode = Fn(() => {
      const across = float(1).sub(vC.x.mul(vC.x)), along = smoothstep(0, .35, vC.y).mul(fade(.65, 1, vC.y));
      return vec4(vec3(.72, .8, .92).mul(vLum.mul(across).mul(along)), 1);
    })();
  }
  const rainMesh = add(new THREE.Mesh(rainGeo, rainMat), 34); rainMesh.name = 'weather:rain';

  /* ---------- splashes: ripples on the ground, recycled in the vertex stage ---------- */
  const splashGeo = own(new THREE.BufferGeometry());
  {
    const corner = new Float32Array(MAX_SPLASH * 8), seeds = new Float32Array(MAX_SPLASH * 16), idx = new Uint16Array(MAX_SPLASH * 6), r = rng(0x5b1a5);
    for (let i = 0; i < MAX_SPLASH; i++) {
      const sd = [r(), r(), r(), i / MAX_SPLASH];
      corner.set([-1, -1, 1, -1, -1, 1, 1, 1], i * 8);
      for (let k = 0; k < 4; k++) seeds.set(sd, i * 16 + k * 4);
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    }
    splashGeo.setAttribute('corner', new THREE.BufferAttribute(corner, 2)); splashGeo.setAttribute('sSeed', new THREE.BufferAttribute(seeds, 4));
    splashGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    splashGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX_SPLASH * 12), 3));
  }
  const splashMat = additive();
  {
    const seed = attribute('sSeed', 'vec4'), corner = attribute('corner', 'vec2'), S = float(14);
    const cyc = U.time.mul(seed.z.mul(.8).add(1.4)).add(seed.w.mul(7.31)), k = cyc.floor(), ph = fract(cyc);
    const jx = fract(sin(k.mul(12.9898).add(seed.x.mul(78.233))).mul(43758.5453)), jz = fract(sin(k.mul(39.346).add(seed.y.mul(11.135))).mul(24634.6345));
    const C = U.center;
    const rel = fract(vec2(seed.x.add(jx), seed.y.add(jz)).add(C.xz.div(S).negate()).add(.5)).sub(.5);
    const wp = vec3(C.x.add(rel.x.mul(S)), U.ground.add(.02), C.z.add(rel.y.mul(S)));
    const on = step(seed.w, U.wet.mul(1.2).sub(.15)).mul(dry(vec3(wp.x, wp.y.add(.1), wp.z)));
    const radius = ph.mul(.16).add(.02).mul(on);
    splashMat.positionNode = wp.add(vec3(corner.x.mul(radius), 0, corner.y.mul(radius)));
    const depth = max(cameraPosition.sub(wp).length(), .1);
    const light = U.ambient.mul(1.6).add(torch(wp).mul(2)).add(U.flash.mul(1.2));
    const lum = light.mul(float(1).sub(ph).pow(2)).mul(fade(.3, .5, max(rel.x.abs(), rel.y.abs()))).mul(fogFade(depth)).mul(.5);
    const vLum = varying(lum, 'vSplash'), vC = varying(corner, 'vSplashC');
    splashMat.colorNode = Fn(() => {
      const d = vC.length(), ring = smoothstep(.55, .8, d).mul(fade(.82, 1, d));
      return vec4(vec3(.75, .82, .9).mul(vLum.mul(ring)), 1);
    })();
  }
  const splashMesh = add(new THREE.Mesh(splashGeo, splashMat), 33); splashMesh.name = 'weather:splashes';

  /* ---------- clouds: a dome of storm cloud, lit from inside by the flash ---------- */
  const cloudTex = own(cloudTexture(THREE));
  const cloudMat = own(new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, fog: false }));
  {
    const d = positionLocal.normalize(), h = d.y;
    const p = d.xz.div(max(h, .06).add(.18)).mul(.16), drift = vec2(U.wind.x, U.wind.z).mul(U.time).mul(.0016);
    const n = texture(cloudTex, p.add(drift)).r.mul(.66).add(texture(cloudTex, p.mul(2.7).sub(drift.mul(1.7)).add(.37)).g.mul(.34));
    const cover = smoothstep(float(1.02).sub(U.cloud.mul(.62)), float(1.3).sub(U.cloud.mul(.62)), n.add(.3));
    const hole = mix(float(1), smoothstep(.9, .975, d.dot(U.clear)).oneMinus().mul(.92).add(.08), U.clearOn);
    const alpha = cover.mul(smoothstep(-.02, .2, h)).mul(U.cloud).mul(hole).mul(.85);
    const toward = max(d.dot(U.boltDir), 0);
    const glow = toward.pow(12).mul(1.3).add(toward.pow(3).mul(.22)).add(.04).mul(U.boltGlow).mul(n.mul(.8).add(.4));
    const col = U.cloudTint.mul(n.mul(.7).add(.55)).add(vec3(.62, .68, .86).mul(glow));
    cloudMat.colorNode = vec4(col, alpha);
  }
  const cloudMesh = add(new THREE.Mesh(own(new THREE.SphereGeometry(440, 32, 10, 0, Math.PI * 2, 0, Math.PI * .56)), cloudMat), -9);
  cloudMesh.name = 'weather:clouds';

  /* ---------- the bolt: a branching ribbon, rebuilt once per strike ---------- */
  const boltGeo = own(new THREE.BufferGeometry()), boltPos = new Float32Array(MAX_BOLT * 4 * 3), boltAttr = new Float32Array(MAX_BOLT * 4 * 2);
  {
    const idx = new Uint16Array(MAX_BOLT * 6);
    for (let i = 0; i < MAX_BOLT; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    boltGeo.setIndex(new THREE.BufferAttribute(idx, 1));
    boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3).setUsage(THREE.DynamicDrawUsage));
    boltGeo.setAttribute('bolt', new THREE.BufferAttribute(boltAttr, 2).setUsage(THREE.DynamicDrawUsage));
    boltGeo.setDrawRange(0, 0);
  }
  const boltMat = additive(); boltMat.side = THREE.DoubleSide;
  {
    const b = varying(attribute('bolt', 'vec2'), 'vBolt');
    boltMat.colorNode = Fn(() => {
      const x = b.x.abs(), core = exp(x.mul(-9)).mul(5).add(exp(x.mul(-2.4)).mul(.5));
      return vec4(vec3(.78, .84, 1).mul(core.mul(b.y).mul(U.boltGlow)), 1);
    })();
  }
  const boltMesh = add(new THREE.Mesh(boltGeo, boltMat), 35); boltMesh.name = 'weather:bolt'; boltMesh.visible = false;

  const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _side = new THREE.Vector3(), _seg = new THREE.Vector3(), _cam = new THREE.Vector3();
  function buildBolt(st, from) {
    const dx = st.x - from.x, dz = st.z - from.z, dist = Math.hypot(dx, dz);
    if (!profile.sky || dist > BOLT_REACH || dist < 8) { boltGeo.setDrawRange(0, 0); boltMesh.visible = false; return dist; }
    const height = clamp(dist * .62, 90, 230), segs = boltSegments(st.seed, height, MAX_BOLT);
    // the channel's plane faces the survivor: x runs across their view of it
    _side.set(dz, 0, -dx).normalize();
    const width = clamp(dist * .006, .5, 2.6);
    let n = 0;
    for (const s of segs) {
      _a.set(st.x + _side.x * s.a[0], U.ground.value + s.a[1], st.z + _side.z * s.a[0]);
      _b.set(st.x + _side.x * s.b[0], U.ground.value + s.b[1], st.z + _side.z * s.b[0]);
      _seg.subVectors(_b, _a); _cam.set(from.x, from.y, from.z).sub(_a);
      _v.crossVectors(_seg, _cam).normalize().multiplyScalar(width * (s.w > .9 ? 3 : 2));
      const o = n * 12, q = n * 8;
      boltPos[o] = _a.x - _v.x; boltPos[o + 1] = _a.y - _v.y; boltPos[o + 2] = _a.z - _v.z;
      boltPos[o + 3] = _a.x + _v.x; boltPos[o + 4] = _a.y + _v.y; boltPos[o + 5] = _a.z + _v.z;
      boltPos[o + 6] = _b.x - _v.x; boltPos[o + 7] = _b.y - _v.y; boltPos[o + 8] = _b.z - _v.z;
      boltPos[o + 9] = _b.x + _v.x; boltPos[o + 10] = _b.y + _v.y; boltPos[o + 11] = _b.z + _v.z;
      boltAttr[q] = -1; boltAttr[q + 1] = s.w; boltAttr[q + 2] = 1; boltAttr[q + 3] = s.w; boltAttr[q + 4] = -1; boltAttr[q + 5] = s.w; boltAttr[q + 6] = 1; boltAttr[q + 7] = s.w;
      n++;
    }
    boltGeo.attributes.position.needsUpdate = true; boltGeo.attributes.bolt.needsUpdate = true;
    boltGeo.setDrawRange(0, n * 6); boltMesh.visible = true;
    return dist;
  }

  /* ---------- sound: the rain bed and the thunder ---------- */
  let audio = null, bed = null;
  function bedNodes() {
    if (bed || !audio) return bed;
    const { ac, out, noise } = audio;
    const src = ac.createBufferSource(); src.buffer = noise; src.loop = true;
    const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 420;
    const lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 7000;
    const g = ac.createGain(); g.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(out); src.start();
    bed = { src, lp, g };
    return bed;
  }
  function thunder(dist, seed, dir) {
    if (!audio) return;
    const { ac, out, noise } = audio, r = rng(seed ^ 0x7d0), now = ac.currentTime + thunderDelay(dist);
    const loud = clamp(1.25 - dist / 700, .18, 1) * profile.thunder, muffle = profile.shelter;
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null; if (pan) pan.pan.value = clamp(dir, -1, 1) * .7;
    const bus = ac.createGain(); bus.gain.value = 1; (pan ? (bus.connect(pan), pan) : bus).connect(out);
    const voice = (type, freq, q, at, peak, attack, hold) => {
      const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = .6 + .5 * r();
      const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq * (1 - .55 * muffle); f.Q.value = q;
      const g = ac.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(peak, at + attack);
      // the roll: a few irregular swells as the sound comes back off far cloud and hills
      let t = at + attack, v = peak;
      for (let i = 0; i < 5; i++) { t += hold * (.12 + .2 * r()); v *= .55 + .4 * r(); g.gain.linearRampToValueAtTime(v * (r() < .3 ? 1.6 : 1), t); }
      g.gain.exponentialRampToValueAtTime(.0005, t + hold * .5);
      s.connect(f); f.connect(g); g.connect(bus); s.start(at, r() * 2); s.stop(t + hold * .5 + .05);
    };
    if (dist < 160 && muffle < .9) voice('highpass', 1800, .5, now, .55 * loud * (1 - muffle), .004, .35);  // the crack
    voice('lowpass', 260 - dist * .15, .8, now + .02, .5 * loud, .08 + dist / 2500, 2.4 + dist / 180);         // the roll
    voice('lowpass', 70, .7, now + .05, .65 * loud, .2 + dist / 2000, 3 + dist / 150);                          // the body
  }

  /* ---------- per frame ---------- */
  const camPos = new THREE.Vector3(), camDir = new THREE.Vector3(), fogC = new THREE.Color(), FLASH_FOG = new THREE.Color(.13, .15, .22);
  const look = { fog: 1, fogLift: 0, hemiDim: 1, hemiAdd: 0, moonAdd: 0, moonDim: 1, exposure: 1 };
  function playStrike(st, delayAge) {
    strikeNow = st; pulses = strikePulses(st.seed, effects); live.age = Math.max(0, delayAge || 0);
    camera.getWorldPosition(camPos);
    const dist = buildBolt(st, camPos);
    live.gain = strikeGain(dist);
    U.boltDir.value.set(st.x - camPos.x, Math.min(260, Math.max(60, dist * .5)), st.z - camPos.z).normalize();
    // which ear: the strike's bearing against the camera's facing
    camera.getWorldDirection(camDir);
    const bx = (st.x - camPos.x) / (dist || 1), bz = (st.z - camPos.z) / (dist || 1);
    const pan = -(camDir.z * bx - camDir.x * bz);
    if (live.age < .5) thunder(dist, st.seed, pan);
    if (typeof options.onStrike === 'function') { try { options.onStrike({ dist, x: st.x, z: st.z, id: st.id }); } catch (e) { /* never the frame */ } }
    return dist;
  }

  const api = {
    PROFILES, PHASES,
    get director() { return director; }, get shelter() { return profile.shelter; },
    // A new level: its profile and seed; dry boxes [{x0,z0,x1,z1,roof}] where rain never falls (car interiors);
    // ground: the rain's floor height; profile: the level's own word on its weather, over the open sky's (see PROFILES).
    setLevel(id, seed, opts = {}) {
      levelId = String(id || ''); profile = opts.profile ? { ...OUTDOOR, ...opts.profile } : profileFor(levelId);
      director = createDirector({ seed: finite(seed, 1), profile, start: opts.start });
      strikeNow = null; live.age = 9; live.flash = 0; boltMesh.visible = false; boltGeo.setDrawRange(0, 0);
      api.setDry(opts.dry || []); U.ground.value = finite(opts.ground, 0);
      if (profile.clear) { U.clear.value.set(...profile.clear).normalize(); U.clearOn.value = 1; } else U.clearOn.value = 0;
      return director;
    },
    setDry(list, many = Array.isArray(list) ? list.length : 0) {
      const n = Math.min(MAX_DRY, many);
      for (let i = 0; i < MAX_DRY; i++) {
        const b = i < n ? list[i] : null;
        if (b) { dryA[i].set(b.x0, b.z0, b.x1, b.z1); dryB[i].x = finite(b.roof, 1e6); } else { dryA[i].set(1e6, 1e6, -1e6, -1e6); dryB[i].x = -1e6; }
      }
      U.dryCount.value = n;
    },
    setAudio(a) { if (a && a.ac && a.out && a.noise) audio = a; },
    // input: {anchor:{x,z} (the local survivor), authoritative, shelter 0..1, cover 0..1 (0 in a tunnel), wind:{x,z} extra
    // relative wind (a moving vehicle), torch:{on, position, direction}, ambient}
    update(dt, input = {}) {
      if (disposed) return null;
      dt = clamp(finite(dt, 0), 0, .1);
      const fresh = director.step(dt, input.anchor, input.authoritative !== false);
      if (fresh) playStrike(fresh, 0);
      const s = director.state;
      live.time += dt; live.age = live.hold >= 0 ? live.hold : live.age + dt; U.time.value = live.time;
      live.cover += (clamp(finite(input.cover, 1), 0, 1) - live.cover) * Math.min(1, dt * 3);
      live.shelter += (clamp(finite(input.shelter, profile.shelter), 0, 1) - live.shelter) * Math.min(1, dt * 4);
      const f = strikeNow ? flashAt(pulses, live.age) * live.gain : 0;
      live.flash = f; live.bolt = f;
      U.flash.value = f * live.cover; U.boltGlow.value = f * live.cover;
      if (boltMesh.visible && live.age > STRIKE_LIFE) boltMesh.visible = false;
      // rain: the drops drawn, the wind that slants them, the box that follows the camera
      const rainOn = profile.rain ? s.rain * live.cover : 0;
      U.rain.value = rainOn * (Q.drops / MAX_DROPS); U.wet.value = rainOn;
      const wx = Math.sin(s.windAngle) * s.wind * 3.2 + finite(input.wind && input.wind.x, 0), wz = Math.cos(s.windAngle) * s.wind * 3.2 + finite(input.wind && input.wind.z, 0);
      U.wind.value.set(clamp(wx, -16, 16), 0, clamp(wz, -16, 16));
      camera.getWorldPosition(camPos); camera.getWorldDirection(camDir);
      U.center.value.set(camPos.x + camDir.x * Q.box[0] * .25, camPos.y + Q.box[1] * .22, camPos.z + camDir.z * Q.box[2] * .25);
      const torch = input.torch;
      if (torch && torch.position) { U.torchPos.value.copy(torch.position); U.torchDir.value.copy(torch.direction); U.torchOn.value = torch.on ? 1 : 0; } else U.torchOn.value = 0;
      U.ambient.value = clamp(finite(input.ambient, .05), 0, .4);
      rainMesh.visible = rainOn > .002;
      splashMesh.visible = rainOn > .05 && Q.splashes > 0;
      splashGeo.setDrawRange(0, Q.splashes * 6);
      rainGeo.setDrawRange(0, Q.drops * 6);
      U.cloud.value = profile.sky ? s.cloud : 0; cloudMesh.visible = profile.sky && s.cloud > .02;
      cloudMesh.position.copy(camPos); cloudMesh.updateMatrix();
      // the sound of it: louder with the rain, dulled under a roof
      const b = bedNodes();
      if (b) {
        const n = audio.ac.currentTime, wet = (input.quiet ? 0 : 1) * clamp(s.rain, 0, 1) * (profile.rain || profile.shelter < .95 ? 1 : 0) * (1 - .5 * live.shelter) * (.4 + .6 * live.cover);
        b.g.gain.setTargetAtTime(wet * .09, n, .6); b.lp.frequency.setTargetAtTime(7000 - 5800 * live.shelter, n, .4);
      }
      Object.assign(look, lookFor(s, f, profile));
      return fresh;
    },
    // The look hook's modifier: {apply(look,dt)} for the game's ENV_MODS.
    modifier: {
      apply(L) {
        const fog = L.fog;
        if (fog) {
          fogC.copy(fog.color);
          if ('density' in fog) fog.density *= look.fog;
          fog.color.lerp(FLASH_FOG, look.fogLift);
          U.fogDensity.value = 'density' in fog ? fog.density : .02;
          U.cloudTint.value.copy(fogC).multiplyScalar(1.15).addScalar(.006);
        }
        if (L.hemi) L.setLight(L.hemi, L.hemi.userData.level * look.hemiDim + look.hemiAdd);
        if (L.moon && L.moon.visible) L.setLight(L.moon, L.moon.userData.level * look.moonDim + look.moonAdd);
        L.exposure *= look.exposure;
      }
    },
    // A host's frame for its guests, and a guest taking one.
    frame() { return director.frame(); },
    apply(frame) { const st = director.apply(frame); if (st) playStrike(st, director.time - st.at); return st; },
    // QA and tuning: force the phase, throw a strike now (dist metres, angle radians from north).
    force(phase) { const ok = director.setPhase(phase); if (ok) director.settle(); return ok; },
    strike(opts = {}) {
      camera.getWorldPosition(camPos); camera.getWorldDirection(camDir);
      if (!Number.isFinite(opts.angle)) opts = { ...opts, angle: Math.atan2(camDir.x, -camDir.z) + finite(opts.turn, 0) };
      const st = director.strike({ x: camPos.x, z: camPos.z }, opts); playStrike(st, 0); return st; },
    freeze(on) { director.freeze(on); },
    // QA: pin the current strike's flash at `age` seconds (null lets it run again)
    hold(age) { live.hold = Number.isFinite(age) && age >= 0 ? age : -1; },
    prewarm(on) {
      // stand-ins so the pipelines compile with the level, not at the first drop or bolt
      if (on) { rainMesh.visible = splashMesh.visible = cloudMesh.visible = true; boltMesh.visible = true; boltGeo.setDrawRange(0, 6); }
      else { boltMesh.visible = false; boltGeo.setDrawRange(0, 0); }
    },
    setQuality(q) { quality = tierOf(q); Q = QUALITY[quality]; U.box.value.set(...Q.box); U.width.value = Q.width; },
    setEffects(on) { effects = on !== false; },
    snapshot() {
      return { level: levelId, quality, ...director.snapshot(), flash: +live.flash.toFixed(3), shelter: +live.shelter.toFixed(2), cover: +live.cover.toFixed(2),
        drops: rainMesh.visible ? Math.round(U.rain.value * MAX_DROPS) : 0, splashes: splashMesh.visible ? Q.splashes : 0, clouds: cloudMesh.visible, bolt: boltMesh.visible,
        look: { fog: +look.fog.toFixed(3), hemiAdd: +look.hemiAdd.toFixed(3), moonAdd: +look.moonAdd.toFixed(3), exposure: +look.exposure.toFixed(3) } };
    },
    dispose() {
      if (disposed) return; disposed = true;
      for (const m of meshes) scene.remove(m);
      for (const d of disposables) d.dispose();
      if (bed) { try { bed.src.stop(); } catch (e) { /* already stopped */ } bed.g.disconnect(); bed = null; }
    }
  };
  return api;
}

const HollowWeather = Object.freeze({ PHASES, PHASE, PROFILES, QUALITY, profileFor, createDirector, strikePulses, flashAt, strikeGain, lookFor, thunderDelay, boltSegments, create });
if (typeof window !== 'undefined') window.HollowWeather = HollowWeather;
export default HollowWeather;
export { PHASES, PHASE, PROFILES, QUALITY, profileFor, createDirector, strikePulses, flashAt, strikeGain, lookFor, thunderDelay, boltSegments, create };
