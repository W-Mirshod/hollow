// The Hollow — cinematic post-processing for THREE.WebGPURenderer (WebGPU or its WebGL2 fallback), built on TSL.
// HollowPostFX.create({ renderer, scene, fpScene, camera, quality }) -> fx. Call fx.render(dt) instead of renderer.render().
// low = direct render (no pipeline); medium = HDR pass + half-res bloom + filmic grade + lens; high = + full bloom, lens dirt,
// FXAA + contrast-adaptive sharpening (RCAS), half-res ground-truth ambient occlusion (GTAO) on the world, camera motion
// blur and an aim-down-sights focus, with the viewmodel drawn into its own target (so neither blur ever smears the gun).
// The grade is the art direction's (looks.js): lift/gamma/gain, split tone, black crush and a saturation that spares reds.
// All of it is uniforms: changing the look, the level or the moon never compiles a shader.
import { RenderPipeline, RenderTarget, HalfFloatType, DataTexture, RGBAFormat, RGFormat, RedFormat, UnsignedByteType, LinearFilter, ClampToEdgeWrapping, RepeatWrapping,
  Vector2, Vector3, Vector4, Matrix3, Matrix4, AgXToneMapping, NeutralToneMapping, NodeUpdateType, Color, NodeMaterial, QuadMesh, RendererUtils, Mesh, BufferGeometry, BufferAttribute, MeshBasicNodeMaterial, AlwaysDepth } from 'three/webgpu';
import { Fn, If, Loop, Discard, PassNode, screenUV, positionGeometry, float, vec2, vec3, vec4, uvec2, ivec2, uniform, uv, texture, textureLoad, textureSize, screenCoordinate, mix, smoothstep,
  clamp, max, min, dot, cross, length, normalize, select, sin, acos, sqrt, inverseSqrt, floor, exp, step, hash, abs, uniformArray, rtt, interleavedGradientNoise, acesFilmicToneMapping,
  agxToneMapping, neutralToneMapping, sRGBTransferOETF, pow } from 'three/tsl';

// The page's stamp for the file, so that it comes from the same download as the preload in index.html.
const { bloom, PASSES: BLOOM_PASSES } = await import(window.HollowStamp ? window.HollowStamp('./bloom.mjs', new URL(import.meta.url).search) : './bloom.mjs');

// bloomScale = bloom resolution vs. the drawing buffer, capped so the bloom chain never exceeds bloomMax pixels wide.
// ao: GTAO at aoScale of the drawing buffer (occlusion() below), then a 3x3 depth-aware blur that cancels its noise tile.
// sharpen: how the last pass is named; it smooths and sharpens in one go (crisp() below). blur: taps of the camera motion blur and the aim focus (0 = off; both need the split viewmodel).
const TIERS = {
  medium: { bloomScale: 0.5, bloomMax: 960, aa: false, dirt: false, ao: false, sharpen: false, blur: 0 },
  high: { bloomScale: 0.5, bloomMax: 1920, aa: true, dirt: true, ao: true, aoScale: 0.5, sharpen: true, blur: 8 }
};
// Motion blur: the shutter is open for this long (seconds) whatever the frame rate, so 30 and 144 FPS smear alike; a
// camera turn faster than CUT_ANGLE in one frame is a cut (respawn, teleport, a new level) and is not blurred.
const SHUTTER = 1 / 110, CUT_ANGLE = 0.5, BLUR_MAX = 0.045, BLUR_NONE = 0.0015, BLUR_ALL = 0.006;
const TONEMAPS = { aces: acesFilmicToneMapping, agx: agxToneMapping, neutral: neutralToneMapping };
const LUMA = vec3(0.2126, 0.7152, 0.0722);

// The gun and the hands cover a tenth of the picture and more, so they are drawn before the world, and what they hide is never
// painted. In the depth buffer they get the nearest hundredth for themselves (nothing in the world comes that near: it would
// have to be within half a millimetre of the lens), so that no wall one stands against cuts into them, just as if depth had
// been cleared for them. Their glass, flashes and red dot are seen through and go on after the world.
const SLICE = 0.01;
function squashed(renderer, camera, draw) {
  if (camera.coordinateSystem !== renderer.coordinateSystem) { camera.coordinateSystem = renderer.coordinateSystem; camera.updateProjectionMatrix(); }
  const e = camera.projectionMatrix.elements, webgl = !(renderer.backend && renderer.backend.isWebGPUBackend), a = e[2], b = e[6], c = e[10], d = e[14];
  for (let i = 2; i < 16; i += 4) e[i] = webgl ? e[i] * SLICE + e[i + 1] * (SLICE - 1) : e[i] * SLICE;     // (depth runs from 0 to 1 there, from -1 to 1 here)
  try { draw(); } finally { e[2] = a; e[6] = b; e[10] = c; e[14] = d; }
}
// Whether that can be done: not with a sky that is painted as a backdrop, over whatever is there already.
const canLead = (r, scene) => !r.reversedDepthBuffer && !scene.backgroundNode && (!scene.background || scene.background.isColor === true);
// How many things of one kind ('opaque', 'transparent') the last picture of a scene was made of; 1 if there is no telling.
const drawnOf = (r, scene, camera, kind) => { const l = r._renderLists && r._renderLists.get(scene, camera, r.lighting); return l && l[kind] ? l[kind].length : 1; };
// Draws fpScene, world() and what of fpScene is seen through, into the target that is set (never straight to the screen: what
// the engine does to a picture on its way there is itself something opaque, and would be left out with the last of them).
function gunFirst(r, scene, fpScene, camera, world) {
  const ac = r.autoClear, acc = r.autoClearColor, acd = r.autoClearDepth, acs = r.autoClearStencil, opaque = r.opaque, transparent = r.transparent, backdrop = fpScene.background;
  try {
    r.autoClear = r.autoClearColor = r.autoClearDepth = r.autoClearStencil = true; r.transparent = false; fpScene.background = scene.background;
    squashed(r, camera, () => r.render(fpScene, camera));
    fpScene.background = backdrop; r.transparent = transparent; const glass = drawnOf(r, fpScene, camera, 'transparent') > 0;
    r.autoClear = false; world();
    if (glass) { r.autoClear = false; r.opaque = false; squashed(r, camera, () => r.render(fpScene, camera)); }
  } finally { fpScene.background = backdrop; r.autoClear = ac; r.autoClearColor = acc; r.autoClearDepth = acd; r.autoClearStencil = acs; r.opaque = opaque; r.transparent = transparent; }
}

