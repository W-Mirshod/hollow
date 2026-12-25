// The Hollow — cinematic post-processing for THREE.WebGPURenderer (WebGPU or its WebGL2 fallback), built on TSL.
// HollowPostFX.create({ renderer, scene, fpScene, camera, quality }) -> fx. Call fx.render(dt) instead of renderer.render().
// low = direct render (no pipeline); medium = HDR pass + half-res bloom + filmic grade + lens; high = + full bloom, lens dirt,
// FXAA + contrast-adaptive sharpening (RCAS), half-res ground-truth ambient occlusion (GTAO) on the world, camera motion
// blur and an aim-down-sights focus, with the viewmodel drawn into its own target (so neither blur ever smears the gun).
// The grade is the art direction's (looks.js): lift/gamma/gain, split tone, black crush and a saturation that spares reds.
// All of it is uniforms: changing the look, the level or the moon never compiles a shader.
import { RenderPipeline, RenderTarget, HalfFloatType, DataTexture, RGBAFormat, RGFormat, RedFormat, UnsignedByteType, LinearFilter, NearestFilter, ClampToEdgeWrapping,
  RepeatWrapping, Vector2, Vector3, Matrix3, Matrix4, AgXToneMapping, NeutralToneMapping, NodeUpdateType, Color } from 'three/webgpu';
import { Fn, If, Loop, PassNode, float, vec2, vec3, vec4, uvec2, ivec2, uniform, uv, texture, textureLoad, textureSize, screenCoordinate, mix, smoothstep,
  clamp, max, min, dot, cross, length, normalize, select, sin, acos, sqrt, floor, exp, exp2, step, hash, rand, abs, rtt, interleavedGradientNoise, acesFilmicToneMapping,
  agxToneMapping, neutralToneMapping, sRGBTransferOETF, pow } from 'three/tsl';

// The page's stamp for the file, so that it comes from the same download as the preload in index.html.
const { bloom, PASSES: BLOOM_PASSES } = await import(window.HollowStamp ? window.HollowStamp('./bloom.mjs', new URL(import.meta.url).search) : './bloom.mjs');

// bloomScale = bloom resolution vs. the drawing buffer, capped so the bloom chain never exceeds bloomMax pixels wide.
// ao: GTAO at aoScale of the drawing buffer (occlusion() below), then a 3x3 depth-aware blur that cancels its noise tile.
// sharpen: RCAS after FXAA, in the last pass. blur: taps of the camera motion blur and the aim focus (0 = off; both need the split viewmodel).
const TIERS = {
  medium: { bloomScale: 0.5, bloomMax: 960, aa: false, dirt: false, ao: false, sharpen: false, blur: 0 },
  high: { bloomScale: 0.5, bloomMax: 1920, aa: true, dirt: true, ao: true, aoScale: 0.5, sharpen: true, blur: 8 }
};
// Motion blur: the shutter is open for this long (seconds) whatever the frame rate, so 30 and 144 FPS smear alike; a
// camera turn faster than CUT_ANGLE in one frame is a cut (respawn, teleport, a new level) and is not blurred.
const SHUTTER = 1 / 110, CUT_ANGLE = 0.5, BLUR_MAX = 0.045;
const TONEMAPS = { aces: acesFilmicToneMapping, agx: agxToneMapping, neutral: neutralToneMapping };
const LUMA = vec3(0.2126, 0.7152, 0.0722);

// World pass that also draws the first-person viewmodel into the same HDR target after clearing only depth:
// exactly the direct path (render world, clearDepth, render fpScene) but feeding one texture into the post chain.
// split: the viewmodel goes into its own target (cleared transparent) so the world's depth stays whole for GTAO;
// the chain composites it over the world. Without split it is drawn over the world in the same target after clearing depth.
class ViewmodelPassNode extends PassNode {
  static get type() { return 'ViewmodelPassNode'; }
  constructor(scene, fpScene, camera, options, split) {
    super(PassNode.COLOR, scene, camera, options); this.fpScene = fpScene || null;
    this.fpTarget = split && this.fpScene ? new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: true }) : null;
    if (this.fpTarget) this.fpTarget.texture.name = 'viewmodel';
  }
  setSize(width, height) {
    super.setSize(width, height);
    if (this.fpTarget) this.fpTarget.setSize(this.renderTarget.width, this.renderTarget.height);
  }
  updateBefore(frame) {
    super.updateBefore(frame);
    if (!this.fpScene) return;
    const r = frame.renderer, rt = r.getRenderTarget(), mrt = r.getMRT();
    const ac = r.autoClear, acc = r.autoClearColor, acd = r.autoClearDepth, acs = r.autoClearStencil;
    r.setMRT(null);
    if (this.fpTarget) {
      const alpha = r.getClearAlpha(); r.getClearColor(_clear);
      r.setClearColor(0x000000, 0); r.setRenderTarget(this.fpTarget);
      r.autoClear = true; r.autoClearColor = true; r.autoClearDepth = true; r.autoClearStencil = true;
      r.render(this.fpScene, this.camera);
      r.setClearColor(_clear, alpha);
    } else {
      r.setRenderTarget(this.renderTarget);
      r.autoClear = true; r.autoClearColor = false; r.autoClearDepth = true; r.autoClearStencil = true;
      r.render(this.fpScene, this.camera);
    }
    r.setRenderTarget(rt); r.setMRT(mrt);
    r.autoClear = ac; r.autoClearColor = acc; r.autoClearDepth = acd; r.autoClearStencil = acs;
  }
  dispose() { super.dispose(); if (this.fpTarget) this.fpTarget.dispose(); }
}
const _clear = new Color();

// three refreshes passes once per animation frame (its own rAF tick); refresh them once per fx.render() call instead,
// so a second render within one frame (tests, on-demand redraws) never composites a stale world, bloom or AA input.
function oncePerRender(node, ctx) {
  const update = node.updateBefore.bind(node);
  let seen = -1;
  node.updateBeforeType = NodeUpdateType.OBJECT;
  node.updateBefore = frame => { if (seen !== ctx.serial) { seen = ctx.serial; update(frame); } };
  return node;
}

