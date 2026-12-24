// What the Standing Sea drowned, as one sees it through the glass: a frieze that public/helion/sea.js lays behind the wave's
// face, moved by where one looks from, so that it hangs in the depth. Modelled here in tapered limbs and looked at with
// rays, light coming down from above and behind as it does through the crest.
//   public/textures/helion/sea_deep/d-<width>.webp
//     R: how much a thing hides (near layer: giants in chains, 889 m of it to the tile, its middle at the gate)
//     G: the light on it: a rim from above, and whatever is pressed against the glass
//     B: how much a thing hides in the far layer (hulls, whales; 684 m to the tile)
//   Upward 128 m, the ground at the bottom.
//
//   node scripts/helion/sea-deep.mjs        (OUT=<dir> writes elsewhere, HALF=1 a quick look)
import fs from 'node:fs'; import path from 'node:path';
import { sharp, REPO } from '../plain/tools.mjs';
const OUT = process.env.OUT || path.join(REPO, 'public/textures/helion/sea_deep'), K = process.env.HALF ? 2 : 1, W = 4096 / K, H = 512 / K, HIGH = 128;
fs.mkdirSync(OUT, { recursive: true });
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v, smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); }, lerp = (a, b, k) => a + (b - a) * k;
function numbers(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], mid = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)], sub = (a, b) => add(a, b, -1), len = a => Math.hypot(...a), unit = a => { const l = len(a) || 1; return a.map(v => v / l); };