// On high the gun has a picture of its own, and the world's is read a little past its edge too, by the lens's colour fringes and
// the blurs. So there a sheet right before the lens, cut out along the gun but as much narrower as those reach (I.gunMargin),
// keeps the world from being painted behind it. A pixel is covered if the gun is solid there and on three rings around it.
const RINGS = [1, 0.62, 0.3], SPOKES = 8, SOLID = 0.995;
function gunSheet(renderer, gun, margin) {
  const m = new MeshBasicNodeMaterial({ fog: false }), solid = q => gun.sample(q).level(0).a; m.name = 'behind-gun';
  m.colorWrite = false; m.depthFunc = AlwaysDepth;
  m.vertexNode = vec4(positionGeometry.xy, renderer.backend && renderer.backend.isWebGPUBackend ? 0 : -1, 1);
  m.fragmentNode = Fn(() => {
    const at = screenUV.toVar(), least = solid(at).toVar();
    If(least.greaterThan(SOLID), () => {
      RINGS.forEach((far, k) => { for (let i = 0; i < SPOKES; i++) { const a = (i + k / RINGS.length) / SPOKES * Math.PI * 2; least.assign(min(least, solid(at.add(vec2(Math.cos(a) * far, Math.sin(a) * far).mul(margin))))); } });
    });
    Discard(least.lessThanEqual(SOLID)); return vec4(0);
  })();
  const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const sheet = new Mesh(g, m); sheet.name = 'behind-gun'; sheet.frustumCulled = false; sheet.matrixAutoUpdate = false; sheet.renderOrder = -1000; sheet.raycast = () => {}; sheet.visible = false; return sheet;
}

// World pass that also draws the first-person viewmodel into the same HDR target, as the direct path does (gunFirst), but
// feeding one texture into the post chain.
// split: the viewmodel goes into its own target (cleared transparent), so that neither blur smears it and the world's depth
// stays whole for GTAO but for what the gun hides; the chain composites it over the world.
class ViewmodelPassNode extends PassNode {
  static get type() { return 'ViewmodelPassNode'; }
  constructor(scene, fpScene, camera, options, split, margin) {
    super(PassNode.COLOR, scene, camera, options); this.fpScene = fpScene || null; this.margin = margin; this.sheet = null;
    this.fpTarget = split && this.fpScene ? new RenderTarget(1, 1, { type: HalfFloatType, depthBuffer: true }) : null;
    if (this.fpTarget) this.fpTarget.texture.name = 'viewmodel';
  }
  setSize(width, height) {
    super.setSize(width, height);
    if (this.fpTarget) this.fpTarget.setSize(this.renderTarget.width, this.renderTarget.height);
  }
  updateBefore(frame) {
    if (!this.fpScene) { super.updateBefore(frame); return; }
    const r = frame.renderer, rt = r.getRenderTarget(), mrt = r.getMRT();
    const ac = r.autoClear, acc = r.autoClearColor, acd = r.autoClearDepth, acs = r.autoClearStencil, lead = canLead(r, this.scene);
    r.getDrawingBufferSize(_size); this.setSize(_size.x, _size.y); r.setMRT(null);
    if (this.fpTarget) {
      const alpha = r.getClearAlpha(); r.getClearColor(_clear);
      r.setClearColor(0x000000, 0); r.setRenderTarget(this.fpTarget);
      r.autoClear = true; r.autoClearColor = true; r.autoClearDepth = true; r.autoClearStencil = true;
      r.render(this.fpScene, this.camera);
      r.setClearColor(_clear, alpha); r.setRenderTarget(rt); r.setMRT(mrt);
      if (!this.sheet) this.scene.add(this.sheet = gunSheet(r, texture(this.fpTarget.texture), this.margin));
      this.sheet.visible = lead && this.margin.value.x >= 0 && drawnOf(r, this.fpScene, this.camera, 'opaque') > 0;
      try { super.updateBefore(frame); } finally { this.sheet.visible = false; }
    } else if (lead) {
      r.setRenderTarget(this.renderTarget);
      gunFirst(r, this.scene, this.fpScene, this.camera, () => { this.autoClear = false; try { super.updateBefore(frame); } finally { this.autoClear = true; } });
    } else {
      super.updateBefore(frame); r.setRenderTarget(this.renderTarget);
      r.autoClear = true; r.autoClearColor = false; r.autoClearDepth = true; r.autoClearStencil = true;
      r.render(this.fpScene, this.camera);
    }
    r.setRenderTarget(rt); r.setMRT(mrt);
    r.autoClear = ac; r.autoClearColor = acc; r.autoClearDepth = acd; r.autoClearStencil = acs;
  }
  dispose() {
    super.dispose(); if (this.fpTarget) this.fpTarget.dispose();
    if (this.sheet) { this.scene.remove(this.sheet); this.sheet.geometry.dispose(); this.sheet.material.dispose(); this.sheet = null; }
  }
}
const _size = new Vector2();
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

// Film grain and dither, thrown once instead of in every pixel of every frame: red is the grain (the sum of two dice), green one
// die for the dither. The picture is laid with it like with tiles, and each of the film's 24 frames a second starts elsewhere.
const NOISE = 256;
function makeNoiseTexture() {
  const data = new Uint8Array(NOISE * NOISE * 2);
  let s = 48271; const r = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < data.length; i += 2) { data[i] = Math.round((r() + r()) / 2 * 255); data[i + 1] = Math.floor(r() * 256); }
  const tex = new DataTexture(data, NOISE, NOISE, RGFormat, UnsignedByteType);
  tex.magFilter = tex.minFilter = LinearFilter; tex.wrapS = tex.wrapT = RepeatWrapping; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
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