// Procedural lens grime (no external assets): soft smudges, a few bokeh rings and finger smears.
function makeDirtTexture() {
  const w = 256, h = 144, acc = new Float32Array(w * h);
  let s = 90217; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  const splat = (cx, cy, rad, a, ring) => {
    for (let y = Math.max(0, cy - rad | 0); y <= Math.min(h - 1, cy + rad + 1 | 0); y++)
      for (let x = Math.max(0, cx - rad | 0); x <= Math.min(w - 1, cx + rad + 1 | 0); x++) {
        const d = Math.hypot(x - cx, y - cy) / rad; if (d >= 1) continue;
        const v = (1 - d * d) ** 2, e = (d - 0.82) * 9; acc[y * w + x] += a * (ring ? v * 0.35 + Math.exp(-e * e) * 0.65 : v);
      }
  };
  for (let i = 0; i < 70; i++) splat(r() * w, r() * h, 3 + r() * r() * 26, 0.06 + r() * 0.3, r() < 0.25);
  for (let i = 0; i < 6; i++) {
    const x = r() * w, y = r() * h, a = r() * Math.PI, len = 18 + r() * 50;
    for (let k = 0; k < len; k += 1.5) splat(x + Math.cos(a) * k, y + Math.sin(a) * k + Math.sin(k * 0.15) * 3, 2.5 + r() * 2, 0.035, false);
  }
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { const v = Math.min(1, acc[i]) * 255; data[i * 4] = v; data[i * 4 + 1] = v * 0.94; data[i * 4 + 2] = v * 0.86; data[i * 4 + 3] = 255; }
  const tex = new DataTexture(data, w, h, RGBAFormat, UnsignedByteType);
  tex.magFilter = tex.minFilter = LinearFilter; tex.wrapS = tex.wrapT = ClampToEdgeWrapping; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
}

// A picture between two passes. Graded colours are finished display values between 0 and 1 (grain and dither go on last), so
// ten bits a channel hold them as well as half floats do, at half the memory traffic; and none of these passes needs a depth.
function between(node, ctx, options) {
  const t = rtt(node, null, null, { depthBuffer: false, ...options });
  if (!options) t.renderTarget.texture.internalFormat = ctx.renderer.backend && ctx.renderer.backend.isWebGPUBackend ? 'rgb10a2unorm' : 'RGB10_A2';
  return oncePerRender(t, ctx);
}

// Ground-truth ambient occlusion (Jimenez et al. 2016) as three's GTAONode works it out at 8 samples: three slices, three steps
// each way, turned from pixel to pixel by a 5x5 tile. The same sums, but for a plain perspective lens, where a view position is
// a ray times a distance and a step along a slice is a straight step on the screen: no matrix per sample, no loop.
// Gives (how open, how far away in metres), so that the blur after it reads one picture and not the depth a second time.
const AO_RADIUS = 0.6, AO_THICKNESS = 1.2, AO_POWER = 1.1, AO_STEPS = 3, AO_SLICES = [[1, 0], [0.5, Math.sqrt(0.75)], [-0.5, Math.sqrt(0.75)]];
let turnTile = null;
function turns() {
  if (turnTile) return turnTile;
  // a magic square of 5 (the siamese way): every row, column and diagonal of the tile holds an even spread of turns
  const n = 5, sq = new Array(n * n).fill(0), data = new Uint8Array(n * n * 4);
  for (let num = 1, i = n >> 1, j = n - 1; num <= n * n;) {
    if (i === -1 && j === n) { j = n - 2; i = 0; } else { if (j === n) j = 0; if (i < 0) i = n - 1; }
    if (sq[i * n + j]) { j -= 2; i++; continue; }
    sq[i * n + j] = num++; j++; i--;
  }
  sq.forEach((m, k) => { const a = 2 * Math.PI * m / (n * n); data.set([(Math.cos(a) * 0.5 + 0.5) * 255, (Math.sin(a) * 0.5 + 0.5) * 255, 127, 255], k * 4); });
  turnTile = new DataTexture(data, n, n); turnTile.magFilter = turnTile.minFilter = NearestFilter; turnTile.wrapS = turnTile.wrapT = RepeatWrapping; turnTile.needsUpdate = true;
  return turnTile;
}
const occlusion = (depthTex, I) => Fn(() => {
  const at = uv(), lens = I.tanHalf, away = d => I.near.mul(I.far).div(I.far.sub(I.far.sub(I.near).mul(d)));
  const ray = q => vec3(q.x.mul(2).sub(1).mul(lens.x), float(1).sub(q.y.mul(2)).mul(lens.y), -1);
  const g = depthTex.gather().sample(at), d = min(min(g.x, g.y), min(g.z, g.w)).toVar(), out = vec2(1, I.far).toVar();
  If(d.lessThan(1), () => {
    const w = away(d).toVar(), P = ray(at).mul(w).toVar(), V = normalize(P.negate()).toVar();
    // the surface's own direction, from whichever neighbours lie on the same surface
    const size = vec2(textureSize(textureLoad(depthTex.value))).toVar(), px = vec2(1).div(size).toVar(), p = ivec2(at.mul(size)).toVar(), raw = (x, y) => textureLoad(depthTex.value, p.add(ivec2(x, y))).x;
    const c0 = raw(0, 0).toVar(), l1 = raw(-1, 0).toVar(), r1 = raw(1, 0).toVar(), b1 = raw(0, 1).toVar(), t1 = raw(0, -1).toVar(), off = (a, b) => abs(a.mul(2).sub(b).sub(c0));
    const left = off(l1, raw(-2, 0)).lessThan(off(r1, raw(2, 0))).toVar(), below = off(b1, raw(0, 2)).lessThan(off(t1, raw(0, -2))).toVar(), C = ray(at).mul(away(c0)).toVar();
    const dx = ray(vec2(at.x.add(select(left, px.x.negate(), px.x)), at.y)).mul(away(select(left, l1, r1))).sub(C).mul(select(left, float(-1), float(1)));
    const dy = ray(vec2(at.x, at.y.add(select(below, px.y, px.y.negate())))).mul(away(select(below, b1, t1))).sub(C).mul(select(below, float(-1), float(1)));
    const N = normalize(cross(dx, dy)).toVar(), NV = dot(N, V).toVar(), sum = float(0).toVar();
    const turn = normalize(textureLoad(turns(), ivec2(screenCoordinate.x.toInt().mod(5), I.aoHeight.sub(1).sub(screenCoordinate.y.floor()).toInt().mod(5))).xy.mul(2).sub(1)).toVar();
    const jitter = interleavedGradientNoise(screenCoordinate.xy.add(1)).add(rand(at.mul(2).sub(1))).toVar(), reach = vec2(AO_RADIUS / 2).div(lens.mul(w)).mul(vec2(1, -1)).toVar(), home = floor(at.mul(size)).toVar();
    for (const [c, s] of AO_SLICES) {
      const dir = vec2(turn.x.mul(c).sub(turn.y.mul(s)), turn.y.mul(c).add(turn.x.mul(s))).toVar();
      const B = normalize(vec3(dir.y.mul(V.z), dir.x.mul(V.z).negate(), dir.x.mul(V.y).sub(dir.y.mul(V.x)))).toVar(), NT = dot(N, cross(B, V)).toVar();
      const len = sqrt(NT.mul(NT).add(NV.mul(NV))).max(1e-4).toVar(), nSin = NT.div(len).toVar(), nCos = clamp(NV.div(len), 0, 1).toVar();
      const high = vec2(nSin, nSin.negate()).toVar(), along = dir.mul(reach).toVar();      // (cosines of the two horizons)
      for (let j = 1; j <= AO_STEPS; j++) {
        const t = jitter.add(j).div(AO_STEPS).toVar(), step = along.mul(t.mul(t)).toVar();
        for (const side of ['x', 'y']) {
          const q = (side === 'x' ? at.add(step) : at.sub(step)).toVar(), to = ray(q).mul(away(depthTex.sample(q).x)).sub(P).toVar(), far = length(to).max(1e-4).toVar();
          const near = min(far.div(AO_RADIUS), 1), seen = floor(q.mul(size)).notEqual(home).any().and(abs(q.sub(0.5)).lessThan(vec2(0.5)).all()).and(abs(to.z).lessThan(AO_THICKNESS));
          high[side].assign(select(seen, mix(max(high[side], dot(V, to).div(far)), high[side], near.mul(near)), high[side]));
        }
      }
      // The inner integral in closed form (their equation 7), the two horizons h and the normal's angle g in the slice:
      // -cos(2h - g) + cos g + 2h sin g, with cos 2h and sin 2h taken from cos h instead of two more cosines.
      const cs = clamp(high, -1, 1).toVar(), h = acos(cs).toVar(), sn = sqrt(vec2(1).sub(cs.mul(cs)));
      const c2 = cs.mul(cs).mul(2).sub(1), s2 = cs.mul(sn).mul(2).toVar();
      sum.addAssign(len.mul(nCos.mul(float(2).sub(c2.x).sub(c2.y)).add(nSin.mul(h.y.sub(h.x).mul(2).sub(s2.y).add(s2.x)))));
    }
    out.assign(vec2(pow(clamp(sum.div(4 * AO_SLICES.length), 0, 1), AO_POWER), w));
  });
  return vec4(out, 0, 1);
})();