/* ---------------------------------------------------------------- limbs */
// A body is a list of limbs [ax, ay, az, bx, by, bz, ra, rb] that melt into each other over `soft` metres, and of hard ones
// (chains, hair) that do not. x to the right, y up, z into the depth behind the glass.
class Body {
  constructor(soft) { this.soft = soft; this.flesh = []; this.hard = []; }
  limb(a, b, ra, rb = ra) { this.flesh.push([...a, ...b, ra, rb]); return this; }
  bone(a, b, ra, rb = ra) { this.hard.push([...a, ...b, ra, rb]); return this; }
  map(f, k = 1) { for (const l of [this.flesh, this.hard]) for (const q of l) { const a = f(q.slice(0, 3)), b = f(q.slice(3, 6)); q.splice(0, 8, ...a, ...b, q[6] * k, q[7] * k); } return this; }
  join(o) { this.flesh.push(...o.flesh); this.hard.push(...o.hard); return this; }
}
function hand(B, wrist, dir, side, size, spread = 1, bend = 0) {
  // a palm on the glass, its fingers wide: dir: where they point, side: which way the thumb lies
  const d = unit(dir), s = unit([d[1] * side, -d[0] * side, 0]), palm = add(wrist, d, size * .42);
  for (let i = 0; i < 4; i++) {
    const o = (i - 1.5) * .165 * size, k0 = add(add(palm, s, -o), d, size * (.03 - .035 * Math.abs(i - 1.2))), a = add(wrist, s, -o * .5);
    B.bone(a, k0, size * .085, size * .088);
    const fan = unit(add(d, s, -(i - 1.5) * .24 * spread)), long = size * [.52, .62, .58, .44][i], j = add(k0, fan, long * .5), e = add(j, unit(add(fan, [0, 0, 1], bend)), long * .52);
    B.bone(k0, j, size * .062, size * .056); B.bone(j, e, size * .058, size * .034);
  }
  B.bone(wrist, add(wrist, d, size * .3), size * .12, size * .15);
  const t0 = add(wrist, s, size * .12), t1 = add(add(t0, s, size * .24), d, size * .20), t2 = add(add(t1, s, size * .16), d, size * .22); B.bone(t0, t1, size * .09, size * .068); B.bone(t1, t2, size * .064, size * .04);
}
// A giant h metres tall from the joints of a pose (in parts of h, the hip at 0, 0).
function giant(h, pose, seed) {
  const B = new Body(h * .018), r = numbers(seed), j = {}; for (const k in pose) if (Array.isArray(pose[k]) && pose[k].length === 3) j[k] = pose[k].map(v => v * h);
  const hip = j.hip || [0, 0, 7], chest = j.chest, neck = j.neck, head = j.head, T = (k, a, b) => k * h * lerp(1, 1, a + b);
  // trunk: starved, the ribs' basket wide, the waist drawn in
  const across = unit(sub(j.sr, j.sl)), out = [across[1], -across[0], 0];
  B.limb(add(chest, across, -h * .052), add(chest, across, h * .052), h * .060, h * .060); B.limb(add(mid(hip, chest, .62), across, -h * .042), add(mid(hip, chest, .62), across, h * .042), h * .052, h * .052);
  B.limb(add(mid(hip, chest, .3), across, -h * .026), add(mid(hip, chest, .3), across, h * .026), h * .046, h * .046); B.limb(add(hip, across, -h * .035), add(hip, across, h * .035), h * .05, h * .05); B.limb(chest, neck, h * .05, h * .026);
  // the ribs show, and the bones of the shoulders
  const spine = unit(sub(chest, hip)); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { const o = add(chest, spine, h * (.022 - i * .023)), w = h * (.092 - Math.abs(i - 2) * .006), p = [[.10, -.064, .004], [.55, -.056, -.006], [.98, -.022, -.020]].map(([u, z, y]) => add(add(add(o, across, s * w * u), [0, 0, 1], h * z), spine, h * y)); B.bone(p[0], p[1], h * .0055, h * .006); B.bone(p[1], p[2], h * .006, h * .005); }
  for (const s of ['l', 'r']) {
    const sh = j['s' + s], el = j['e' + s], wr = j['w' + s], kn = j['k' + s], an = j['a' + s], hj = add(hip, across, (s === 'r' ? 1 : -1) * h * .045);
    B.limb(neck, sh, h * .022, h * .036); B.limb(chest, sh, h * .05, h * .034); B.limb(sh, mid(sh, el, .45), h * .033, h * .029); B.limb(mid(sh, el, .45), el, h * .029, h * .019); B.limb(el, mid(el, wr, .3), h * .021, h * .024); B.limb(mid(el, wr, .3), wr, h * .024, h * .0135);
    if (kn) { B.limb(hj, mid(hj, kn, .4), h * .05, h * .042); B.limb(mid(hj, kn, .4), kn, h * .042, h * .025); B.limb(kn, mid(kn, an, .35), h * .026, h * .030); B.limb(mid(kn, an, .35), an, h * .030, h * .015); const f = pose['f' + s] || [0, -.06, -.04]; B.limb(an, add(an, f, h), h * .018, h * .012); }
    const hd = pose['h' + s]; if (hd) hand(B, wr, hd.dir, hd.side ?? (s === 'r' ? -1 : 1), h * .125, hd.spread ?? 1, hd.bend || 0);
    // the iron on the wrist
    const w = unit(sub(wr, el)); B.bone(add(wr, w, -h * .022), add(wr, w, -h * .004), h * .021, h * .021);
  }
  // the head: skull, brow, cheekbones, the long jaw hanging open
  const up = unit(sub(head, neck)), sideways = [up[1], -up[0], 0], faceTo = pose.look ? unit(pose.look) : [0, -.25, -1], fwd = z => add(head, faceTo, h * z);
  B.limb(neck, head, h * .024, h * .03); B.limb(add(head, up, h * .035), add(head, up, h * .012), h * .043, h * .042); B.limb(add(fwd(.012), up, -h * .008), add(fwd(.016), up, -h * .045), h * .03, h * .019);
  for (const s of [-1, 1]) B.limb(add(add(fwd(.02), sideways, s * h * .02), up, h * .004), add(add(fwd(.02), sideways, s * h * .012), up, -h * .03), h * .012, h * .01);
  // the ring on its neck
  for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, b = (i + 1) / 10 * 6.283, q = t => add(add(neck, sideways, Math.cos(t) * h * .04), [0, 0, 1], Math.sin(t) * h * .04); B.bone(q(a), q(b), h * .009, h * .009); }
  // hair and beard drift upward
  if (pose.hair !== 0) for (let i = 0; i < 17; i++) { const a = (i / 16 - .5) * 2.9; let p = add(add(add(head, sideways, Math.sin(a) * h * .038), up, h * (.03 + .035 * Math.cos(a))), [0, 0, 1], h * .012), k = h * .008; const sway = pose.sway || 0; for (let q = 0; q < 6; q++) { const n = add(p, [Math.sin(a) * h * .012 + Math.sin(q * 1.3 + i * .9 + seed) * h * .012 + sway * h * .02 * (q + 1) / 3, h * (.026 + .012 * r()), h * .004]); B.bone(p, n, k, k * .8); p = n; k *= .8; } }
  // rags from the hip, trailing
  if (pose.rags) for (let i = 0; i < 11; i++) { const a = (i / 10 - .5); let p = add(add(hip, across, a * h * .13), [0, h * .02, -h * .02 * Math.cos(a * 3)]), k = h * .012; const n = [3, 5, 2, 6, 3, 1, 4, 2, 7, 3, 4][i]; for (let q = 0; q < n; q++) { const e = add(p, [a * h * .035 + Math.sin(q * .9 + i * 1.7) * h * .012 + (pose.trail || 0) * h * .03, -h * .052, Math.sin(q + i) * h * .008]); B.limb(p, e, k, k * .85); p = e; k *= .82; } }
  // a king of the sun still wears its rays
  if (pose.crown) { const c = add(head, up, h * .03); for (let i = 0; i < 11; i++) { const a = (i / 10 - .5) * 2.7, d = add(up.map(v => v * Math.cos(a)), sideways, Math.sin(a)); B.bone(add(c, d, h * .045), add(c, d, h * (i % 2 ? .10 : .125)), h * .007, h * .003); } for (let i = 0; i < 12; i++) { const a = (i / 12 - .5) * 2.9, b = ((i + 1) / 12 - .5) * 2.9, q = t => add(add(c, up, Math.cos(t) * h * .052), sideways, Math.sin(t) * h * .052); B.bone(q(a), q(b), h * .008, h * .008); } }
  // empty eyes, an open mouth
  B.pits = []; if ((pose.look || [0, 0, -1])[2] < -.55) { for (const s of [-1, 1]) B.pits.push([add(add(fwd(.03), sideways, s * h * .0165), up, h * .008), h * .0115, h * .0095]); B.pits.push([add(fwd(.03), up, -h * .036), h * .011, h * .0165]); }
  B.joints = j; return B;
}
// Links as long as a man is tall and more, every second one seen on edge, hanging between two points.
function chain(from, to, sag, link = 4.2, thick = .62) {
  const B = new Body(.01), n = Math.max(3, Math.round(Math.hypot(...sub(to, from)) * (1 + sag * .01) / (link * .8))), at = t => add(mid(from, to, t), [0, -Math.sin(t * Math.PI) * sag, 0]);
  for (let i = 0; i < n; i++) {
    const a = at(i / n), b = at((i + 1) / n), d = unit(sub(b, a)), s = i % 2 ? [d[1], -d[0], 0] : [0, 0, 1], w = link * .26, e0 = add(a, d, -link * .10), e1 = add(b, d, link * .10), q = (e, k) => add(e, s, k * w);
    B.bone(q(e0, 1), q(e1, 1), thick); B.bone(q(e0, -1), q(e1, -1), thick); B.bone(q(e0, -1), q(e0, 1), thick); B.bone(q(e1, -1), q(e1, 1), thick);
  }
  return B;
}

