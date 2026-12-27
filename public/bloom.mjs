// The Hollow — the glow round bright lights on medium and high: the look of three.js's BloomNode (its five widths of glow, their
// strengths and colours) for about a quarter of the work. bloom(input, { strength, radius, threshold, knee, tints, dirt, lensDirt }) -> node.
// The input's fourth number is no colour: it is carried along and spread as far as the narrowest glow, and comes out as the fourth
// number of the glow (postfx.mjs marks with it where the gun is). dirt is the lens's grime, a picture that shines where the glow falls.
//
// three blurs five pictures of 1/2 to 1/32 of the screen across and then down, and adds them up at half size: twelve passes, seven
// of them over a quarter or more of a million pixels at 1280x720. A glow is smooth, so here every width is made in a picture half
// that size, where the same blur needs half the taps on a quarter of the pixels:
//   bright (1/2 of the screen)  what is brighter than the threshold, as before
//   half   (1/4)                shrunk by a 1-3-3-1 filter, which keeps a lamp's middle where it is: it must not hop as you walk
//   glow 1 (1/8)                across, then down
//   glow 2, 3, 4 (1/16 to 1/64) each in one pass from the one before, itself so soft that taps can stand wide apart
//   sum    (1/4)                the narrowest glow (four taps of `half`) and the other four
// The numbers in WIDE and NARROW were fitted to three's own chain, light by light at every place between two texels: each glow has
// the same total light, the same width and a peak within 4 % of it.
import { HalfFloatType, RenderTarget, Vector2, Vector3, Node, QuadMesh, NodeMaterial, RendererUtils, NodeUpdateType } from 'three/webgpu';
import { nodeObject, Fn, uv, vec2, vec3, vec4, passTexture, uniform, texture, context, clamp, max } from 'three/tsl';

// One axis of each blur: how far the taps stand from the middle (in texels of the picture drawn) and what each weighs, both ways.
const NARROW = [[0.539, 0.4973]];
const WIDE = [
  [[0.5, 0.2287], [1.5, 0.1604], [2.5, 0.0789], [3.5, 0.0272]],
  [[0.8, 0.26], [2.4, 0.168], [4, 0.0701]],
  [[1, 0.2523], [3, 0.1618], [5, 0.0666], [7, 0.0176]],
  [[1.2, 0.2483], [3.6, 0.162], [6, 0.0689], [8.4, 0.0191]]
];
const HALF = [[0.375, 0.5]];      // (3 + 1 texels of the picture twice as fine, in one filtered tap each way)
const both = taps => taps.flatMap(([o, w]) => [[o, w], [-o, w]]), ONE = [[0, 1]];
const FACTORS = [1, 0.8, 0.6, 0.4, 0.2];
const quad = new QuadMesh(), size = new Vector2();
let kept;

// The tex's light round here, summed over the taps across and down; texel = the size of one texel of the picture being drawn.
const gather = (tex, texel, across, down) => {
  const at = uv();
  let sum = null;
  for (const [x, a] of across) for (const [y, b] of down) {
    const tap = tex.sample(at.add(texel.mul(vec2(x, y)))).level(0).mul(a * b); sum = sum ? sum.add(tap) : tap;
  }
  return sum;
};

// Soft-knee bright pass on the peak channel (saturated red exit signs still bloom; lit walls below threshold do not).
const brightPart = Fn(([color, threshold, knee]) => {
  const c = vec4(color).toVar(), peak = max(c.r, max(c.g, c.b)).toVar();
  const soft = clamp(peak.sub(threshold).add(knee), 0, knee.mul(2)).toVar();
  return vec4(c.rgb.mul(max(soft.mul(soft).div(knee.mul(4).add(1e-4)), peak.sub(threshold)).div(max(peak, 1e-4))), c.a);
});