// FXAA 3.11's search as three's FXAANode has it (same thresholds, same steps), but whole texels are fetched and not filtered, the
// corners only where there is an edge at all, and each side of the search stops the moment it has found its end.
const FXAA_STEPS = [1.5, 2, 2, 2, 4], FXAA_GUESS = 8;
const fxaa = tex => Fn(() => {
  const p = ivec2(screenCoordinate.xy).toVar(), size = vec2(textureSize(textureLoad(tex.value))).toVar(), last = ivec2(size).sub(1).toVar(), luma = c => dot(c.rgb, vec3(0.3, 0.59, 0.11));
  const at = (x, y) => luma(textureLoad(tex.value, clamp(p.add(ivec2(x, y)), ivec2(0), last))).toVar(), here = textureLoad(tex.value, p).rgb.toVar(), m = luma(here).toVar();
  const n = at(0, -1), e = at(1, 0), s = at(0, 1), w = at(-1, 0), high = max(max(max(n, s), max(e, w)), m).toVar(), range = high.sub(min(min(min(n, s), min(e, w)), m)).toVar();
  If(range.greaterThanEqual(max(0.0312, high.mul(0.063))), () => {
    const ne = at(1, -1), nw = at(-1, -1), se = at(1, 1), sw = at(-1, 1);
    const f = smoothstep(0, 1, clamp(abs(n.add(e).add(s).add(w).mul(2).add(ne).add(nw).add(se).add(sw).div(12).sub(m)).div(range), 0, 1)).toVar();
    const bend = (a, b, mid) => abs(a.add(b).sub(mid.mul(2)));
    const flat = bend(s, n, m).mul(2).add(bend(se, ne, e)).add(bend(sw, nw, w)).greaterThanEqual(bend(e, w, m).mul(2).add(bend(se, sw, s)).add(bend(ne, nw, n))).toVar();
    const plus = select(flat, s, e).toVar(), minus = select(flat, n, w).toVar(), up = abs(plus.sub(m)).toVar(), down = abs(minus.sub(m)).toVar(), back = up.lessThan(down).toVar();
    const px = vec2(1).div(size).toVar(), over = select(back, float(-1), float(1)).mul(select(flat, vec2(0, px.y), vec2(px.x, 0))).toVar(), along = select(flat, vec2(px.x, 0), vec2(0, px.y)).toVar();
    const edge = m.add(select(back, minus, plus)).mul(0.5).toVar(), enough = max(up, down).mul(0.25).toVar(), from = screenCoordinate.xy.mul(px).add(over.mul(0.5)).toVar();
    // how far (in pixels) the edge runs on one way, and how bright it is where it ends
    const run = way => {
      const far = float(1).toVar(), d = luma(tex.sample(from.add(along.mul(way))).level(0)).sub(edge).toVar(), going = abs(d).lessThan(enough).toVar();
      for (const k of FXAA_STEPS) If(going, () => { far.addAssign(k); d.assign(luma(tex.sample(from.add(along.mul(far.mul(way)))).level(0)).sub(edge)); going.assign(abs(d).lessThan(enough)); });
      far.addAssign(select(going, float(FXAA_GUESS), float(0)));
      return { far, d };
    };
    const a = run(1), b = run(-1), nearer = a.far.lessThanEqual(b.far), end = select(nearer, a.d, b.d).greaterThanEqual(0);
    const blend = select(end.equal(m.sub(edge).greaterThanEqual(0)), float(0), float(0.5).sub(min(a.far, b.far).div(a.far.add(b.far))));
    here.assign(tex.sample(screenCoordinate.xy.mul(px).add(over.mul(max(f.mul(f), blend)))).level(0).rgb);
  });
  return vec4(here, 1);
})();