const POSES = {
  // both hands on the glass over its head, the brow against it
  plead: { hip: [0, 0, .13], chest: [.004, .235, .11], neck: [.0, .325, .095], head: [-.012, .385, .062], look: [-.1, -.35, -1], sl: [-.125, .295, .105], sr: [.125, .30, .105], el: [-.215, .40, .07], er: [.20, .425, .07], wl: [-.185, .545, .022], wr: [.215, .585, .022], hl: { dir: [-.12, 1, 0] }, hr: { dir: [.16, 1, 0] }, kl: [-.075, -.235, .10], kr: [.055, -.225, .085], al: [-.06, -.475, .135], ar: [.10, -.455, .15], rags: 1, trail: .2 },
  // one hand high, one low, the head fallen on the shoulder
  lean: { hip: [.02, 0, .12], chest: [-.012, .235, .10], neck: [-.03, .32, .09], head: [-.085, .365, .062], look: [-.5, -.4, -1], sl: [-.15, .285, .09], sr: [.095, .31, .10], el: [-.20, .13, .06], er: [.16, .47, .065], wl: [-.265, -.005, .022], wr: [.115, .615, .022], hl: { dir: [-.5, -.75, 0], side: -1 }, hr: { dir: [-.05, 1, 0] }, kl: [-.03, -.24, .12], kr: [.10, -.22, .06], al: [-.085, -.47, .14], ar: [.06, -.45, .12], rags: 1, trail: -.3, sway: -.5 },
  // on its knees, palms flat before its chest, bent
  kneel: { hip: [0, 0, .16], chest: [0, .215, .12], neck: [0, .295, .092], head: [.008, .335, .052], look: [0, -.8, -1], sl: [-.122, .262, .105], sr: [.122, .262, .105], el: [-.19, .125, .075], er: [.195, .135, .075], wl: [-.125, .255, .022], wr: [.13, .27, .022], hl: { dir: [-.15, 1, 0] }, hr: { dir: [.15, 1, 0] }, kl: [-.075, -.21, .06], kr: [.085, -.21, .06], al: [-.07, -.225, .27], ar: [.08, -.225, .27], fl: [0, -.01, .07], fr: [0, -.01, .07], rags: 1, crown: 1 },
  // it still climbs: one arm reaches up, a knee drawn high
  climb: { hip: [0, 0, .12], chest: [.03, .23, .10], neck: [.045, .315, .09], head: [.075, .37, .075], look: [.5, .7, -1], sl: [-.09, .30, .095], sr: [.155, .29, .10], el: [-.10, .455, .055], er: [.265, .20, .06], wl: [-.055, .605, .022], wr: [.30, .345, .022], hl: { dir: [.1, 1, 0] }, hr: { dir: [.25, 1, 0] }, kl: [-.15, -.09, .06], kr: [.045, -.24, .11], al: [-.12, -.31, .10], ar: [.02, -.48, .13], fl: [0, -.05, -.05], rags: 1, trail: -.2, sway: .7 },
  // given up: it hangs with its arms afloat, the head back
  drift: { hip: [0, 0, .20], chest: [-.02, .235, .20], neck: [-.03, .32, .20], head: [-.02, .385, .215], look: [.1, .8, -.6], sl: [-.145, .29, .20], sr: [.10, .30, .20], el: [-.28, .36, .19], er: [.225, .38, .20], wl: [-.36, .48, .17], wr: [.30, .51, .18], hl: { dir: [-.2, .8, 0], bend: -.4 }, hr: { dir: [.3, .8, 0], bend: -.4 }, kl: [-.06, -.235, .16], kr: [.055, -.24, .20], al: [-.045, -.465, .23], ar: [.085, -.475, .26], rags: 1, trail: .5, sway: .4 },
  // turned away, folded on itself
  bowed: { hip: [0, 0, .15], chest: [.06, .19, .14], neck: [.115, .255, .125], head: [.165, .265, .10], look: [.8, -.7, -.4], sl: [-.03, .265, .14], sr: [.145, .185, .15], el: [-.075, .105, .08], er: [.22, .05, .10], wl: [.03, -.005, .03], wr: [.155, -.075, .05], hl: { dir: [.4, -.8, 0], side: 1 }, hr: { dir: [-.5, -.7, 0], side: -1 }, kl: [.09, -.13, .06], kr: [.13, -.10, .14], al: [-.04, -.30, .11], ar: [.02, -.31, .18], rags: 1, trail: .1, sway: .8 }
};
function placed(h, name, x, y, { flip = false, turn = 0, z = 0, seed = 1, ...more } = {}) {
  const B = giant(h, { ...POSES[name], ...more }, seed), c = Math.cos(turn), s = Math.sin(turn), f = flip ? -1 : 1, F = p => { const a = p[0] * f; return [x + a * c - p[1] * s, y + a * s + p[1] * c, p[2] + z]; };
  const j = {}; for (const k in B.joints) j[k] = F(B.joints[k]); B.map(F); B.joints = j; for (const q of B.pits) q[0] = F(q[0]); return B;
}
// A whale: ribs of flesh along a bent back, flukes, fins, the long jaw.
function whale(L, x, y, turn, flip, z = 30) {
  const B = new Body(L * .03), f = flip ? -1 : 1, bend = t => Math.sin(t * 2.4 - .3) * .07 * L, R = [.030, .062, .083, .092, .090, .078, .058, .038, .022, .013], at = t => [(t - .45) * L, bend(t), 0];
  for (let i = 0; i < 9; i++) B.limb(at(i / 9), at((i + 1) / 9), R[i] * L, R[i + 1] * L);
  const jaw = at(0); B.limb(add(jaw, [-.02 * L, -.012 * L, 0]), add(at(.25), [0, -.05 * L, 0]), .02 * L, .05 * L);
  const tail = at(1); for (const s of [-1, 1]) { B.limb(tail, add(tail, [.055 * L, .015 * L + s * .05 * L, s * .02 * L]), .013 * L, .016 * L); B.limb(add(tail, [.055 * L, .015 * L + s * .05 * L, 0]), add(tail, [.10 * L, .015 * L + s * .105 * L, 0]), .015 * L, .004 * L); }
  for (const s of [0, 1]) { const o = add(at(.27 + s * .03), [0, -.06 * L, s ? .06 * L : -.05 * L]), e = add(o, [.09 * L, -.085 * L, 0]); B.limb(o, e, .022 * L, .017 * L); B.limb(e, add(e, [.06 * L, -.035 * L, 0]), .017 * L, .005 * L); }
  B.limb(add(at(.70), [0, .045 * L, 0]), add(at(.745), [0, .075 * L, 0]), .012 * L, .004 * L);
  const c = Math.cos(turn), s = Math.sin(turn); return B.map(p => { const a = p[0] * f; return [x + a * c - p[1] * s, y + a * s + p[1] * c, z + p[2]]; });
}
// A hull going down, its ribs and bare leaning masts: poles only, nothing across them.
function hull(L, x, y, turn, flip, { masts = 3, funnel = false, z = 34 } = {}) {
  const B = new Body(L * .012), f = flip ? -1 : 1, n = 16, keel = t => -.115 * L * Math.pow(Math.sin(clamp(t * .93 + .05) * Math.PI), .55), deck = t => .035 * L * (Math.pow(Math.abs(t - .45) * 2, 2)) + (t > .83 ? .03 * L : 0), wide = t => .055 * L * Math.pow(Math.sin(clamp(t * .9 + .08) * Math.PI), .5);
  for (let i = 0; i <= n; i++) { const t = i / n, X = (t - .5) * L, k = keel(t), d = deck(t); B.limb([X, k * .75, 0], [X, d - .015 * L, 0], .024 * L, .026 * L); if (i < n) { const u = (i + 1) / n; B.limb([X, k * .93, 0], [(u - .5) * L, keel(u) * .93, 0], .013 * L, .013 * L); for (const s of [0, .35, .7]) B.limb([X, lerp(d, k, s), -wide(t) * (1 - s * .6)], [(u - .5) * L, lerp(deck(u), keel(u), s), -wide(u) * (1 - s * .6)], .022 * L, .022 * L); B.bone([X, d + .014 * L, 0], [(u - .5) * L, deck(u) + .014 * L, 0], .004 * L); } }
  B.limb([-.5 * L, deck(0), 0], [-.63 * L, deck(0) + .06 * L, 0], .010 * L, .004 * L);
  for (let i = 0; i < masts; i++) { const t = [.24, .5, .74][i], a = [-.05, .03, .10][i], l = [.34, .42, .25][i] * L, b = [(t - .5) * L, deck(t), 0]; B.bone(b, add(b, [Math.sin(a) * l, Math.cos(a) * l, 0]), .0085 * L, .0035 * L); }
  if (funnel) { B.bone([.02 * L, 0, 0], [.03 * L, .15 * L, 0], .026 * L, .024 * L); B.limb([-.08 * L, .02 * L, 0], [.12 * L, .02 * L, 0], .03 * L); B.limb([-.05 * L, .055 * L, 0], [.0 * L, .055 * L, 0], .02 * L); }
  const c = Math.cos(turn), s = Math.sin(turn); return B.map(p => { const a = p[0] * f; return [x + a * c - p[1] * s, y + a * s + p[1] * c, z + p[2]]; });
}