// Ground-truth ambient occlusion (Jimenez et al. 2016), grown out of three's GTAONode: two slices at right angles, three steps each
// way. A 3x3 tile turns them from pixel to pixel, as wide as the blur that follows, so that every blurred pixel has seen all eighteen
// directions once; that is why two slices do here what took three. For a plain perspective lens a view position is a ray times a
// distance, a step along a slice is a straight step on the screen, and one over the distance is a straight line in the depth buffer's
// numbers: no matrix, no division and no filtered read per step.
// Gives (how open, how far away in metres), not yet cut off at 1: settled() does that, after the slices have evened each other out.
const AO_RADIUS = 0.6, AO_THICKNESS = 1.2, AO_POWER = 1.1, AO_STEPS = 3, AO_SLICES = 2, AO_TURNS = [0, 5, 7, 4, 6, 2, 8, 1, 3], AO_SHIFTS = [4, 0, 8, 6, 5, 1, 2, 7, 3];
const occlusion = (depthTex, I) => Fn(() => {
  const at = uv(), lens = I.tanHalf, near1 = float(1).div(I.near).toVar(), fall = near1.sub(float(1).div(I.far)).toVar(), nearness = d => near1.sub(fall.mul(d));
  const size = vec2(textureSize(textureLoad(depthTex.value))).toVar(), p = ivec2(at.mul(size)).toVar(), raw = (x, y) => textureLoad(depthTex.value, p.add(ivec2(x, y))).x.toVar();
  const c0 = raw(0, 0), l1 = raw(-1, 0), t1 = raw(0, -1), d = min(min(c0, l1), min(t1, raw(-1, -1))).toVar(), out = vec2(1, I.far).toVar();
  // (nothing at all lies at a depth of 0: that is where the gun hides the world, for a world pass that leaves it out)
  If(d.lessThan(1).and(d.greaterThan(0)), () => {
    const w = float(1).div(nearness(d)).toVar(), R = vec2(at.x.mul(2).sub(1), float(1).sub(at.y.mul(2))).mul(lens).toVar();
    // how far the look round here goes, in rays and in pixels; where that is less than a pixel there is nothing to see
    const reach = float(AO_RADIUS).div(w).toVar(), pixels = size.div(lens.mul(2)).mul(vec2(1, -1)).toVar();
    out.y.assign(w);
    If(reach.mul(pixels.x).greaterThan(1), () => {
      // the surface's own direction, from whichever neighbours lie on the same surface: a cross product of rays, each times the other's nearness
      const r1 = raw(1, 0), b1 = raw(0, 1), off = (a, b) => abs(a.mul(2).sub(b).sub(c0));
      const left = off(l1, raw(-2, 0)).lessThan(off(r1, raw(2, 0))).toVar(), below = off(b1, raw(0, 2)).lessThan(off(t1, raw(0, -2))).toVar();
      const sx = select(left, float(-1), float(1)).toVar(), sy = select(below, float(-1), float(1)).toVar(), pitch = lens.mul(2).div(size).toVar(), n0 = nearness(c0).toVar();
      const ray = vec3(R, -1), dx = vec3(R.x.add(sx.mul(pitch.x)), R.y, -1).mul(n0).sub(ray.mul(nearness(select(left, l1, r1)))).mul(sx);
      const dy = vec3(R.x, R.y.add(sy.mul(pitch.y)), -1).mul(n0).sub(ray.mul(nearness(select(below, b1, t1)))).mul(sy);
      // Everything from here on is a length over this pixel's own distance along the axis (w): the pixel lies at its ray, one step deep. A step
      // goes s to the side; what is seen there lies at (its ray) times r, where r is this pixel's nearness over that one's. All a step
      // needs to know of the rays are RR and Rd below, so that its cosine and its length come out of a handful of sums and one root.
      const N = normalize(cross(dx, dy)).toVar(), RR = dot(R, R).add(1).toVar(), L1 = inverseSqrt(RR).toVar(), NV = dot(N, ray).mul(L1).negate().toVar(), sum = float(0).toVar();
      const tile = uniformArray(AO_TURNS.map((t, i) => { const a = (t + 0.5) / 18 * Math.PI; return new Vector4(Math.cos(a), Math.sin(a), (AO_SHIFTS[i] + 0.5) / 9, 0); }));
      const turn = tile.element(screenCoordinate.x.toInt().mod(3).add(screenCoordinate.y.toInt().mod(3).mul(3))).toVar(), jitter = interleavedGradientNoise(screenCoordinate.xy.add(1)).add(turn.z).toVar();
      // ((w times nearness) of a depth d is one minus this)
      const g0 = float(1).sub(w.mul(near1)).toVar(), g1 = w.mul(fall).toVar(), near2 = w.mul(w).div(AO_RADIUS * AO_RADIUS).toVar(), thick = float(AO_THICKNESS).div(w).toVar(), RL = RR.mul(L1).toVar(), from = vec2(p).toVar();
      const steps = Array.from({ length: AO_STEPS }, (_, j) => { const t = jitter.add(j + 1).div(AO_STEPS).toVar(); return t.mul(t).mul(reach).toVar(); });
      for (let k = 0; k < AO_SLICES; k++) {
        const dir = k ? vec2(turn.y.negate(), turn.x).toVar() : turn.xy, along = dir.mul(pixels).toVar(), Rd = dot(R, dir).toVar(), vd = Rd.mul(L1).toVar();
        const NT = vd.mul(NV).add(dot(N.xy, dir)).negate().mul(inverseSqrt(float(1).sub(vd.mul(vd)).max(1e-6))).toVar();
        const len = sqrt(NT.mul(NT).add(NV.mul(NV))).max(1e-4).toVar(), nSin = NT.div(len).toVar(), nCos = clamp(NV.div(len), 0, 1).toVar();
        const high = vec2(nSin, nSin.negate()).toVar();      // (cosines of the two horizons)
        for (const s of steps) {
          const move = along.mul(s).toVar(), v = vd.mul(s).toVar(), e = Rd.mul(s).mul(2).toVar(), ss = s.mul(s).add(1e-12).toVar();
          for (const side of ['x', 'y']) {
            // outside the picture, on the pixel itself and behind the gun (g0: a depth of 0) nothing is seen
            const one = side === 'x', o = ivec2(one ? from.add(move) : from.sub(move)).toVar(), g = g1.mul(textureLoad(depthTex.value, o).x).add(g0).toVar(), r = float(1).sub(g).toVar();
            const h = RR.mul(g), len2 = g.mul(one ? h.add(e) : h.sub(e)).add(ss).toVar(), root = inverseSqrt(len2.mul(r).mul(r)).toVar(), ratio = len2.mul(root).toVar();
            const l = RL.mul(g), cosine = (one ? l.add(v) : l.sub(v)).mul(root).mul(r).negate(), fade = clamp(float(1).sub(ratio.mul(ratio).mul(near2)), 0, 1);
            const seen = o.notEqual(p).any().and(uvec2(o).lessThan(uvec2(size)).all()).and(abs(g).lessThan(r.mul(thick))).and(g.greaterThan(g0));
            high[side].addAssign(max(cosine.sub(high[side]), 0).mul(select(seen, fade, float(0))));
          }
        }
        // The inner integral in closed form (their equation 7), the two horizons h and the normal's angle g in the slice:
        // -cos(2h - g) + cos g + 2h sin g, with cos 2h and sin 2h taken from cos h instead of two more cosines; halved.
        const cs = clamp(high, -1, 1).toVar(), h = acos(cs).toVar(), s2 = cs.mul(sqrt(vec2(1).sub(cs.mul(cs)))).toVar();
        sum.addAssign(len.mul(nCos.mul(float(2).sub(dot(cs, cs))).add(nSin.mul(h.y.sub(h.x).sub(s2.y).add(s2.x)))));
      }
      out.x.assign(sum.div(2 * AO_SLICES));
    });
  });
  return vec4(out, 0, 1);
})();
// The occlusion's 3x3 blur: neighbours count by how close to this pixel's distance they are. The sky needs none.
const settled = (rough, I) => Fn(() => {
  const p = ivec2(screenCoordinate.xy).toVar(), here = textureLoad(rough, p).xy.toVar(), open = here.x.toVar();
  If(here.y.lessThan(I.far.mul(0.999)), () => {
    const lo = max(p.sub(1), ivec2(0)).toVar(), hi = min(p.add(1), ivec2(textureSize(textureLoad(rough))).sub(1)).toVar(), tol = float(-1).div(here.y.mul(0.04).add(0.04)).toVar(), wsum = float(1).toVar();
    const at = (x, y) => textureLoad(rough, ivec2(x < 0 ? lo.x : x ? hi.x : p.x, y < 0 ? lo.y : y ? hi.y : p.y)).xy.toVar();
    for (const four of [[[-1, -1], [0, -1], [1, -1], [-1, 0]], [[1, 0], [-1, 1], [0, 1], [1, 1]]]) {
      const v = four.map(([x, y]) => at(x, y)), w = exp(abs(vec4(...v.map(q => q.y)).sub(here.y)).mul(tol)).add(1e-3).toVar();
      open.addAssign(dot(vec4(...v.map(q => q.x)), w)); wsum.addAssign(dot(w, vec4(1)));
    }
    open.divAssign(wsum);
  });
  return vec4(pow(clamp(open, 0, 1), AO_POWER), 0, 0, 1);
})();