class GlowNode extends Node {
  static get type() { return 'GlowNode'; }
  constructor(input, { strength, radius, threshold, knee, tints, dirt = null, lensDirt = null }) {
    super('vec4');
    this.input = input; this.strength = strength; this.radius = radius; this.threshold = threshold; this.knee = knee; this.tints = tints; this.dirt = dirt; this.lensDirt = lensDirt;
    this.scale = 0.5; this.passes = []; this.shares = FACTORS.map(() => uniform(new Vector3()));
    this.output = this.picture('glow'); this.textureNode = passTexture(this, this.output.texture);
    this.updateBeforeType = NodeUpdateType.FRAME;
  }
  picture(name) {
    const t = new RenderTarget(1, 1, { depthBuffer: false, type: HalfFloatType });
    t.texture.name = 'Glow.' + name; t.texture.generateMipmaps = false;
    return t;
  }
  getTextureNode() { return this.textureNode; }
  setResolutionScale(scale) { this.scale = scale; return this; }
  getResolutionScale() { return this.scale; }
  // The bright picture is `scale` of the screen; the pass at `level` is drawn at that size halved so many times.
  setSize(width, height) {
    const w = Math.floor(width * this.scale), h = Math.floor(height * this.scale);
    for (const p of this.passes) {
      const x = Math.max(1, w >> p.level), y = Math.max(1, h >> p.level);
      p.target.setSize(x, y); p.texel.value.set(1 / x, 1 / y);
    }
  }
  updateBefore({ renderer }) {
    kept = RendererUtils.resetRendererState(renderer, kept);
    renderer.getDrawingBufferSize(size); this.setSize(size.x, size.y);
    // how much each width adds, worked out here once and not in every pixel
    const s = this.strength.value, r = this.radius.value;
    FACTORS.forEach((f, i) => this.shares[i].value.copy(this.tints[i]).multiplyScalar(s * (f + (1.2 - 2 * f) * r)));
    for (const p of this.passes) {
      renderer.setRenderTarget(p.target); quad.material = p.material; quad.name = p.material.name; quad.render(renderer);
    }
    RendererUtils.restoreRendererState(renderer, kept);
  }
  setup(builder) {
    if (this.passes.length) return this.textureNode;
    const shared = context(builder.getSharedContext());
    const add = (name, level, color, target = this.picture(name)) => {
      const texel = uniform(new Vector2(1, 1)), material = new NodeMaterial();
      material.contextNode = shared; material.name = 'Glow_' + name; material.fragmentNode = Fn(() => vec4(color(texel)))();
      this.passes.push({ target, level, texel, material });
      return texture(target.texture);
    };
    const bright = add('bright', 0, () => brightPart(this.input, this.threshold, this.knee));
    const half = add('half', 1, t => gather(bright, t, both(HALF), both(HALF)));
    const across = add('across', 2, t => gather(half, t, both(WIDE[0]), ONE)), glows = [add('1', 2, t => gather(across, t, ONE, both(WIDE[0])))];
    for (let i = 1; i < WIDE.length; i++) { const from = glows[i - 1]; glows.push(add(String(i + 1), i + 2, t => gather(from, t, both(WIDE[i]), both(WIDE[i])))); }
    // The lens's grime lights up where the glow falls on it: both are soft, so it is done here and not in every pixel of the screen.
    add('sum', 1, t => {
      const own = gather(half, t, both(NARROW), both(NARROW)).toVar();
      const sum = glows.reduce((sum, g, i) => sum.add(g.sample(uv()).level(0).rgb.mul(this.shares[i + 1])), own.rgb.mul(this.shares[0]));
      return vec4(this.dirt ? sum.mul(this.dirt.sample(uv()).level(0).rgb.mul(this.lensDirt).add(1)) : sum, own.a);
    }, this.output);
    return this.textureNode;
  }
  dispose() {
    super.dispose(); this.output.dispose();
    for (const p of this.passes) { p.target.dispose(); p.material.dispose(); }
    this.passes = [];
  }
}

export const PASSES = 8;
export const bloom = (input, options) => new GlowNode(nodeObject(input), options);