// RCAS, the contrast-adaptive sharpening of AMD's FSR 1 (as three's SharpenNode has it), on the pixel at p.
const rcas = (tex, p, sharpness) => {
  const at = (x, y) => textureLoad(tex, p.add(ivec2(x, y))).rgb.toVar(), e = at(0, 0), b = at(0, -1), d = at(-1, 0), f = at(1, 0), h = at(0, 1);
  const low = min(min(b, d), min(f, h)).toVar(), high = max(max(b, d), max(f, h)).toVar();
  const lobe = max(min(low, e).div(high.mul(4)).negate(), vec3(1).sub(max(high, e)).div(low.mul(4).sub(4)));
  const k = max(float(-0.1875), min(max(lobe.r, max(lobe.g, lobe.b)), 0)).mul(sharpness).toVar();
  return b.add(d).add(f).add(h).mul(k).add(e).div(k.mul(4).add(1));
};

// What the grade needs of the game's state, summed once a frame here and not again in every pixel. effects = 0 removes
// flashes, pulses, flicker and grain (game "effects" preference); motion = 0 removes tearing/shake/zoom.
function makeSums() {
  const D = {}; for (const k of ['exposure', 'glow', 'tick', 'corner', 'rim', 'tear', 'sway', 'zoom', 'ca', 'slow', 'slowReach', 'aim', 'contrast', 'sat', 'satRed', 'cool', 'warm', 'white', 'vignette', 'breath',
    'hurtFrom', 'hurt', 'hit', 'scan', 'scanAt', 'flicker', 'grain', 'sharp', 'mood', 'harm', 'dim']) D[k] = uniform(0);
  D.wide = uniform(new Vector2(1, 1)); D.gammaInv = uniform(new Vector3(1, 1, 1)); D.night = uniform(new Vector3(1, 1, 1));
  return D;
}
function sumUp(D, U, I, size) {
  const c01 = v => Math.min(1, Math.max(0, +v || 0)), mixed = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const fx = I.effects.value, mo = I.motion.value, t = U.time.value, tick = Math.floor(t * 24) % 4096, aspect = size.x / size.y;
  const danger = c01(U.danger.value) * mixed(0.5, 1, fx), damage = c01(U.damage.value) * mixed(0.35, 1, fx), surge = c01(U.surge.value), blackout = c01(U.blackout.value), slow = c01(U.slowmo.value);
  const kill = c01(U.killFlash.value) * fx, flash = c01(U.flash.value) * fx, health = c01(U.health.value), hit = damage * Math.sqrt(damage);
  D.exposure.value = I.baseExposure.value * Math.min(8, Math.max(0, U.exposure.value)) * (flash * 0.5 + 1) * (kill * 0.3 + 1) * mixed(1, 0.045, blackout);
  D.glow.value = I.bloomStrength.value * (1 + kill * 0.6 + flash * 0.4);
  D.tick.value = tick; D.wide.value.set(aspect, 1); D.corner.value = 4 / (aspect * aspect + 1); D.rim.value = 2 / Math.hypot(aspect, 1);
  D.tear.value = surge * mo; D.sway.value = Math.sin(t * 71) * 0.0025 * surge * mo; D.zoom.value = 1 - slow * mo * 0.035;
  D.ca.value = 2 * Math.min(0.03, I.chromatic.value + c01(U.aberration.value) * 0.022 + danger * 0.005 + damage * 0.016 + surge * 0.01 + slow * 0.005);
  D.slow.value = slow; D.slowReach.value = slow * mixed(0.004, 0.011, mo); D.aim.value = c01(U.aim.value);
  const g = I.gamma.value; D.gammaInv.value.set(1 / Math.max(0.2, g.x), 1 / Math.max(0.2, g.y), 1 / Math.max(0.2, g.z));
  D.contrast.value = I.contrast.value + kill * 0.25 + danger * 0.1;
  const injury = (1 - health) ** 1.15, critical = 1 - smooth(0.1, 0.45, health);
  D.sat.value = Math.min(2, Math.max(0, U.saturation.value)) * (1 - damage * 0.6) * (1 - critical * 0.6) * (1 - slow * 0.35) * (1 - danger * 0.15) * (1 - blackout * 0.5) + kill * 0.18;
  D.satRed.value = Math.max(D.sat.value, 1.08);
  D.cool.value = surge * 0.75; D.warm.value = kill * 0.8; D.white.value = flash * 0.14;
  D.vignette.value = c01(U.vignette.value) * 0.85; D.breath.value = danger * 0.62 * (Math.sin(t * 2.6) * 0.15 * fx + 0.85);
  const ph = (t * (critical * 0.6 + 1.05)) % 1, bump = x => Math.exp(-x * x), beat = bump(ph * 16) + bump((ph - 1) * 16) + bump((ph - 0.3) * 16) * 0.6;
  D.hurtFrom.value = mixed(0.66, 0.3, injury); D.hurt.value = injury * 0.8 + beat * critical * fx * 0.3; D.hit.value = hit;
  D.night.value.set(mixed(1, 0.75, blackout), mixed(1, 0.82, blackout), 1);
  D.scan.value = surge * fx; D.scanAt.value = (t * 36) % (2 * Math.PI); D.flicker.value = ((Math.imul(tick + 1, 2654435761) >>> 8) % 1000) / 1000 * 0.08;
  // Most of the time none of these is about: one question each, and not a sum of nothing in every pixel.
  D.mood.value = Math.max(D.cool.value, D.warm.value, D.white.value); D.harm.value = Math.max(D.breath.value, D.hurt.value, D.hit.value); D.dim.value = Math.max(blackout, D.scan.value);
  D.grain.value = (c01(U.grain.value) + danger * 0.2) * fx * 0.11; D.sharp.value = 2 ** -I.sharpness.value;
}