// The last look at the graded picture: edges smoothed, then sharpened, in one pass from the same five pixels.
// Smoothing is FXAA 3.11's search as three's FXAANode has it (same thresholds, same steps); the first step to either side is summed
// from pixels already here, and each side stops where it has found its end. Sharpening is RCAS, the contrast-adaptive filter of AMD's
// FSR 1 (as three's SharpenNode has it), which gives back the crispness the smoothing takes. Its four neighbours come as they were
// before smoothing: where they had steps they hold the sharpening back a little, which EDGE_SHARPER makes up for.
const FXAA_LUMA = vec3(0.3, 0.59, 0.11), FXAA_STEPS = [1.5, 2, 2, 2, 4], FXAA_GUESS = 8, EDGE_SHARPER = 1.18;
const crisp = (tex, sharpness) => Fn(() => {
  const px = vec2(1).div(vec2(textureSize(textureLoad(tex.value)))).toVar(), centre = screenCoordinate.xy.mul(px).toVar(), half = float(0.5);
  // (read through the sampler, at the very middle of a pixel: it stops at the picture's border by itself)
  const at = (x, y) => tex.sample(vec2(x ? centre.x.add(px.x.mul(x)) : centre.x, y ? centre.y.add(px.y.mul(y)) : centre.y)).level(0).rgb.toVar(), luma = c => dot(c, FXAA_LUMA).toVar();
  const here = at(0, 0), N = at(0, -1), W = at(-1, 0), E = at(1, 0), S = at(0, 1), m = luma(here), n = luma(N), w = luma(W), e = luma(E), s = luma(S), more = float(1).toVar();
  const high = max(max(max(n, s), max(e, w)), m).toVar(), range = high.sub(min(min(min(n, s), min(e, w)), m)).toVar();
  If(range.greaterThanEqual(max(0.0312, high.mul(0.063))), () => {
    const ne = luma(at(1, -1)), sw = luma(at(-1, 1)), nw = luma(at(-1, -1)), se = luma(at(1, 1));
    const f = smoothstep(0, 1, clamp(abs(n.add(e).add(s).add(w).mul(2).add(ne).add(nw).add(se).add(sw).div(12).sub(m)).div(range), 0, 1)).toVar();
    const bend = (a, b, mid) => abs(a.add(b).sub(mid.mul(2)));
    const flat = bend(s, n, m).mul(2).add(bend(se, ne, e)).add(bend(sw, nw, w)).greaterThanEqual(bend(e, w, m).mul(2).add(bend(se, sw, s)).add(bend(ne, nw, n))).toVar();
    const plus = select(flat, s, e).toVar(), minus = select(flat, n, w).toVar(), up = abs(plus.sub(m)).toVar(), down = abs(minus.sub(m)).toVar(), back = up.lessThan(down).toVar();
    const over = select(back, float(-1), float(1)).mul(select(flat, vec2(0, px.y), vec2(px.x, 0))).toVar(), blend = f.mul(f).toVar();
    // (a search never asks for more than half a pixel)
    If(blend.lessThan(half), () => {
      const along = select(flat, vec2(px.x, 0), vec2(0, px.y)).toVar(), from = centre.add(over.mul(half)).toVar();
      const edge = m.add(select(back, minus, plus)).mul(half).toVar(), enough = max(up, down).mul(0.25).toVar();
      // how far (in pixels) the edge runs on one way, and how bright it is where it ends; next and beside: the two pixels of the first step
      const run = (way, next, beside) => {
        const far = float(1).toVar(), d = next.add(beside).mul(half).sub(edge).toVar(), on = () => abs(d).lessThan(enough);
        const go = i => If(on(), () => {
          if (i === FXAA_STEPS.length) { far.addAssign(FXAA_GUESS); return; }
          far.addAssign(FXAA_STEPS[i]); d.assign(dot(tex.sample(from.add(along.mul(far.mul(way)))).level(0).rgb, FXAA_LUMA).sub(edge)); go(i + 1);
        });
        go(0); return { far, d };
      };
      const a = run(1, select(flat, e, s), select(flat, select(back, ne, se), select(back, sw, se)));
      const b = run(-1, select(flat, w, n), select(flat, select(back, nw, sw), select(back, nw, ne)));
      const end = select(a.far.lessThanEqual(b.far), a.d, b.d).greaterThanEqual(0);
      blend.assign(max(blend, select(end.equal(m.sub(edge).greaterThanEqual(0)), float(0), half.sub(min(a.far, b.far).div(a.far.add(b.far))))));
    });
    here.assign(tex.sample(centre.add(over.mul(blend))).level(0).rgb); more.assign(EDGE_SHARPER);
  });
  const low = min(min(N, W), min(E, S)).toVar(), top = max(max(N, W), max(E, S)).toVar();
  const lobe = max(min(low, here).div(top.mul(4)).negate(), vec3(1).sub(max(top, here)).div(low.mul(4).sub(4)));
  const k = max(float(-0.1875), min(max(lobe.r, max(lobe.g, lobe.b)), 0)).mul(sharpness).mul(more).toVar();
  return N.add(W).add(E).add(S).mul(k).add(here).div(k.mul(4).add(1));
})();