/* ---------------------------------------------------------------- looking at them */
// Every body is drawn on its own (nearest wins): hide, light, depth in the layer. The picture repeats sideways.
function look(bodies, wide, soft) {
  const hide = new Float32Array(W * H), light = new Float32Array(W * H), zed = new Float32Array(W * H).fill(1e9), px = wide / W, py = HIGH / H;
  for (const B of bodies) {
    const all = [...B.flesh, ...B.hard], F = Float64Array.from(B.flesh.flat()), G = Float64Array.from(B.hard.flat()), k = B.soft; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const q of all) { const r = Math.max(q[6], q[7]) + k; x0 = Math.min(x0, q[0] - r, q[3] - r); x1 = Math.max(x1, q[0] + r, q[3] + r); y0 = Math.min(y0, q[1] - r, q[4] - r); y1 = Math.max(y1, q[1] + r, q[4] + r); z0 = Math.min(z0, q[2] - r, q[5] - r); z1 = Math.max(z1, q[2] + r, q[5] + r); }
    // (only the limbs near a column of pixels are asked there)
    const near = (S, x, y, m) => { const l = []; for (let o = 0; o < S.length; o += 8) { const r = Math.max(S[o + 6], S[o + 7]) + m; if (x > Math.min(S[o], S[o + 3]) - r && x < Math.max(S[o], S[o + 3]) + r && y > Math.min(S[o + 1], S[o + 4]) - r && y < Math.max(S[o + 1], S[o + 4]) + r) l.push(o); } return l; };
    const one = (S, o, x, y, z) => { const ax = S[o], ay = S[o + 1], az = S[o + 2], bx = S[o + 3] - ax, by = S[o + 4] - ay, bz = S[o + 5] - az, t = clamp(((x - ax) * bx + (y - ay) * by + (z - az) * bz) / (bx * bx + by * by + bz * bz + 1e-9)); return Math.hypot(x - ax - bx * t, y - ay - by * t, z - az - bz * t) - (S[o + 6] + (S[o + 7] - S[o + 6]) * t); };
    const X0 = Math.floor(x0 / px), X1 = Math.ceil(x1 / px), Y0 = Math.max(0, Math.floor(y0 / py)), Y1 = Math.min(H - 1, Math.ceil(y1 / py)), T = 8;
    for (let ty = Y0; ty <= Y1; ty += T) for (let tx = X0; tx <= X1; tx += T) {
      const mx = (tx + T / 2) * px, my = (ty + T / 2) * py, m = T * .75 * Math.max(px, py) + k, lf = near(F, mx, my, m), lg = near(G, mx, my, m); if (!lf.length && !lg.length) continue;
      const field = (x, y, z) => { let s = 0, d = 1e9; if (lf.length) { for (const o of lf) s += Math.exp(-one(F, o, x, y, z) / k * 3); d = s > 0 ? -Math.log(s) * k / 3 : 1e3; } for (const o of lg) { const q = one(G, o, x, y, z); if (q < d) d = q; } return d; };
      for (let Y = ty; Y < Math.min(ty + T, Y1 + 1); Y++) for (let X = tx; X < tx + T; X++) {
        const x = (X + .5) * px, y = (Y + .5) * py; let z = z0, d = 0, least = 1e9; for (let i = 0; i < 48 && z < z1; i++) { d = field(x, y, z); if (d < least) least = d; if (d < .04) break; z += Math.max(d * .9, .05); }
        const c = 1 - smooth(0, soft, least); if (c <= 0) continue; const i = (H - 1 - Y) * W + ((X % W) + W) % W; if (z > zed[i] && c < 1) { hide[i] = Math.max(hide[i], c); continue; } if (z > zed[i]) continue;
        const e = .12, nx = field(x + e, y, z) - field(x - e, y, z), ny = field(x, y + e, z) - field(x, y - e, z), nz = field(x, y, z + e) - field(x, y, z - e), l = Math.hypot(nx, ny, nz) || 1;
        const rim = Math.pow(clamp(ny / l * .75 + nz / l * .55 + .22), 1.6), press = clamp(-nz / l) * Math.exp(-Math.max(0, z - .8) / 2.6);
        if (d < .3) { zed[i] = z; let v = clamp(rim * .75 * Math.exp(-z / 60) + press * .85); for (const [c0, a, b] of B.pits || []) v *= smooth(.55, 1.25, Math.hypot((x - c0[0]) / a, (y - c0[1]) / b)); light[i] = v; } hide[i] = Math.max(hide[i], c * (.45 + .55 * Math.exp(-z / 40)));
      }
    }
  }
  return { hide, light };
}
const t0 = Date.now(), NEAR = LEN(40), DEEP = LEN(52); function LEN(n) { return 35573.09649148734 / n; }
// The near frieze: x 0 is the middle of the gate. Two giants stand on either hand of it, and from their wrists the chain goes on.
const G = [
  placed(74, 'plead', 47, 40, { seed: 3, crown: 1 }), placed(66, 'climb', 118, 37, { seed: 5, flip: true }), placed(58, 'bowed', 176, 34, { seed: 7 }), placed(70, 'lean', 246, 40, { seed: 11, flip: true }),
  placed(62, 'drift', 330, 58, { seed: 13, turn: -.35 }), placed(76, 'kneel', 415, 26, { seed: 17 }), placed(60, 'plead', 498, 36, { seed: 19, flip: true }), placed(64, 'drift', 574, 60, { seed: 23, flip: true, turn: 2.6 }),
  placed(72, 'lean', 652, 41, { seed: 29 }), placed(60, 'climb', 722, 38, { seed: 31 }), placed(66, 'kneel', 783, 23, { seed: 37, crown: 0 }), placed(76, 'plead', NEAR - 50, 41, { seed: 41, flip: true })
];
const C = []; for (let i = 0; i < G.length - 1; i++) { const a = G[i].joints, b = G[i + 1].joints, r = a.wl[0] > a.wr[0] ? a.wl : a.wr, l = b.wl[0] < b.wr[0] ? b.wl : b.wr; C.push(chain(add(r, [1, -2, 3]), add(l, [-1, -2, 3]), 9 + (i * 7 % 5) * 3)); if (i % 3 === 0) C.push(chain(add(a.neck, [0, 0, 4]), add(b.neck, [0, 0, 5]), 26 + i, 4.6)); }
for (const i of [1, 3, 5, 8, 11]) { const a = G[i].joints.al; C.push(chain(add(a, [0, 0, 2]), [a[0] + 14, -6, 6], -2, 4.4)); }
const A = look([...C, ...G], NEAR, .55); console.log('giants', Date.now() - t0, 'ms');
const D = look([whale(150, 120, 74, .16, false), hull(120, 285, 52, -.42, false, { masts: 3 }), whale(96, 395, 96, -.12, true, 26), hull(135, 520, 40, .22, true, { masts: 1, funnel: true }), whale(70, 625, 82, .35, false, 24), whale(52, 40, 34, -.2, true, 22)], DEEP, 1.6); console.log('hulls and whales', Date.now() - t0, 'ms');
const rgb = Buffer.alloc(W * H * 3); for (let i = 0; i < W * H; i++) { rgb[i * 3] = clamp(A.hide[i]) * 255; rgb[i * 3 + 1] = clamp(A.light[i]) * 255; rgb[i * 3 + 2] = clamp(D.hide[i]) * 255; }
const src = await sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).blur(.6).png().toBuffer();
for (const w of [4096, 2048]) { const f = path.join(OUT, `d-${w}.webp`); await sharp(src).resize(w, w / 8, { kernel: 'lanczos3' }).webp({ quality: 84, effort: 5, smartSubsample: true }).toFile(f); console.log(f, fs.statSync(f).size / 1024 | 0, 'KB'); }
if (process.env.SHEET) { const part = (c, n) => sharp(src).extractChannel(c).toBuffer().then(b => sharp(b).resize(4096, 512).toFile(path.join(process.env.SHEET, n + '.png'))); await part(0, 'hide'); await part(1, 'light'); await part(2, 'far'); }