function buildChain(ctx, tierName) {
  const tier = ctx.tiers[tierName], { renderer, scene, fpScene, camera, U, I, D } = ctx;
  const c01 = n => clamp(n, 0, 1), one = float(1), exposure = D.exposure;

  const scenePass = oncePerRender(new ViewmodelPassNode(scene, fpScene, camera, { samples: 0 }, !!tier.ao), ctx);
  const sceneTex = scenePass.getTextureNode('output');

  // High: GTAO on the world (its depth is whole: the viewmodel has its own target), blurred 3x3 with depth weights.
  let aoRaw = null, aoBlur = null;
  if (tier.ao) {
    aoRaw = between(occlusion(scenePass.getTextureNode('depth'), I), ctx, { resolutionScale: tier.aoScale, format: RGFormat, type: HalfFloatType });
    aoBlur = between(Fn(() => {
      const c = uv(), here = aoRaw.sample(c).xy.toVar(), tol = float(-1).div(here.y.mul(0.04).add(0.04)).toVar(), acc = here.x.mul(1.001).toVar(), wsum = float(1.001).toVar();
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (i || j) {
        const v = aoRaw.sample(c.add(I.aoTexel.mul(vec2(i, j)))).xy.toVar(), w = exp(abs(v.y.sub(here.y)).mul(tol)).add(1e-3).toVar();
        acc.addAssign(v.x.mul(w)); wsum.addAssign(w);
      }
      return vec4(acc.div(wsum), 0, 0, 1);
    })(), ctx, { resolutionScale: tier.aoScale, format: RedFormat, type: UnsignedByteType });
  }
  const fpTex = scenePass.fpTarget ? texture(scenePass.fpTarget.texture) : null;
  // Raw world sample without AO (used inside multi-tap CA / motion / ADS / slowmo blurs), and single-sample AO application.
  const rawWorldAt = q => sceneTex.sample(q).rgb;
  const applyAO = (c, q) => {
    if (!aoBlur) return c;
    const k = I.aoStrength.mul(one.sub(smoothstep(0.3, 2.2, dot(c, LUMA).mul(I.baseExposure))));
    return c.mul(mix(one, aoBlur.sample(q).r, k));
  };
  // The world at q with occlusion (eased off where the torch already lights it brightly).
  const worldAt = q => applyAO(rawWorldAt(q), q);
  // the viewmodel target is effectively premultiplied (cleared to 0, blended in): opaque gun pixels replace the
  // world, blended flashes add over it
  const withGun = (c, q) => { if (!fpTex) return c; const v = fpTex.sample(q); return c.mul(one.sub(c01(v.a))).add(v.rgb); };
  const sceneAt = q => withGun(worldAt(q), q);
  const blurTaps = fpTex ? tier.blur | 0 : 0;

  const bloomNode = oncePerRender(bloom(vec4(min(sceneAt(uv()).mul(exposure), vec3(16)), 1), { strength: D.glow, radius: I.bloomRadius, threshold: I.bloomThreshold, knee: I.bloomKnee,
    tints: [[1, 1, 1], [1, 0.98, 0.95], [1.03, 0.95, 0.88], [1.06, 0.92, 0.8], [1.1, 0.9, 0.74]].map(c => new Vector3(...c)) }), ctx).setResolutionScale(tier.bloomScale);
  const bloomTex = bloomNode.getTextureNode();
  const dirtTex = tier.dirt ? ctx.dirt() : null;
  const toneMap = TONEMAPS[ctx.toneMapping] || acesFilmicToneMapping;

  const graded = Fn(() => {
    const p0 = uv(), rim = length(p0.sub(0.5).mul(D.wide)).toVar();
    // surge: horizontal band tearing + shake (motion-gated); slow-mo: slight zoom
    const p = p0.toVar();
    If(D.tear.greaterThan(0), () => {
      const band = floor(p0.y.mul(46)).mul(13).add(D.tick.mul(71));
      p.x.addAssign(step(0.8, hash(band.toUint())).mul(hash(band.add(5).toUint()).sub(0.5)).mul(0.04).mul(D.tear).add(D.sway));
    });
    // lens: a slight barrel distortion (centre magnified, corners fixed, so no edge is ever sampled off-screen)
    const bd = p.sub(0.5).mul(D.zoom).toVar(), bn = bd.mul(D.wide), br2 = dot(bn, bn).mul(D.corner);
    p.assign(bd.mul(br2.mul(I.barrel).add(1)).div(I.barrel.add(1)).add(0.5));
    // radial chromatic aberration, zero at the centre, strongest in the corners
    const d = p.sub(0.5).toVar(), dn = d.mul(D.wide), off = d.mul(dot(dn, dn).mul(D.corner).mul(D.ca)).toVar();
    const world = vec3(rawWorldAt(p.sub(off)).r, rawWorldAt(p).g, rawWorldAt(p.add(off)).b).toVar();
    if (blurTaps) {
      // Camera motion blur (rotation only, so it needs no velocity buffer): where this pixel's view ray pointed a
      // shutter-length ago, from the camera's turn (I.turn, a 3x3 rotation) and the lens (I.tanHalf). Taps centred on p.
      const ndc = vec2(p.x.mul(2).sub(1), one.sub(p.y).mul(2).sub(1));
      const ray = I.turn.mul(vec3(ndc.mul(I.tanHalf), -1));
      const prev = ray.xy.div(max(ray.z.negate(), 1e-3)).div(I.tanHalf);
      const vel = p.sub(vec2(prev.x.mul(0.5).add(0.5), one.sub(prev.y.mul(0.5).add(0.5)))).mul(I.blurOn).toVar();
      const len = length(vel).toVar();
      vel.mulAssign(min(len, BLUR_MAX).div(max(len, 1e-5)));
      If(len.greaterThan(0.0015), () => {
        // a per-pixel jitter of up to one tap spacing turns the taps' ghost copies into fine noise the grain hides
        const acc = vec3(0).toVar(), jit = hash(uvec2(floor(screenCoordinate)).x.mul(7919).add(uvec2(floor(screenCoordinate)).y.mul(104729))).sub(0.5);
        Loop(blurTaps, ({ i }) => { acc.addAssign(rawWorldAt(p.add(vel.mul(float(i).add(jit).div(blurTaps - 1).sub(0.5))))); });
        world.assign(mix(world, acc.div(blurTaps), smoothstep(0.0015, 0.006, len)));
      });
      // Aim focus: aiming down the sights softens the edges of the view (a shallow depth of field around the target).
      If(D.aim.greaterThan(0.01), () => {
        const acc = vec3(0).toVar(), edge = smoothstep(0.22, 0.95, rim).mul(D.aim);
        const reach = edge.mul(0.007);
        Loop(blurTaps, ({ i }) => {
          const a = float(i).mul(2.39996), r = float(i).add(0.5).div(blurTaps).sqrt();
          acc.addAssign(rawWorldAt(p.add(vec2(sin(a.add(1.5708)), sin(a)).mul(r).mul(reach).mul(vec2(one.div(D.wide.x), 1)))));
        });
        world.assign(mix(world, acc.div(blurTaps), edge.mul(0.9)));
      });
    }
    If(D.slow.greaterThan(0.004), () => {
      const acc = vec3(0).toVar();
      Loop(6, ({ i }) => { acc.addAssign(rawWorldAt(p.sub(d.mul(float(i).add(1).mul(D.slowReach))))); });
      world.assign(mix(world, acc.div(6), D.slow.mul(0.65)));
    });
    const col = withGun(applyAO(world, p), p);
    const bl = bloomTex.sample(p).rgb;
    let hdr = col.mul(exposure).add(bl);
    if (dirtTex) hdr = hdr.add(texture(dirtTex, p).rgb.mul(bl).mul(I.lensDirt));
    // filmic tone map, then grade in display space
    const s = sRGBTransferOETF(toneMap(hdr, one)).toVar();
    // the look (looks.js): lift/gamma/gain, black crush, split tone, S-curve
    s.assign(pow(clamp(s.mul(I.gain).add(I.lift.mul(one.sub(s))), 0, 1), D.gammaInv));
    s.assign(max(s.sub(I.toe.mul(one.sub(s)).mul(one.sub(s))), 0));
    s.mulAssign(mix(I.shadowTint, I.highlightTint, smoothstep(I.balance.add(0.06), I.balance.add(0.78), dot(s, LUMA))));
    s.assign(clamp(s, 0, 1));
    s.assign(mix(s, s.mul(s).mul(float(3).sub(s.mul(2))), D.contrast));
    // reds keep their colour while the rest drains: blood, fire, eyes and exit signs stay where the eye goes
    const red = smoothstep(0.03, 0.2, s.r.sub(max(s.g, s.b))).mul(I.keepReds);
    s.assign(mix(vec3(dot(s, LUMA)), s, mix(D.sat, D.satRed, red)));
    If(D.mood.greaterThan(0), () => {
      s.assign(mix(s, s.mul(vec3(0.72, 0.97, 1.3)).add(vec3(0, 0.02, 0.055)), D.cool));
      s.assign(mix(s, s.mul(vec3(1.12, 1.02, 0.86)).add(vec3(0.04, 0.02, 0)), D.warm));
      s.assign(mix(s, vec3(1, 0.95, 0.86), D.white));
    });
    // screen-edge treatments: vignette, danger breathing frame, heartbeat health frame, damage pulse
    const rad = rim.mul(D.rim).toVar();
    s.mulAssign(one.sub(smoothstep(0.3, 1.15, rad).mul(D.vignette)));
    If(D.harm.greaterThan(0), () => {
      s.mulAssign(one.sub(smoothstep(0.2, 1.0, rad).mul(D.breath)));
      s.assign(mix(s, s.mul(vec3(0.45, 0.04, 0.05)).add(vec3(0.13, 0, 0.012)), smoothstep(D.hurtFrom, 1.1, rad).mul(D.hurt).min(0.92)));
      s.assign(mix(s, s.mul(vec3(1.06, 0.9, 0.88)), D.hit.mul(0.6)));
      s.assign(mix(s, s.mul(vec3(0.5, 0.08, 0.07)).add(vec3(0.24, 0, 0.012)), smoothstep(0.32, 1.12, rad).mul(D.hit).mul(0.8)));
    });
    // blackout, surge scanlines + low-amplitude flicker (photosensitive-safe)
    If(D.dim.greaterThan(0), () => { s.mulAssign(D.night.mul(one.sub(D.scan.mul(sin(screenCoordinate.y.mul(1.7).add(D.scanAt)).mul(0.06).add(0.06).add(D.flicker))))); });
    return s;
  })();

  const finish = color => Fn(() => {
    const s = vec3(color).toVar(), cell = uvec2(floor(screenCoordinate.div(I.grainScale)));
    const seed = cell.x.mul(1973).add(cell.y.mul(9277)).add(D.tick.toUint().mul(26699));
    const n = hash(seed).add(hash(seed.add(104729))).sub(1);
    const amt = D.grain.mul(one.sub(dot(s, LUMA).mul(0.65)));
    s.addAssign(n.mul(amt).add(hash(seed.add(7919)).sub(0.5).div(255)));
    return vec4(s, 1);
  })();

  let gradedTex = null, aaTex = null, output;
  if (tier.aa) {
    gradedTex = between(vec4(graded, 1), ctx); aaTex = between(fxaa(gradedTex), ctx);
    // RCAS after FXAA gives back the crispness FXAA takes; grain goes on after, so it is never sharpened.
    output = finish(tier.sharpen ? rcas(aaTex, ivec2(screenCoordinate.xy), D.sharp) : aaTex.rgb);
  } else output = finish(graded);
  const pipeline = new RenderPipeline(renderer, output);
  pipeline.outputColorTransform = false;
  return {
    tier, pipeline, scenePass, bloomNode, blurTaps,
    passes: (scenePass.fpTarget ? 2 : 1) + BLOOM_PASSES + (aoRaw ? 2 : 0) + (aaTex ? 2 : 0) + 1,
    dispose() {
      pipeline.dispose(); scenePass.dispose(); bloomNode.dispose();
      for (const t of [aoRaw, aoBlur, gradedTex, aaTex]) if (t) { t.renderTarget.dispose(); t.dispose(); }
    }
  };
}