// The film look as a table: tone curve, lift/gamma/gain, black crush, split tone, S-curve, saturation and moods, worked out for
// TABLE³ colours whenever one of their numbers has moved enough to see, and looked up in the picture. The colours stand on a curve much like the
// eye's (a square root for the darks, ever wider steps for what glares, up to TABLE_TOP), so that between two of them the look
// is as good as straight. They are kept up to TABLE_FULL times white: a kill's warm flash goes past it before the vignette takes it back. The blue slices lie side by side: one picture that WebGL2 can draw into and filter as well.
const TABLE = 48, TABLE_KNEE = 0.6, TABLE_TOP = 32, TABLE_FIT = Math.sqrt((TABLE_TOP + TABLE_KNEE) / TABLE_TOP), TABLE_FULL = 1.3;
function lookTable(colour, numbers, isWebGPU) {
  const target = new RenderTarget(TABLE * TABLE, TABLE, { depthBuffer: false, type: UnsignedByteType }), material = new NodeMaterial(), quad = new QuadMesh(material);
  target.texture.name = 'look'; target.texture.generateMipmaps = false; target.texture.minFilter = target.texture.magFilter = LinearFilter;
  target.texture.internalFormat = isWebGPU ? 'rgb10a2unorm' : 'RGB10_A2'; material.name = quad.name = 'Look_table';
  material.fragmentNode = Fn(() => {
    const p = floor(screenCoordinate.xy).toVar(), slice = floor(p.x.div(TABLE)), at = vec3(p.x.sub(slice.mul(TABLE)), p.y, slice).div((TABLE - 1) * TABLE_FIT).toVar();
    const t = at.mul(at).toVar();
    return vec4(colour(t.mul(TABLE_KNEE).div(vec3(1).sub(t))).div(TABLE_FULL), 1);
  })();
  const tex = texture(target.texture), drawn = new Float64Array(numbers.length * 3).fill(NaN);
  // whether one of the numbers has left what the table was last drawn with (by half a step of its ten bits); takes them down
  const moved = () => {
    let any = false;
    for (let i = 0; i < numbers.length; i++) for (let k = 0; k < 3; k++) {
      const v = numbers[i].value, n = typeof v === 'number' ? v : k ? k > 1 ? v.z : v.y : v.x;
      if (!(Math.abs(n - drawn[i * 3 + k]) < 1 / 2048)) { any = true; break; }
    }
    if (any) for (let i = 0; i < numbers.length; i++) { const v = numbers[i].value; if (typeof v === 'number') drawn.fill(v, i * 3, i * 3 + 3); else v.toArray(drawn, i * 3); }
    return any;
  };
  return {
    // the look of the light c (0 and up)
    of(c) {
      const at = min(c.mul(inverseSqrt(c.mul(c.add(TABLE_KNEE)).add(1e-12))).mul(TABLE_FIT), 1).mul(TABLE - 1).toVar(), slice = min(floor(at.z), TABLE - 2).toVar();
      const x = slice.mul(TABLE).add(at.x).add(0.5).div(TABLE * TABLE).toVar(), y = at.y.add(0.5).div(TABLE);
      return mix(tex.sample(vec2(x, y)).level(0).rgb, tex.sample(vec2(x.add(1 / TABLE), y)).level(0).rgb, at.z.sub(slice)).mul(TABLE_FULL);
    },
    draw(renderer) {
      if (!moved()) return;
      const kept = RendererUtils.resetRendererState(renderer, _kept); renderer.setRenderTarget(target); quad.render(renderer); RendererUtils.restoreRendererState(renderer, kept);
    },
    dispose() { target.dispose(); material.dispose(); }
  };
}
const _kept = {};

// What the grade needs of the game's state, summed once a frame here and not again in every pixel. effects = 0 removes
// flashes, pulses, flicker and grain (game "effects" preference); motion = 0 removes tearing/shake/zoom.
function makeSums() {
  const D = {}; for (const k of ['exposure', 'glow', 'tick', 'corner', 'rim', 'tear', 'sway', 'zoom', 'ca', 'slow', 'slowReach', 'aim', 'contrast', 'sat', 'satRed', 'cool', 'warm', 'white', 'vignette', 'breath',
    'hurtFrom', 'hurt', 'hit', 'scan', 'scanAt', 'flicker', 'grain', 'sharp', 'harm', 'dim']) D[k] = uniform(0);
  D.wide = uniform(new Vector2(1, 1)); D.grainFrom = uniform(new Vector2()); D.gammaInv = uniform(new Vector3(1, 1, 1)); D.night = uniform(new Vector3(1, 1, 1));
  return D;
}
function sumUp(D, U, I, size) {
  const c01 = v => Math.min(1, Math.max(0, +v || 0)), mixed = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = c01((x - a) / (b - a)); return x * x * (3 - 2 * x); };
  const fx = I.effects.value, mo = I.motion.value, t = U.time.value, tick = Math.floor(t * 24) % 4096, aspect = size.x / size.y;
  const danger = c01(U.danger.value) * mixed(0.5, 1, fx), damage = c01(U.damage.value) * mixed(0.35, 1, fx), surge = c01(U.surge.value), blackout = c01(U.blackout.value), slow = c01(U.slowmo.value);
  const kill = c01(U.killFlash.value) * fx, flash = c01(U.flash.value) * fx, health = c01(U.health.value), hit = damage * Math.sqrt(damage);
  D.exposure.value = I.baseExposure.value * Math.min(8, Math.max(0, U.exposure.value)) * (flash * 0.5 + 1) * (kill * 0.3 + 1) * mixed(1, 0.045, blackout);
  D.glow.value = I.bloomStrength.value * (1 + kill * 0.6 + flash * 0.4);
  D.tick.value = tick; { const h = Math.imul(tick + 1, 2654435761) >>> 0; D.grainFrom.value.set((h >>> 8 & 255) / NOISE, (h >>> 20 & 255) / NOISE); } D.wide.value.set(aspect, 1); D.corner.value = 4 / (aspect * aspect + 1); D.rim.value = 2 / Math.hypot(aspect, 1);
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
  D.harm.value = Math.max(D.breath.value, D.hurt.value, D.hit.value); D.dim.value = Math.max(blackout, D.scan.value);
  D.grain.value = (c01(U.grain.value) + danger * 0.2) * fx * 0.11; D.sharp.value = 2 ** -I.sharpness.value;
}