function create(opts = {}) {
  const { renderer, scene, camera } = opts, fpScene = opts.fpScene || null;
  if (!renderer || !scene || !camera) throw new Error('HollowPostFX.create needs { renderer, scene, camera }');
  const U = { time: uniform(0), danger: uniform(0), damage: uniform(0), health: uniform(1), flash: uniform(0), exposure: uniform(1),
    saturation: uniform(1), aberration: uniform(0), grain: uniform(0.35), vignette: uniform(0.5), blackout: uniform(0), surge: uniform(0),
    killFlash: uniform(0), slowmo: uniform(0), aim: uniform(0) };
  // Unspecified effects/motion follow the OS reduced-motion setting, like the game's own preference defaults.
  const reduced = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flag = v => (v === undefined ? !reduced : v !== false) ? 1 : 0;
  const I = { baseExposure: uniform(1), effects: uniform(flag(opts.effects)), motion: uniform(flag(opts.motion)),
    grainScale: uniform(1), bloomStrength: uniform(0.55), bloomRadius: uniform(0.35), bloomThreshold: uniform(1), bloomKnee: uniform(0.5),
    lensDirt: uniform(2), contrast: uniform(0.22), chromatic: uniform(0.0025), barrel: uniform(0.03),
    aoStrength: uniform(0.85), near: uniform(0.1), far: uniform(100), aoTexel: uniform(new Vector2(1, 1)), aoHeight: uniform(1),
    shadowTint: uniform(new Vector3(0.92, 0.98, 1.08)), highlightTint: uniform(new Vector3(1.08, 1.0, 0.86)),
    lift: uniform(new Vector3(0, 0, 0)), gamma: uniform(new Vector3(1, 1, 1)), gain: uniform(new Vector3(1, 1, 1)), balance: uniform(0),
    keepReds: uniform(0), toe: uniform(0), sharpness: uniform(0.55), motionBlur: uniform(1),
    turn: uniform(new Matrix3()), tanHalf: uniform(new Vector2(1, 1)), blurOn: uniform(0) };
  let dirtTex = null, chain = null, quality = 'low', disposed = false, lastTime = 0, failure = null, compileTail = Promise.resolve();
  const tiers = {};
  for (const k of Object.keys(TIERS)) tiers[k] = Object.assign({}, TIERS[k], opts.tiers && opts.tiers[k]);
  // Tone curve follows the renderer's (so low and pipeline tiers match) unless overridden; ACES is the default look.
  const rendererCurve = () => renderer.toneMapping === AgXToneMapping ? 'agx' : renderer.toneMapping === NeutralToneMapping ? 'neutral' : 'aces';
  const D = makeSums(), ctx = { renderer, scene, fpScene, camera, U, I, D, tiers, serial: 0, toneMapping: TONEMAPS[opts.toneMapping] ? opts.toneMapping : rendererCurve(), dirt: () => dirtTex || (dirtTex = makeDirtTexture()) };
  const size = new Vector2(), plain = renderer.contextNode;
  // Camera motion blur: I.turn takes a view ray of this frame to where it pointed SHUTTER seconds earlier (a slerp of
  // the last frame's turn). blurOn is 0 when motion is off, on a cut, and while the game says so (I.motionBlur).
  const rotNow = new Matrix4(), rotPrev = new Matrix4(), delta = new Matrix4();
  let havePrev = false, shutterTime = SHUTTER;
  function shutter(dt) {
    camera.updateMatrixWorld();
    rotNow.extractRotation(camera.matrixWorld);
    // delta = prev^-1 * now (rotation: inverse is the transpose)
    delta.copy(rotPrev).transpose().multiply(rotNow);
    const e = delta.elements, angle = Math.acos(Math.min(1, Math.max(-1, (e[0] + e[5] + e[10] - 1) / 2)));
    const share = Math.min(1, shutterTime / dt), on = havePrev && angle < CUT_ANGLE && I.motion.value > 0 ? I.motionBlur.value : 0;
    I.blurOn.value = on * share;
    I.turn.value.setFromMatrix4(delta);
    rotPrev.copy(rotNow); havePrev = true;
  }
  const backend = () => renderer.backend && renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  const normalize = level => level === 'low' || level === 'medium' || level === 'high' ? level : level === 'auto' ? 'high' : 'medium';

  // Same result as "clear, render world, clearDepth, render fpScene" but with render-pass clears (explicit clear() calls
  // proved unreliable on WebGPU when rendering through an output render target). The world goes straight into the renderer's
  // own HDR frame buffer, where it ends up anyway: told to draw it to the screen, the engine would tone map the whole picture
  // once without the gun, for nobody to see, and once more with it.
  function direct() {
    const ac = renderer.autoClear, acc = renderer.autoClearColor, acd = renderer.autoClearDepth, rt = renderer.getRenderTarget();
    const hdr = fpScene && rt === null && renderer.needsFrameBufferTarget && typeof renderer._getFrameBufferTarget === 'function' ? renderer._getFrameBufferTarget() : null;
    renderer.autoClear = true; renderer.autoClearColor = true; renderer.autoClearDepth = true;
    if (hdr) renderer.setRenderTarget(hdr);
    try { renderer.render(scene, camera); } finally { if (hdr) renderer.setRenderTarget(rt); }
    if (fpScene) { renderer.autoClearColor = false; renderer.render(fpScene, camera); }
    renderer.autoClear = ac; renderer.autoClearColor = acc; renderer.autoClearDepth = acd;
  }
  function teardown() {
    try { if (chain) chain.dispose(); } catch (e) { /* lost device: nothing left to free */ }
    chain = null;
    if (dirtTex) { dirtTex.dispose(); dirtTex = null; }
  }
  function rebuild() {
    teardown();
    if (disposed || quality === 'low') return;
    try { chain = buildChain(ctx, quality); failure = null; }
    catch (e) { failure = String(e && e.message || e); chain = null; console.warn('HollowPostFX: pipeline unavailable, using direct rendering.', e); }
  }
  const fx = {
    uniforms: U,
    tuning: { bloomStrength: I.bloomStrength, bloomRadius: I.bloomRadius, bloomThreshold: I.bloomThreshold, bloomKnee: I.bloomKnee,
      lensDirt: I.lensDirt, contrast: I.contrast, chromatic: I.chromatic, shadowTint: I.shadowTint, highlightTint: I.highlightTint,
      barrel: I.barrel, aoStrength: I.aoStrength, lift: I.lift, gamma: I.gamma, gain: I.gain, balance: I.balance, keepReds: I.keepReds,
      toe: I.toe, sharpness: I.sharpness, motionBlur: I.motionBlur },
    get enabled() { return !!chain; },
    // Builds, in the background, the pipelines the next render() would build in its frame: the scene (and viewmodel) as
    // the chain draws them (into the pass's own HDR target, which a plain renderer.compileAsync would not match).
    // Serialized so concurrent compiles (e.g. gun rig + menu warm-up) never interleave saved renderTarget/MRT state.
    compileObject(object, cam, targetScene, isFp) {
      const run = async () => {
        if (!object || disposed || typeof renderer.compileAsync !== 'function') return;
        if (!chain) { await renderer.compileAsync(object, cam || camera, targetScene || null); return; }
        const pass = chain.scenePass;
        const prevRT = renderer.getRenderTarget(), prevMRT = renderer.getMRT(), prevCtx = renderer.contextNode;
        try {
          renderer.getDrawingBufferSize(size);
          pass.renderTarget.samples = pass.options.samples === undefined ? renderer.samples : pass.options.samples;
          if (typeof renderer.getOutputBufferType === 'function') pass.renderTarget.texture.type = renderer.getOutputBufferType();
          if (size.x > 0 && size.y > 0 && (pass.renderTarget.width !== size.x || pass.renderTarget.height !== size.y)) pass.setSize(size.x, size.y);
          const rt = isFp && pass.fpTarget ? pass.fpTarget : pass.renderTarget;
          renderer.setRenderTarget(rt);
          renderer.setMRT(isFp ? null : pass._mrt);
          if (!isFp && pass.contextNode !== null && typeof pass._getContextNode === 'function') renderer.contextNode = pass._getContextNode(renderer);
          await renderer.compileAsync(object, cam || camera, targetScene || null);
        } finally {
          renderer.setRenderTarget(prevRT); renderer.setMRT(prevMRT); renderer.contextNode = prevCtx;
        }
      };
      compileTail = compileTail.then(run, run);
      return compileTail;
    },
    compile() {
      const run = async () => {
        if (disposed || typeof renderer.compileAsync !== 'function') return;
        if (chain && typeof chain.scenePass.compileAsync === 'function') {
          await chain.scenePass.compileAsync(renderer);
        } else {
          await renderer.compileAsync(scene, camera);
        }
      };
      compileTail = compileTail.then(run, run);
      if (fpScene) return fx.compileObject(fpScene, camera, null, true);
      return compileTail;
    },
    get quality() { return quality; },
    render(dt) {
      dt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 1 / 60;
      if (U.time.value === lastTime) U.time.value += dt;
      lastTime = U.time.value;
      if (!chain) return direct();
      renderer.getDrawingBufferSize(size);
      if (size.x < 2 || size.y < 2) return;
      I.baseExposure.value = Number.isFinite(renderer.toneMappingExposure) ? renderer.toneMappingExposure : 1;
      I.grainScale.value = Math.max(1, Math.round(renderer.getPixelRatio() * 1.5) / 2);
      chain.bloomNode.setResolutionScale(Math.min(chain.tier.bloomScale, chain.tier.bloomMax / size.x));
      I.near.value = camera.near; I.far.value = camera.far;
      if (chain.blurTaps) shutter(dt);
      const tanY = Math.tan((camera.fov || 70) * Math.PI / 360) / (camera.zoom || 1); I.tanHalf.value.set(tanY * (camera.aspect || 1), tanY);
      if (chain.tier.ao) { I.aoHeight.value = Math.max(1, Math.floor(size.y * chain.tier.aoScale)); I.aoTexel.value.set(1 / Math.max(1, Math.floor(size.x * chain.tier.aoScale)), 1 / I.aoHeight.value); }
      sumUp(D, U, I, size);
      ctx.serial++;
      // Shapes being prepared in the background (compile, compileObject) leave the engine pointed at the pass's own picture
      // between two frames: this one goes to the screen all the same, and they go on where they were.
      const rt = renderer.getRenderTarget(), taken = rt !== null && (rt === chain.scenePass.renderTarget || rt === chain.scenePass.fpTarget), mrt = renderer.getMRT(), context = renderer.contextNode;
      if (taken) { renderer.setRenderTarget(null); renderer.setMRT(null); renderer.contextNode = plain; }
      try { chain.pipeline.render(); }
      catch (e) { failure = String(e && e.message || e); console.warn('HollowPostFX: pipeline failed, falling back to direct rendering.', e); teardown(); direct(); }
      if (taken) { renderer.setRenderTarget(rt); renderer.setMRT(mrt); renderer.contextNode = context; }
    },
    setQuality(level) {
      const next = normalize(level);
      if (next === quality && (chain || next === 'low')) return fx.snapshot();
      quality = next; rebuild(); return fx.snapshot();
    },
    setSize() {},
    setOptions(o = {}) {
      if ('effects' in o) I.effects.value = o.effects === false ? 0 : 1;
      if ('motion' in o) I.motion.value = o.motion === false ? 0 : 1;
      // QA: a longer shutter (seconds) makes the blur visible at a test browser's few frames a second
      if (Number.isFinite(o.shutter) && o.shutter > 0) shutterTime = Math.min(1, o.shutter);
      if (o.toneMapping && TONEMAPS[o.toneMapping] && o.toneMapping !== ctx.toneMapping) { ctx.toneMapping = o.toneMapping; rebuild(); }
      return fx.snapshot();
    },
    snapshot() {
      return { quality, enabled: !!chain, bloom: !!chain, passes: chain ? chain.passes : 3, backend: backend(),
        aa: chain && chain.tier.aa ? (chain.tier.sharpen ? 'fxaa+rcas' : 'fxaa') : 'none', motionBlur: !!(chain && chain.blurTaps), ao: !!(chain && chain.tier.ao), bloomScale: chain ? +chain.bloomNode.getResolutionScale().toFixed(3) : 0, lensDirt: !!(chain && chain.tier.dirt),
        toneMapping: chain ? ctx.toneMapping : 'renderer', effects: I.effects.value > 0, motion: I.motion.value > 0, failure };
    },
    dispose() { teardown(); disposed = true; }
  };
  quality = normalize(opts.quality); rebuild();
  return fx;
}

window.HollowPostFX = Object.freeze({ create });