function buildChain(ctx, tierName) {
  const tier = ctx.tiers[tierName], { renderer, scene, fpScene, camera, U, I, D } = ctx;
  const c01 = n => clamp(n, 0, 1), one = float(1), exposure = D.exposure;

  const scenePass = oncePerRender(new ViewmodelPassNode(scene, fpScene, camera, { samples: 0 }, !!tier.ao, I.gunMargin), ctx);
  const sceneTex = scenePass.getTextureNode('output');

  // High: GTAO on the world (its depth is whole but for what the gun hides: the viewmodel has its own target), blurred 3x3 with depth weights.
  let aoRaw = null, aoBlur = null;
  if (tier.ao) {
    aoRaw = between(occlusion(scenePass.getTextureNode('depth'), I), ctx, { resolutionScale: tier.aoScale, format: RGFormat, type: HalfFloatType });
    aoBlur = between(settled(aoRaw, I), ctx, { resolutionScale: tier.aoScale, format: RedFormat, type: UnsignedByteType });
  }
  const fpTex = scenePass.fpTarget ? texture(scenePass.fpTarget.texture) : null;
  // Raw world sample without AO (used inside multi-tap CA / motion / ADS / slowmo blurs), and single-sample AO application.
  const rawWorldAt = q => sceneTex.sample(q).level(0).rgb;
  const applyAO = (c, q) => {
    if (!aoBlur) return c;
    const k = I.aoStrength.mul(one.sub(smoothstep(0.3, 2.2, dot(c, LUMA).mul(I.baseExposure))));
    return c.mul(mix(one, aoBlur.sample(q).level(0).r, k));
  };
  // The world at q with occlusion (eased off where the torch already lights it brightly).
  const worldAt = q => applyAO(rawWorldAt(q), q);
  // the viewmodel target is effectively premultiplied (cleared to 0, blended in): opaque gun pixels replace the
  // world, blended flashes add over it
  const withGun = (c, v) => c.mul(one.sub(c01(v.a))).add(v.rgb);
  const blurTaps = fpTex ? tier.blur | 0 : 0;

  // What the glow is made of. Its fourth number says where the gun (or its flash) is: carried along and spread with the glow, it tells
  // the grade, which reads the glow anyway, where there is nothing of the gun to read.
  const lit = Fn(() => {
    const c = worldAt(uv()).toVar(), cover = float(0).toVar();
    if (fpTex) { const v = fpTex.sample(uv()).level(0).toVar(); c.assign(withGun(c, v)); cover.assign(min(v.r.add(v.g).add(v.b).add(v.a), 1)); }
    return vec4(min(c.mul(exposure), vec3(16)), cover);
  })();
  const bloomNode = oncePerRender(bloom(lit, { dirt: tier.dirt ? texture(ctx.dirt()) : null, lensDirt: I.lensDirt, strength: D.glow, radius: I.bloomRadius, threshold: I.bloomThreshold, knee: I.bloomKnee,
    tints: [[1, 1, 1], [1, 0.98, 0.95], [1.03, 0.95, 0.88], [1.06, 0.92, 0.8], [1.1, 0.9, 0.74]].map(c => new Vector3(...c)) }), ctx).setResolutionScale(tier.bloomScale);
  const bloomTex = bloomNode.getTextureNode();
  const toneMap = TONEMAPS[ctx.toneMapping] || acesFilmicToneMapping;

  const noise = texture(ctx.noise());
  // Filmic tone map, then the look (looks.js) in display space: what lookTable() keeps.
  const look = lookTable(hdr => {
    const s = sRGBTransferOETF(toneMap(hdr, one)).toVar();
    // lift/gamma/gain, black crush, split tone, S-curve
    s.assign(pow(clamp(s.mul(I.gain).add(I.lift.mul(one.sub(s))), 0, 1), D.gammaInv));
    s.assign(max(s.sub(I.toe.mul(one.sub(s)).mul(one.sub(s))), 0));
    s.mulAssign(mix(I.shadowTint, I.highlightTint, smoothstep(I.balance.add(0.06), I.balance.add(0.78), dot(s, LUMA))));
    s.assign(clamp(s, 0, 1));
    s.assign(mix(s, s.mul(s).mul(float(3).sub(s.mul(2))), D.contrast));
    // reds keep their colour while the rest drains: blood, fire, eyes and exit signs stay where the eye goes
    const red = smoothstep(0.03, 0.2, s.r.sub(max(s.g, s.b))).mul(I.keepReds);
    s.assign(mix(vec3(dot(s, LUMA)), s, mix(D.sat, D.satRed, red)));
    // surge, kill flash, white flash
    s.assign(mix(s, s.mul(vec3(0.72, 0.97, 1.3)).add(vec3(0, 0.02, 0.055)), D.cool));
    s.assign(mix(s, s.mul(vec3(1.12, 1.02, 0.86)).add(vec3(0.04, 0.02, 0)), D.warm));
    s.assign(mix(s, vec3(1, 0.95, 0.86), D.white));
    return s;
  }, [I.gain, I.lift, D.gammaInv, I.toe, I.shadowTint, I.highlightTint, I.balance, D.contrast, I.keepReds, D.sat, D.satRed, D.cool, D.warm, D.white],
  !!(renderer.backend && renderer.backend.isWebGPUBackend));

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
    const world = vec3(0).toVar(), fringed = () => { world.assign(vec3(rawWorldAt(p.sub(off)).r, rawWorldAt(p).g, rawWorldAt(p.add(off)).b)); };
    if (!blurTaps) fringed(); else {
      // Camera motion blur (rotation only, so it needs no velocity buffer): where this pixel's view ray pointed a
      // shutter-length ago, from the camera's turn (I.turn, a 3x3 rotation) and the lens (I.tanHalf). Taps centred on p.
      // Nobody asks while the camera is all but still (blurOn is 0 then); and what is all smear needs no sharp picture under it.
      const vel = vec2(0).toVar(), len = float(0).toVar();
      If(I.blurOn.greaterThan(0), () => {
        const ndc = vec2(p.x.mul(2).sub(1), one.sub(p.y).mul(2).sub(1));
        const ray = I.turn.mul(vec3(ndc.mul(I.tanHalf), -1));
        const prev = ray.xy.div(max(ray.z.negate(), 1e-3)).div(I.tanHalf);
        vel.assign(p.sub(vec2(prev.x.mul(0.5).add(0.5), one.sub(prev.y.mul(0.5).add(0.5)))).mul(I.blurOn)); len.assign(length(vel));
      });
      If(len.lessThan(BLUR_ALL), fringed);
      If(len.greaterThan(BLUR_NONE), () => {
        vel.mulAssign(min(len, BLUR_MAX).div(len));
        // a per-pixel jitter of up to one tap spacing turns the taps' ghost copies into fine noise the grain hides
        const acc = vec3(0).toVar(), jit = noise.sample(screenCoordinate.xy.div(NOISE)).level(0).g.sub(0.5);
        const from = p.add(vel.mul(jit.div(blurTaps - 1).sub(0.5))).toVar(), step = vel.div(blurTaps - 1).toVar();
        for (let i = 0; i < blurTaps; i++) acc.addAssign(rawWorldAt(from.add(step.mul(i))));
        world.assign(mix(world, acc.div(blurTaps), smoothstep(BLUR_NONE, BLUR_ALL, len)));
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
    const col = applyAO(world, p).toVar(), glow = bloomTex.sample(p).toVar();
    if (fpTex) If(glow.a.greaterThan(0), () => { col.assign(withGun(col, fpTex.sample(p).level(0))); });
    const hdr = col.mul(exposure).add(glow.rgb);
    const s = look.of(hdr).toVar();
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
    const s = vec3(color).toVar(), n = noise.sample(floor(screenCoordinate.div(I.grainScale)).add(0.5).div(NOISE).add(D.grainFrom)).level(0).rg.toVar();
    // (less of it where the picture is bright)
    const grain = n.x.mul(2).sub(1).mul(D.grain.mul(one.sub(dot(s, LUMA).mul(0.65))));
    return vec4(s.add(grain.add(n.y.sub(0.5).div(255))), 1);
  })();

  // Grain goes on last, so it is never sharpened.
  const gradedTex = tier.aa ? between(vec4(graded, 1), ctx) : null, output = finish(gradedTex ? crisp(gradedTex, D.sharp) : graded);
  const pipeline = new RenderPipeline(renderer, output);
  pipeline.outputColorTransform = false;
  return {
    tier, pipeline, scenePass, bloomNode, blurTaps, look,
    passes: (scenePass.fpTarget ? 2 : 1) + BLOOM_PASSES + (aoRaw ? 2 : 0) + (gradedTex ? 1 : 0) + 1,
    dispose() {
      pipeline.dispose(); scenePass.dispose(); bloomNode.dispose(); look.dispose();
      for (const t of [aoRaw, aoBlur, gradedTex]) if (t) { t.renderTarget.dispose(); t.dispose(); }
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
    aoStrength: uniform(0.85), near: uniform(0.1), far: uniform(100),
    shadowTint: uniform(new Vector3(0.92, 0.98, 1.08)), highlightTint: uniform(new Vector3(1.08, 1.0, 0.86)),
    lift: uniform(new Vector3(0, 0, 0)), gamma: uniform(new Vector3(1, 1, 1)), gain: uniform(new Vector3(1, 1, 1)), balance: uniform(0),
    keepReds: uniform(0), toe: uniform(0), sharpness: uniform(0.55), motionBlur: uniform(1),
    turn: uniform(new Matrix3()), tanHalf: uniform(new Vector2(1, 1)), blurOn: uniform(0), gunMargin: uniform(new Vector2(0, 0)) };
  let dirtTex = null, noiseTex = null, chain = null, quality = 'low', disposed = false, lastTime = 0, failure = null, compileTail = Promise.resolve();
  const tiers = {};
  for (const k of Object.keys(TIERS)) tiers[k] = Object.assign({}, TIERS[k], opts.tiers && opts.tiers[k]);
  // Tone curve follows the renderer's (so low and pipeline tiers match) unless overridden; ACES is the default look.
  const rendererCurve = () => renderer.toneMapping === AgXToneMapping ? 'agx' : renderer.toneMapping === NeutralToneMapping ? 'neutral' : 'aces';
  const D = makeSums(), ctx = { renderer, scene, fpScene, camera, U, I, D, tiers, serial: 0, toneMapping: TONEMAPS[opts.toneMapping] ? opts.toneMapping : rendererCurve(), dirt: () => dirtTex || (dirtTex = makeDirtTexture()), noise: () => noiseTex || (noiseTex = makeNoiseTexture()) };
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
    // (the picture's corners move the most: where not even they would smear, no pixel need work out its own way)
    const { x, y } = I.tanHalf.value; let most = 0;
    for (let i = 0; i < 4; i++) {
      const u = i & 1 ? x : -x, v = i & 2 ? y : -y, z = Math.max(1e-3, e[10] - e[2] * u - e[6] * v);
      most = Math.max(most, Math.hypot((u - (e[0] * u + e[4] * v - e[8]) / z) / x, (v - (e[1] * u + e[5] * v - e[9]) / z) / y) / 2);
    }
    if (most * I.blurOn.value < BLUR_NONE) I.blurOn.value = 0;
    rotPrev.copy(rotNow); havePrev = true;
  }
  const backend = () => renderer.backend && renderer.backend.isWebGPUBackend ? 'webgpu' : 'webgl2';
  const normalize = level => level === 'low' || level === 'medium' || level === 'high' ? level : level === 'auto' ? 'high' : 'medium';

  // Without a chain: gun, world and what is seen through, or in the old order (world, clear depth, gun) where that cannot be,
  // with render-pass clears (explicit clear() calls proved unreliable on WebGPU when rendering through an output render target).
  // They go straight into the renderer's own HDR frame buffer, where they end up anyway: told to draw one of them to the
  // screen, the engine would tone map a picture that is not finished, for nobody to see.
  function direct() {
    const ac = renderer.autoClear, acc = renderer.autoClearColor, acd = renderer.autoClearDepth, rt = renderer.getRenderTarget();
    const hdr = fpScene && rt === null && renderer.needsFrameBufferTarget && typeof renderer._getFrameBufferTarget === 'function' ? renderer._getFrameBufferTarget() : null;
    if (hdr && canLead(renderer, scene) && typeof renderer._renderOutput === 'function') {
      renderer.setRenderTarget(hdr);
      try { gunFirst(renderer, scene, fpScene, camera, () => renderer.render(scene, camera)); } finally { renderer.setRenderTarget(rt); }
      renderer._renderOutput(hdr); return;
    }
    renderer.autoClear = true; renderer.autoClearColor = true; renderer.autoClearDepth = true;
    if (hdr) renderer.setRenderTarget(hdr);
    try { renderer.render(scene, camera); } finally { if (hdr) renderer.setRenderTarget(rt); }
    if (fpScene) { renderer.autoClearColor = false; renderer.render(fpScene, camera); }
    renderer.autoClear = ac; renderer.autoClearColor = acc; renderer.autoClearDepth = acd;
  }
  // How far from a pixel its colour may be read out of the world's picture (as parts of the picture): colour fringes, slow motion,
  // aim focus and the smear of a turn, which is strongest in a corner; and five pixels, for the corner shading, which is made and blurred at half size. -1: too far to be
  // worth a sheet behind the gun.
  const FARTHEST = 0.03, ray = new Vector3();
  function gunMargin() {
    let far = Math.max(D.ca.value / 2, D.slow.value > 0.004 ? 3 * D.slowReach.value : 0, 0.007 * D.aim.value);
    if (chain.blurTaps && I.blurOn.value > 0) for (let i = 0; i < 4; i++) {
      const x = i & 1 ? 1 : -1, y = i & 2 ? 1 : -1, t = I.tanHalf.value; ray.set(x * t.x, y * t.y, -1).applyMatrix3(I.turn.value); const z = Math.max(1e-3, -ray.z);
      far = Math.max(far, 0.58 * Math.min(BLUR_MAX, Math.hypot(x - ray.x / z / t.x, y - ray.y / z / t.y) / 2 * I.blurOn.value));
    }
    if (far > FARTHEST) I.gunMargin.value.set(-1, -1); else I.gunMargin.value.set(far + 5 / size.x, far + 5 / size.y);
  }
  function teardown() {
    try { if (chain) chain.dispose(); } catch (e) { /* lost device: nothing left to free */ }
    chain = null;
    if (dirtTex) { dirtTex.dispose(); dirtTex = null; }
    if (noiseTex) { noiseTex.dispose(); noiseTex = null; }
  }
  function rebuild() {
    teardown();
    if (disposed || quality === 'low') return;
    try { chain = buildChain(ctx, quality); failure = null; }
    catch (e) { failure = String(e && e.message || e); chain = null; console.warn('HollowPostFX: pipeline unavailable, using direct rendering.', e); }
  }
  // Preparing shapes asks for the lights' shadows too, and a shadow that is drawn only when told to takes that for its turn:
  // its picture stays as it was, or without what is new. So it is told once more when they are done.
  const shadowsAnew = () => { if (!disposed) scene.traverse(o => { if (o.isLight && o.castShadow && o.shadow && !o.shadow.autoUpdate) o.shadow.needsUpdate = true; }); };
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
          renderer.setRenderTarget(prevRT); renderer.setMRT(prevMRT); renderer.contextNode = prevCtx; shadowsAnew();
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
        shadowsAnew();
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
      const tanY = Math.tan((camera.fov || 70) * Math.PI / 360) / (camera.zoom || 1); I.tanHalf.value.set(tanY * (camera.aspect || 1), tanY);
      if (chain.blurTaps) shutter(dt);
      sumUp(D, U, I, size); if (chain.scenePass.fpTarget) gunMargin();
      ctx.serial++;
      // Shapes being prepared in the background (compile, compileObject) leave the engine pointed at the pass's own picture
      // between two frames: this one goes to the screen all the same, and they go on where they were.
      const rt = renderer.getRenderTarget(), taken = rt !== null && (rt === chain.scenePass.renderTarget || rt === chain.scenePass.fpTarget), mrt = renderer.getMRT(), context = renderer.contextNode;
      if (taken) { renderer.setRenderTarget(null); renderer.setMRT(null); renderer.contextNode = plain; }
      try { chain.look.draw(renderer); chain.pipeline.render(); }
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
