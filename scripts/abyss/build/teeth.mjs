// The Hollow: the Field of Teeth. Molars like huts, fangs like obelisks, half-buried jaws, and what people made of them:
// headstones, tombs, a molar hollowed out to pray in.   usage: node scripts/abyss/build/teeth.mjs [part ...]
//
// What makes a thing a tooth from sixty metres: a crown that bulges and then draws in to a neck, a hard line there where the
// enamel ends in a lip, ivory above it and tea-brown root below, cusps with dark clefts between. So every tooth here is a
// field made of those (crown, neck, root), painted by asking the field how deep a point lies: enamel is skin, and wherever
// it has chipped off, the yellow dentine shows by itself. Fine cracks are slivers laid on the finest level alone.
import fs from 'node:fs';
import path from 'node:path';
import { Shape, box, lathe, tube, extrude, put, warp, split, normals, boxUV, compact, carve, S, TILE, rng, noise, fbm, clamp, lerp, smooth, flame, build } from '../kit.mjs';
const { THREE, BVH, MeshoptSimplifier, REPO, sharp } = await import('../../plain/tools.mjs');

const { PI, sin, cos, abs, hypot, max, min, atan2, sqrt } = Math, TAU = PI * 2;

/* ---------------------------------------------------------------- colour: asked for as the eye sees it, divided by the surface's own */
const lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, rgb = (r, g, b) => [lin(r / 255), lin(g / 255), lin(b / 255)];
const mix = (a, b, k) => { k = clamp(k); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
const MEAN = { wax: [.7, .56, .33], hide: [.26, .15, .095], flesh: [.18, .05, .032], flow: [.11, .105, .095] };
for (const name of ['bone', 'stone', 'iron', 'wax', 'hide', 'flesh', 'flow']) for (const realm of ['abyss', 'plain']) {
  const f = path.join(REPO, 'public/textures', realm, name, 'c-512.webp'); if (!fs.existsSync(f)) continue;
  const d = await sharp(f).resize(64, 64, { fit: 'fill' }).removeAlpha().raw().toBuffer(), s = [0, 0, 0]; d.forEach((v, k) => s[k % 3] += lin(v / 255)); MEAN[name] = s.map(v => v / (d.length / 3)); break;
}
const paint = (layer, fn) => (...a) => { const c = typeof fn === 'function' ? fn(...a) : fn; return [0, 1, 2].map(k => min(2, c[k] / MEAN[layer][k])); };
const IVORY = rgb(226, 212, 180), CREAM = rgb(206, 180, 134), PEARL = rgb(204, 210, 204), AMBER = rgb(168, 126, 76), TEA = rgb(112, 78, 48), BROWN = rgb(70, 49, 34), ROOT = rgb(152, 138, 114), BARK = rgb(104, 82, 60), UMBER = rgb(62, 50, 40), DENTINE = rgb(190, 148, 88), PULP = rgb(46, 36, 28), DAMP = rgb(50, 43, 36), CLAY = rgb(150, 143, 128), CLAY_DARK = rgb(84, 78, 68), IRON = rgb(46, 44, 43), RUST = rgb(96, 62, 42), GUM = rgb(88, 66, 58), GUM_DRY = rgb(134, 114, 94), GUM_DARK = rgb(42, 32, 30), WAX = rgb(226, 206, 160);
const iron = (seed = 1) => paint('iron', (x, y, z) => mix(IRON, RUST, smooth(-.2, .5, fbm(x * 2.3, y * 2.3, z * 2.3, seed))));

/* ---------------------------------------------------------------- three levels from one fine shape */
// All surfaces compete for the triangles together: form, normals and paint alike. The texture is laid on anew afterwards.
function lighter(s, count, { error = .05, n = .3, c = .3, hard = 52 } = {}) {
  const p = [], at = [], idx = [], range = [];
  for (const [layer, g] of s.groups) { const b = p.length / 3, m = g.p.length / 3; for (const v of g.p) p.push(Math.round(v * 2e4) / 2e4 + 0); for (let v = 0; v < m; v++) at.push(g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2], g.c[v * 4], g.c[v * 4 + 1], g.c[v * 4 + 2]); for (const v of g.i) idx.push(v + b); range.push([layer, g, b, b + m]); }
  const [r] = s.triangles <= count ? [idx] : MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(idx), Float32Array.from(p), 3, Float32Array.from(at), 6, [n, n, n, c, c, c], null, count * 3, error, ['Prune', 'Permissive']);
  const o = new Shape();
  for (const [layer, g, a, b] of range) {
    const i = []; for (let k = 0; k < r.length; k += 3) if (r[k] >= a && r[k] < b) i.push(r[k] - a, r[k + 1] - a, r[k + 2] - a);
    if (!i.length) continue; const m = boxUV(normals(compact({ ...g, i }), hard)); m.uv = m.uv.map(v => v / TILE[layer]); o.groups.set(layer, m);
  }
  return o;
}
// extra(shape, level): what is not to be thinned (cracks, chains, candles) and brings levels of its own.
const levels = (fine, counts, extra) => counts.map((c, l) => { const s = lighter(fine, c, l === 2 ? { error: .3, n: .12, c: .1 } : l ? { error: .1 } : {}); if (extra) extra(s, l); return s; });
// Moves and stretches a finished shape so that it fills its row's size exactly, foot on the ground.
function fit(s, size) {
  const b = s.bounds, k = size.map((v, j) => v / b.size[j]), m = [(b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2];
  for (const g of s.groups.values()) for (let v = 0; v < g.p.length; v++) g.p[v] = (g.p[v] - m[v % 3]) * k[v % 3];
  if (k.some(v => v < .9 || v > 1.12)) console.log('  stretched', k.map(v => v.toFixed(2)).join(' '));
  s.moved = p => p.map((v, j) => (v - m[j]) * k[j]); s.k = k; return s;
}
// Darkens whatever colour is there: fn(x, y, z, nx, ny, nz) -> a factor or [r, g, b].
function stain(s, fn, layer) { for (const [name, g] of s.groups) if (!layer || name === layer) for (let v = 0; v < g.p.length / 3; v++) { const k = fn(g.p[v * 3], g.p[v * 3 + 1], g.p[v * 3 + 2], g.n[v * 3], g.n[v * 3 + 1], g.n[v * 3 + 2]); for (let j = 0; j < 3; j++) g.c[v * 4 + j] *= typeof k === 'number' ? k : k[j]; } return s; }

/* ---------------------------------------------------------------- teeth: fields */
const smax = (a, b, k) => { const h = clamp(.5 + .5 * (a - b) / k); return lerp(b, a, h) + k * h * (1 - h); }, smin = (a, b, k) => -smax(-a, -b, k);
const sup = (x, z, n) => (abs(x) ** n + abs(z) ** n) ** (1 / n);
// Colour of a tooth at a point. t: { whole (the field before anything broke off), neck(x, z), top, H, cleft(x, y, z) 0..1, k (its size),
// inner(x, y, z, colour, depth): what is carved into it }
function toothPaint(t, { seed = 1, old = .5, foot = 1 } = {}) {
  const q = 1 / t.k;
  return paint('bone', (x, y, z, nx, ny, nz) => {
    const deep = -t.whole(x, y, z), k = (y - t.neck(x, z)) / t.H, blot = fbm(x * .9 * q, y * .7 * q, z * .9 * q, seed), run = noise(x * 3.3 * q, y * .3 * q, z * 3.3 * q, seed + 3), fine = noise(x * 12 * q, y * .8 * q, z * 12 * q, seed + 4);
    let c;
    if (deep > .035 * t.k) {                         // broken: a white rim of enamel, then dentine in rings like a tree's
      const rim = k > 0 ? smooth(.17 * t.k, .12 * t.k, deep) : 0, ring = .5 + .5 * sin(deep * 46 * q + blot * 5);
      c = mix(mix(DENTINE, AMBER, .3 + .45 * ring), IVORY, rim); c = mix(c, TEA, .5 * smooth(.1, .6, blot) + .35 * smooth(.25, .6, fine));
      if (t.inner) c = t.inner(x, y, z, c, deep);
    } else if (k > 0) {
      const band = .5 + .5 * sin(k * 58 + blot * 7), craze = 1 - abs(noise(x * 5.4 * q, y * 1.5 * q, z * 5.4 * q, seed + 9));   // growth lines; a web of hair cracks that took up the damp
      c = mix(CREAM, IVORY, smooth(.12, .6, k + blot * .3)); c = mix(c, PEARL, .6 * smooth(.72, 1, k + blot * .1)); c = mix(c, CREAM, .3 * band * (1 - k * .6));
      c = mix(c, AMBER, (.3 + old * .8) * smooth(-.05, .6, run + .4 * blot) * (1.1 - .7 * k));
      c = mix(c, TEA, old * .8 * smooth(.2, .7, fine + .3 * run) * (1.05 - .7 * k)); c = mix(c, TEA, (.25 + .5 * old) * smooth(.88, .99, craze));
      c = mix(c, AMBER, .85 * smooth(.32 + .12 * run, .02, k)); c = mix(c, BROWN, .92 * smooth(.1 + .09 * fine, .0, k));   // the line at the neck
      if (t.cleft) c = mix(c, BROWN, .95 * t.cleft(x, y, z));
      c = mix(c, BROWN, old * .75 * smooth(.42, .7, blot));   // rot
    } else {
      c = mix(ROOT, BARK, .25 + .9 * run + .4 * blot); c = mix(c, UMBER, .8 * smooth(.1, .6, fine) + .35 * smooth(-.35, -1.1, k)); c = mix(c, UMBER, .75 * smooth(-.06, 0, k));
    }
    return mix(c, DAMP, .8 * smooth(foot, 0, y + foot * .35 * noise(x * 2.4, y, z * 2.4, seed + 7)));
  });
}
// A tooth with cusps. a, b: half its width and depth where it is fullest; neck, top: heights; cusps [x, z, height];
// roots [x, z at the neck, x, y, z at the end, radius there and here]; grooves [angle, depth] run down the crown's sides.
function molar({ a, b, neck, top, cusps, roots = [], grooves = [], slope = .62, n = 2.7, worn = 1e9, tip = [0, 0], seed = 1, chips = [], stub = .5, k = a / 1.5 }) {
  const H = top - neck, m = min(a, b), lip = .05 * k, wave = (x, z) => neck + .13 * H * (clamp((x / a) ** 2) - clamp((z / b) ** 2)) + .03 * k * noise(x * 3 / k, 0, z * 3 / k, seed + 2);
  const roof = (x, z) => { let u = -9, v = -9; for (const c of cusps) { const h = c[2] - slope * sqrt((x - c[0]) ** 2 + (z - c[1]) ** 2 + .025 * k * k); if (h > u) { v = u; u = h; } else if (h > v) v = h; } return [u, u - v]; };
  const full = t => .8 + .2 * smooth(-.05, .42, t) - .15 * smooth(.5, 1.05, t), flat = (x, z) => worn + tip[0] * x + tip[1] * z;
  const limbs = roots.map(r => S.limb([r[0], neck - stub * .3 * k, r[1]], [r[2], r[3], r[4]], r[6] ?? .42 * k, r[5]));
  const whole = (x, y, z) => {
    const t = (y - neck) / H, ang = atan2(x / a, z / b); let w = full(clamp(t, -1, 1.2)); for (const g of grooves) { let d = abs(ang - g[0]); if (d > PI) d = TAU - d; w *= 1 - g[1] * Math.exp(-((d / .17) ** 2)) * smooth(-.1, .65, t); }
    const lump = .035 * k * fbm(x * 1.1 / k, y * 1.1 / k, z * 1.1 / k, seed, 2), side = (sup(x / (a * w), z / (b * w), n) - 1) * m * w * .9;
    let d = smax(side, (y - roof(x, z)[0]) * .84, .2 * k); if (worn < 1e8) d = smax(d, y - flat(x, z), .05 * k); d = max(d + lump, wave(x, z) - y);
    const ridge = .045 * k * noise(x * 3 / k, y * .4 / k, z * 3 / k, seed + 6);
    let r = smax((sup(x / a, z / b, 2.3) - .8 * full(0) / .8 + lip / m) * m, abs(y - (neck - stub * .1 * k)) - stub * .55 * k, .3 * k); for (const l of limbs) r = smin(r, l(x, y, z), .5 * k);
    return min(d, r + ridge);
  };
  const cuts = chips.map((c, i) => (x, y, z) => c(x, y, z) + .05 * k * noise(x * 5 / k, y * 5 / k, z * 5 / k, seed + 20 + i));
  const cleft = (x, y, z) => { const [u, g] = roof(x, z); return y < flat(x, z) - .03 * k ? smooth(.15 * k, .02 * k, g) * smooth(.7 * k, .1 * k, u - y) * smooth(top + .02 * k, top - .22 * k, y) : 0; };
  return { whole, field: cuts.length ? S.cut(whole, ...cuts) : whole, neck: wave, top, H, k, cleft, a, b };
}
// A tooth with one point, bent: at(y) is its middle there. R: its radius at the neck, wide: how much deeper than broad it is.
function fang({ H, R, neck, bend = [0, 0], pow = 1.8, wide = 1.12, foot = .9, seed = 1, chips = [], k = R / .55, flute = .03, blunt = .72 }) {
  const at = y => { const u = clamp(y / H, 0, 1.05) ** pow; return [bend[0] * u, bend[1] * u]; }, wave = (x, z) => neck + .1 * k * sin(atan2(x, z) * 2 + .6) + .05 * k * noise(x * 4 / k, 1, z * 4 / k, seed + 2);
  const rad = y => y > neck ? R * max(0, 1 - (y - neck) / (H - neck)) ** blunt * (1 + .07 * sin(PI * clamp((y - neck) / (H - neck) * 1.6))) : R * lerp(foot, .93, clamp(y / neck)) * (1 + .05 * sin(PI * y / neck));
  const whole = (x, y, z) => {
    const [cx, cz] = at(y), px = x - cx, pz = (z - cz) / wide, l = hypot(px, pz), g = atan2(px, pz), r = rad(y), t = (y - neck) / (H - neck);
    const cut = 1 - flute * (.5 + .5 * cos(g * 9 + seed)) * smooth(.85, .0, abs(t)) + .05 * cos(g * 2);
    let d = (l - r * cut) * .86 + .02 * k * fbm(x * 1.3 / k, y * .7 / k, z * 1.3 / k, seed, 2); if (y < wave(x, z)) d += .05 * k + .035 * k * noise(x * 3.4 / k, y * .4 / k, z * 3.4 / k, seed + 6); return max(d, y - H);
  };
  const cuts = chips.map((c, i) => (x, y, z) => c(x, y, z) + .05 * k * noise(x * 5 / k, y * 5 / k, z * 5 / k, seed + 20 + i));
  return { whole, field: cuts.length ? S.cut(whole, ...cuts) : whole, neck: wave, top: H, H: H - neck, k, at, rad, wide };
}
// A shovel of a tooth: broad, thin at its edge, hollowed behind. a: half its breadth, b: half its depth at the neck.
function incisor({ a, b, neck, top, foot = .7, seed = 1, chips = [], k = a / .5, edge = .16, lean = 0 }) {
  const H = top - neck, wave = (x, z) => neck + .16 * H * ((x / a) ** 2 - .35) * (z > 0 ? 1 : .8) + .02 * k * noise(x * 5 / k, 0, z * 5 / k, seed);
  const whole = (x, y, z) => {
    const t = (y - neck) / H; z -= lean * clamp(t, 0, 1) ** 2;
    const A = t > 0 ? a * (.72 + .28 * smooth(0, .75, t) - .05 * smooth(.85, 1, t)) : a * lerp(foot, .7, clamp(y / neck)), B = t > 0 ? b * lerp(1, edge, smooth(-.05, 1.02, t) * .55 + clamp(t) * .45) : b * lerp(.8, .97, clamp(y / neck));
    const hollow = z < 0 ? .3 * b * smooth(.15, .6, t) * smooth(.8, .2, abs(x / A)) * (1 - t * .5) : 0, ribs = .02 * k * cos(x / a * PI * 2.6) * smooth(.3, .9, t);
    let d = (sup(x / A, (z - (z > 0 ? ribs : 0)) / max(.02, B - hollow), 2.4) - 1) * min(A, B) * .8;
    if (t > .4) d = smax(d, y - top + .07 * H * (x / a) ** 2 + .015 * k * cos(x / a * PI * 3), .05 * k);
    d += .012 * k * fbm(x * 1.4 / k, y / k, z * 1.4 / k, seed, 2); if (y < wave(x, z)) d += .035 * k + .025 * k * noise(x * 5 / k, y * .5 / k, z * 5 / k, seed + 6); return max(d, y - top);
  };
  const cuts = chips.map((c, i) => (x, y, z) => c(x, y, z) + .04 * k * noise(x * 6 / k, y * 6 / k, z * 6 / k, seed + 20 + i));
  return { whole, field: cuts.length ? S.cut(whole, ...cuts) : whole, neck: wave, top, H, k };
}
const solid = (t, lo, hi, cell, look = {}) => new Shape().add(carve(t.field, lo, hi, cell, 0, { floor: true }), 'bone', { tint: toothPaint(t, look) });

/* ---------------------------------------------------------------- what is laid on by hand */
// Cracks: dark slivers a finger wide that follow the surface. Each: [angle, from height, to height, width]; `mid(y)`: the axis there.
function cracks(s, list, seed = 1, mid = () => [0, 0], step = .17) {
  const g = s.groups.get('bone'), G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setIndex([...g.i]);
  const bvh = new BVH.MeshBVH(G), ray = new THREE.Ray(), R = rng(seed * 77 + 5), tint = paint('bone', mix(BROWN, [.01, .008, .007], .25)), out = [];
  const hit = (ang, y) => { const [x, z] = mid(y); ray.origin.set(x + sin(ang) * 30, y, z + cos(ang) * 30); ray.direction.set(-sin(ang), 0, -cos(ang)); const h = bvh.raycastFirst(ray, THREE.DoubleSide); return h && h.point.distanceTo(ray.origin) < 30 ? h : null; };
  const run = (ang, y0, y1, w, fork) => {
    const n = max(3, Math.ceil(abs(y1 - y0) / step)); let a = ang, last = null, drift = 0; const m = { p: [], n: [], uv: [], i: [] };
    for (let k = 0; k <= n; k++) {
      const y = lerp(y0, y1, k / n), wide = w * sin(PI * clamp(.12 + .88 * (1 - k / n))) ** .8 + .003, h = hit(a, y); if (!h) break;
      const [cx, cz] = mid(y), far = max(.05, hypot(h.point.x - cx, h.point.z - cz)), e = wide / far / 2, l = hit(a - e, y), r = hit(a + e, y); if (!l || !r) break;
      const nn = h.face.normal, b = m.p.length / 3; for (const q of [l, r]) { m.p.push(q.point.x + nn.x * .009, q.point.y + nn.y * .009, q.point.z + nn.z * .009); m.n.push(nn.x, nn.y, nn.z); m.uv.push(q.point.x, q.point.y); }
      if (last !== null) m.i.push(...(y1 > y0 ? [last, last + 1, b, last + 1, b + 1, b] : [last, b, last + 1, last + 1, b, b + 1])); last = b;
      drift = drift * .6 + (R() - .5) * .8; if (fork && k > 1 && k < n - 1 && R() < .3) run(a, y, y + (y1 - y0) * (.15 + R() * .25) + (R() - .5) * .2, w * .6, false);
      a += (drift + (R() - .5) * .9) * step / far;
    }
    if (m.i.length) out.push(m);
  };
  for (const c of list) run(c[0], c[1], c[2], (c[3] || .03) * .56, true);
  for (const m of out) s.add(m, 'bone', { tint });
  return s;
}
// Marks cut into a front (+z), worn shallow: lines [[x, y], ...] thrown onto the surface.
function scratch(s, list, w) {
  const g = s.groups.get('bone'), G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(g.p, 3)); G.setIndex([...g.i]);
  const bvh = new BVH.MeshBVH(G), ray = new THREE.Ray(), m = { p: [], n: [], uv: [], i: [] }; ray.direction.set(0, 0, -1);
  for (const l of list) l.forEach((p, k) => {
    const a = l[max(0, k - 1)], b = l[min(l.length - 1, k + 1)], d = hypot(b[0] - a[0], b[1] - a[1]) || 1, e = w * (.7 + .5 * noise(p[0] * 9, p[1] * 9, 1, 3)) * (k && k < l.length - 1 ? .5 : .3), nx = -(b[1] - a[1]) / d * e, ny = (b[0] - a[0]) / d * e, o = m.p.length / 3;
    for (const q of [1, -1]) { ray.origin.set(p[0] + nx * q, p[1] + ny * q, 9); const h = bvh.raycastFirst(ray, THREE.FrontSide); m.p.push(ray.origin.x, ray.origin.y, (h ? h.point.z : 0) + .006); m.n.push(0, 0, 1); m.uv.push(ray.origin.x, ray.origin.y); }
    if (k) m.i.push(o - 2, o - 1, o, o - 1, o + 1, o);
  });
  return s.add(m, 'bone', { tint: paint('bone', mix(BROWN, TEA, .45)) });
}
// A chain down from a point: links turned by turns. Its second level has squarer links, its third is one rod.
function chain(s, x, y0, z, y1, l, { link = .26, r = .026, seed = 1 } = {}) {
  const tint = iron(seed), n = Math.round((y0 - y1) / (link * .72));
  if (l === 2) return s.add(tube([[x, y0, z, r * 1.8], [x, y1, z, r * 1.8]], 3, { cap: false }), 'iron', { tint });
  for (let k = 0; k < n; k++) {
    const y = y0 - (k + .5) * (y0 - y1) / n, a = k * PI / 2 + .3, w = link * .3, h = link * .5, pts = (l ? [[0, 1], [1, 0], [0, -1], [-1, 0], [0, 1]] : [[-.5, .92], [.5, .92], [1, .4], [1, -.4], [.5, -.92], [-.5, -.92], [-1, -.4], [-1, .4], [-.5, .92]]).map(([u, v]) => [x + u * w * cos(a), y + v * h, z + u * w * sin(a), r]);
    s.add(tube(pts, l ? 3 : 4, { cap: false }), 'iron', { tint });
  }
  return s;
}
function candle(s, x, y, z, h, r, l, f = .08) { s.add(lathe(l === 2 ? [[r, 0], [r, h]] : [[r * 1.25, 0], [r, h * .3], [r * .95, h], [0, h * .97]], [7, 5, 3][l], { hard: 60 }), 'wax', { at: [x, y, z], tint: paint('wax', (a, b) => mix(TEA, WAX, .5 + smooth(0, h, b - y))), glow: (a, b) => .1 * smooth(h * .4, h, b - y) }); return flame(s, x, y + h + .005, z, f * (l === 2 ? 1.35 : 1), { lod: l }); }

/* ---------------------------------------------------------------- the teeth everything is made of */
const SQUARE = (a, b, top, low = 0) => [[-a * .5, -b * .48, top - low], [a * .52, -b * .5, top], [a * .5, b * .5, top - low * 1.4], [-a * .54, b * .46, top - low * .3]];
const M = {
  // the crown as wide as a hut, on three stout roots
  molar_a: () => molar({ a: 1.56, b: 1.44, neck: 1.35, top: 3.7, cusps: [...SQUARE(1.56, 1.44, 4.02, .16), [0, 1.0, 3.75]], grooves: [[.05, .1], [PI, .13], [PI / 2, .06], [-PI / 2, .07]], roots: [[-.8, .5, -1.02, -.4, .72, .3, .52], [.82, .55, 1.04, -.4, .74, .3, .52], [0, -.6, 0, -.4, -1.0, .36, .58]], stub: .34, seed: 11, chips: [S.ellipsoid([.62, .4, .55], [1.3, 3.55, .95])] }),
  // long and worn flat, standing on two legs one sees between
  molar_b: () => molar({ a: 1.45, b: 1.22, neck: 2.35, top: 4.7, worn: 4.72, tip: [.07, .05], cusps: [...SQUARE(1.45, 1.22, 5.05, .08), [0, 0, 4.75]], grooves: [[.25, .08], [PI - .2, .1], [-.55, .05]], roots: [[-.72, 0, -1.02, -.5, .1, .3, .62], [.74, 0, .98, -.5, -.12, .28, .6]], stub: .3, n: 2.9, seed: 23, chips: [S.ellipsoid([.4, .7, .5], [-1.35, 4.7, .5])] }),
  premolar: () => molar({ a: .8, b: .84, neck: 1.05, top: 2.8, cusps: [[0, .4, 3.12], [0, -.42, 2.98]], slope: .72, grooves: [[PI / 2, .1], [-PI / 2, .1]], roots: [[0, .1, .04, -.4, .1, .46, .6]], stub: .4, n: 2.3, k: .8, seed: 31 })
};
const once = new Map(), kept = (name, make) => { if (!once.has(name)) once.set(name, make()); return once.get(name); };
// The rows' teeth, a metre high or so and light already: joined by the dozen into jaws, stockades and crowds.
const unit = {
  incisor: () => kept('u-i', () => lighter(solid(incisor({ a: .27, b: .2, neck: .42, top: 1, seed: 3 }), [-.35, 0, -.3], [.35, 1.05, .3], .024, { old: .75, foot: .12, seed: 3 }), 420)),
  chipped: () => kept('u-c', () => lighter(solid(incisor({ a: .26, b: .2, neck: .4, top: .96, seed: 7, chips: [S.box([.2, .16, .4], [.2, 1, 0])] }), [-.35, 0, -.3], [.35, 1.05, .3], .024, { old: .85, foot: .12, seed: 7 }), 420)),
  canine: () => kept('u-f', () => lighter(solid(fang({ H: 1.15, R: .2, neck: .4, bend: [0, .1], seed: 5, blunt: .66 }), [-.32, 0, -.3], [.32, 1.2, .42], .026, { old: .8, foot: .12, seed: 5 }), 380)),
  premolar: () => kept('u-p', () => lighter(solid(molar({ a: .26, b: .28, neck: .4, top: .9, cusps: [[0, .13, 1.0], [0, -.14, .95]], slope: .72, grooves: [[PI / 2, .1], [-PI / 2, .1]], roots: [[0, 0, 0, -.2, 0, .17, .2]], stub: .5, n: 2.3, k: .26, seed: 9 }), [-.36, 0, -.36], [.36, 1.02, .36], .026, { old: .8, foot: .12, seed: 9 }), 420)),
  molar: () => kept('u-m', () => lighter(solid(molar({ a: .42, b: .37, neck: .38, top: .86, cusps: SQUARE(.42, .37, .97, .04), grooves: [[.1, .12], [PI, .13]], roots: [[-.2, 0, -.26, -.2, 0, .1, .15], [.2, 0, .26, -.2, 0, .1, .15]], stub: .55, k: .28, seed: 13 }), [-.5, 0, -.46], [.5, 1, .46], .03, { old: .9, foot: .12, seed: 13 }), 520))
};
// Sets a tooth: its foot at `at`, `s` metres for each of its own, turned and leaning; tone: how dark it has gone.
const plant = (s, kind, at, k, yaw = 0, tx = 0, tz = 0, tone = 1) => s.join(unit[kind](), { at, scale: k, rot: [tx, yaw, tz], tint: [tone, tone * .985, tone * .95] });

/* ---------------------------------------------------------------- jaws and gums */
const sign = v => v < 0 ? -1 : 1;
const jawPaint = seed => paint('bone', (x, y, z, nx, ny) => { const a = fbm(x * .6, y * .6, z * .6, seed), b = noise(x * 2.6, y * 2.6, z * 2.6, seed + 1); let c = mix(rgb(176, 160, 130), ROOT, .5 + .9 * a); c = mix(c, BROWN, .75 * smooth(.05, .6, b + .5 * a) + .25 * smooth(.2, -.6, ny)); return mix(c, DAMP, .75 * smooth(.9, 0, y + .3 * b)); });
// Where a jaw's line [[x, z, top, half width], ...] is, `u` of the way along: its middle, height, and the yaw that looks outward.
function along(path, u) { const f = clamp(u) * (path.length - 1), i = min(path.length - 2, Math.floor(f)), t = f - i, a = path[i], b = path[i + 1]; return { x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), top: lerp(a[2], b[2], t), yaw: atan2(b[1] - a[1], -(b[0] - a[0])) }; }
// The bone the teeth sit in: a wall along that line, swollen over every root, its rim gone ragged; `more`: what else grows from it.
function jaw(path, lo, hi, more, broken) {
  let run = 0; const L = path.map((p, k) => run += k ? hypot(p[0] - path[k - 1][0], p[1] - path[k - 1][1]) : 0);
  const f = (x, y, z) => {
    let d = 1e9, s = 0, top = 0, w = 0; for (let k = 1; k < path.length; k++) { const a = path[k - 1], b = path[k], ux = b[0] - a[0], uz = b[1] - a[1], t = clamp(((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)), e = hypot(x - a[0] - ux * t, z - a[1] - uz * t); if (e < d) { d = e; s = L[k - 1] + (L[k] - L[k - 1]) * t; top = lerp(a[2], b[2], t); w = lerp(a[3], b[3], t); } }
    const swell = .07 * cos(s * 4.6), e = d - w * (1 + .12 * smooth(.9, .2, y / top)) - swell; let v = smax(e, y - top - .08 * cos(s * 4.6 + 2) - .06 * noise(x * 3, 0, z * 3, 2), .3); if (more) v = smin(v, more(x, y, z), .4); v += .06 * noise(x * 1.7, y * 1.7, z * 1.7, 12); return broken ? max(v, -broken(x, y, z)) : v;
  };
  return new Shape().add(carve(f, lo, hi, .115, 0, { floor: true }), 'bone', { tint: jawPaint(12) });
}
// Dried gum about the foot of a row, `len` metres of it round x.
function gums(s, len, w, seed, x0 = 0) { return s.add(carve((x, y, z) => { const u = (x - x0) / len * 2, h = .5 * sqrt(max(.01, 1 - u * u)) * (1 + .5 * noise(x * 1.8, 1, 1, seed)); return (hypot(y / max(.05, h), z / (w * .72)) - 1) * min(h, w) * .7 + .05 * noise(x * 5, y * 3, z * 3, seed + 1); }, [x0 - len / 2 - .2, 0, -w], [x0 + len / 2 + .2, .95, w], .075, 0, { floor: true }), 'hide', { tint: paint('hide', (x, y, z) => mix(mix(GUM, GUM_DRY, .4 + noise(x * 2, y * 3, z * 2, seed)), GUM_DARK, .7 * smooth(.35, 0, y))) }); }
// What lies below the ground is dropped, what crosses it ends there.
function footed(s) {
  for (const g of s.groups.values()) { const i = []; for (let k = 0; k < g.i.length; k += 3) if (max(g.p[g.i[k] * 3 + 1], g.p[g.i[k + 1] * 3 + 1], g.p[g.i[k + 2] * 3 + 1]) > 0) i.push(g.i[k], g.i[k + 1], g.i[k + 2]); const m = compact({ ...g, i }); for (let v = 1; v < m.p.length; v += 3) m.p[v] = max(0, m.p[v]); Object.assign(g, m); }
  return s;
}
// Joined teeth cut off at the ground, dirtied at the foot, shaded and brought to their row's size.
function rooted(s, size) {
  stain(footed(s), (x, y, z) => { const k = .62 * smooth(.9, 0, y + .3 * noise(x * 2, y * 2, z * 2, 7)); return [1 - k, 1 - k * 1.05, 1 - k * 1.12]; }, 'bone'); return fit(s.shade({ reach: 2.2 }), size);
}
// A flake of clay from its corners (seen from above, anticlockwise from the west), hollow in the middle: its rim stands `curl` up.
function flake(s, c, y0, curl, l, seed, rise) {
  const R = rng(seed * 91 + 7), mid = [0, 1].map(k => c.reduce((a, p) => a + p[k], 0) / c.length), pts = [];
  c.forEach((p, i) => { const q = c[(i + 1) % c.length]; pts.push(p); if (!l) pts.push([(p[0] + q[0]) / 2 + (R() - .5) * .14, (p[1] + q[1]) / 2 + (R() - .5) * .14]); });
  const rim = pts.map(p => { const x = lerp(mid[0], p[0], .93), z = lerp(mid[1], p[1], .93); return [x, y0 + (rise ? rise(p) : curl * (.55 + R() * .7)), z]; }), n = rim.length, m = { p: [], n: [], uv: [], i: [] }, at = p => { m.p.push(...p); m.n.push(0, 1, 0); m.uv.push(p[0], p[2]); return m.p.length / 3 - 1; };
  const low = rise ? rim.reduce((a, p) => a + p[1], 0) / n - .02 : y0, o = at([mid[0], low, mid[1]]), top = rim.map(at); for (let i = 0; i < n; i++) m.i.push(o, top[i], top[(i + 1) % n]);
  if (l < 2) { const under = rim.map(p => at([lerp(mid[0], p[0], .9), max(0, p[1] - (rise ? .2 : .09)), lerp(mid[1], p[2], .9)])); for (let i = 0; i < n; i++) { const j = (i + 1) % n; m.i.push(top[i], under[i], top[j], top[j], under[i], under[j]); } }
  return s.add(boxUV(normals(m, 32)), 'stone', { tint: paint('stone', (x, y, z, nx, ny) => { const c = mix(CLAY, CLAY_DARK, .3 + .7 * noise(x * 1.7 + seed, y, z * 1.7, 5)); return ny < .35 ? mix(c, CLAY, .5) : mix(c, CLAY, .3 + .5 * smooth(.02, .2, y)); }) });
}

const parts = {
  /* -------------------------------------------------------------- single teeth */
  tooth_small() { const t = molar({ a: .33, b: .29, neck: .3, top: .84, cusps: SQUARE(.33, .29, .97, .05), grooves: [[.1, .12], [PI, .12]], roots: [[-.15, 0, -.2, -.1, .02, .09, .13], [.16, 0, .2, -.1, 0, .09, .13]], stub: .4, k: .24, seed: 17 }); return levels(fit(solid(t, [-.42, 0, -.38], [.42, 1.02, .38], .024, { old: .6, foot: .16, seed: 17 }).shade({ reach: .7 }), [.7, .9, .6]), [420, 120, 30]); },
  molar_a() { const t = M.molar_a(); return levels(fit(solid(t, [-1.9, 0, -1.8], [1.9, 3.9, 1.8], .055, { old: .5, foot: .9, seed: 11 }).shade(), [3.2, 3.6, 3]), [1400, 380, 100], (s, l) => l || cracks(s, [[.5, 3.0, 1.4, .035], [-.7, 1.5, 2.6, .028], [2.4, 3.1, 1.6, .035], [3.7, 1.5, 2.8, .03], [-1.5, 2.9, 1.5, .03], [1.35, 1.5, 2.3, .026]], 11)); },
  molar_b() { const t = M.molar_b(); return levels(fit(solid(t, [-1.8, 0, -1.6], [1.8, 4.95, 1.6], .058, { old: .7, foot: 1.1, seed: 23 }).shade(), [3, 4.7, 2.6]), [1400, 380, 104], (s, l) => l || cracks(s, [[.2, 4.5, 2.6, .045], [-.8, 2.5, 3.6, .03], [1.9, 4.4, 2.7, .035], [3.3, 2.5, 4.1, .04], [-2, 4.2, 2.9, .03]], 23)); },
  premolar() { const t = M.premolar(); return levels(fit(solid(t, [-1.1, 0, -1.15], [1.1, 3.1, 1.15], .046, { old: .45, foot: .8, seed: 31 }).shade(), [1.6, 2.9, 1.7]), [1100, 280, 64], (s, l) => l || cracks(s, [[.4, 2.6, 1.2, .03], [-1.9, 1.2, 2.2, .025], [2.8, 2.5, 1.3, .03]], 31)); },
  fang_a() { const t = fang({ H: 6, R: .82, neck: 1.6, bend: [.12, .7], pow: 2.1, wide: 1.06, seed: 41, flute: .07, blunt: .62, chips: [S.ellipsoid([.4, .5, .3], [.72, 2.6, .5])] }); return levels(fit(solid(t, [-1, 0, -1], [1, 6.1, 1.6], .06, { old: .5, foot: 1, seed: 41 }).shade(), [1.6, 6, 1.6]), [950, 260, 60], (s, l) => l || cracks(s, [[.3, 1.6, 4.4, .035], [-1, 1.6, 3.4, .03], [2.2, 1.6, 4.0, .035], [3.6, 1.7, 3.0, .03]], 41, y => [0, .66 * (y / 6) ** 2.1])); },
  // hooked, so far over that people hang a light from its point
  fang_b() {
    const t = fang({ H: 7, R: .76, neck: 1.7, bend: [.15, 2.3], pow: 2.5, wide: 1.15, seed: 47, flute: .07, blunt: .56 }), fine = fit(solid(t, [-1, 0, -1.1], [1, 7.1, 3], .064, { old: .8, foot: 1.1, seed: 47 }).shade(), [1.5, 7, 3.2]), Y = 6.15, c = t.at(Y), m = fine.moved([c[0], Y, c[1]]), r = t.rad(Y) * fine.k[0];
    return levels(fine, [1200, 300, 64], (s, l) => {
      s.add(lathe([[r * .98, -.1], [r * 1.16, -.08], [r * 1.16, .08], [r * .98, .1]], [10, 6, 4][l], { hard: 40, squash: 1.25 }), 'iron', { at: m, rot: [.62, 0, 0], tint: iron(4) });
      chain(s, m[0], m[1] - r * .9, m[2] + .1, 3.3, l, { link: .24, r: .024, seed: 4 });
      if (!l) cracks(s, [[.4, 1.8, 4.2, .035], [2.4, 1.8, 3.8, .035], [-1.2, 1.8, 3.4, .03]], 47, y => { const q = fine.moved([...t.at(y), 0]); return [t.at(y)[0], fine.moved([0, y, t.at(y)[1]])[2]]; });
    });
  },
  // as high as a house of four floors, collared and chained by somebody who feared it might grow
  fang_great() {
    const t = fang({ H: 12.4, R: 1.5, neck: 2.9, bend: [.35, 1.9], pow: 2.2, wide: 1.06, seed: 53, flute: .08, blunt: .6, k: 2, chips: [S.ellipsoid([.5, 1.0, .5], [1.6, 4.3, .5]), S.ellipsoid([.7, .5, .7], [.2, 12.5, 2.6])] });
    const fine = solid(t, [-1.9, 0, -2], [2, 12.6, 3.4], .11, { old: .75, foot: 1.6, seed: 53 }), Y = 5.6, c = t.at(Y);
    stain(fine, (x, y, z) => { const k = smooth(3.4, 5.5, y) * (y < 5.75 ? 1 : 0) * smooth(-.2, .5, noise(x * 5, y * .3, z * 5, 3)); return [1 - .5 * k, 1 - .66 * k, 1 - .78 * k]; });   // the collar's rust runs down it
    fit(fine.shade({ reach: 3 }), [3, 12.4, 4]); const m = fine.moved([c[0], Y, c[1]]), r = t.rad(Y) * fine.k[0] * .985, oval = 1.04 * fine.k[2] / fine.k[0], front = m[2] + r * oval + .14;
    return levels(fine, [1900, 460, 90], (s, l) => {
      const seg = [18, 10, 6][l], T = iron(7);
      for (const [y, h] of l === 2 ? [[-.2, .55]] : [[-.22, .2], [.12, .2]]) s.add(lathe([[r * .97, y], [r + .09, y + .02], [r + .09, y + h], [r * .97, y + h + .02]], seg, { hard: 40, squash: oval }), 'iron', { at: m, rot: [.13, 0, 0], tint: T });
      if (!l) for (let k = 0; k < 11; k++) { const a = k / 11 * TAU + .28; s.add(box(.12, .5, .06, .02), 'iron', { at: [m[0] + sin(a) * (r + .1), m[1] - .22, m[2] + cos(a) * (r + .1) * oval], rot: [0, a, 0], tint: T }); }
      if (l < 2) s.add(tube(Array.from({ length: 9 }, (_, k) => { const a = k / 8 * TAU; return [m[0] + sin(a) * .2, m[1] - .1 + cos(a) * .2, front, .04]; }), l ? 3 : 5, { cap: false }), 'iron', { tint: T });
      chain(s, m[0], m[1] - .3, front, 2.6, l, { link: .4, r: .042, seed: 7 }); if (l < 2) chain(s, m[0] - r - .16, m[1] - .2, m[2] - .4, 3.9, l, { link: .4, r: .042, seed: 8 });
      if (!l) cracks(s, [[.5, 3.2, 5.2, .06], [.2, 6.1, 9.4, .06], [2.2, 3.2, 8.2, .06], [-1.1, 6, 9.2, .05], [3.6, 3.3, 7, .06], [-1.5, 3.2, 5, .05]], 53, y => [0, fine.moved([0, y, t.at(y)[1]])[2]], .3);
    });
  },
  // roots uppermost: a molar thrown on its crown, its claws in the air
  root_claws() {
    const R = rng(5), claws = [[.5, .45, 0, 1], [-.62, .4, 1, .92], [-.45, -.5, 2, 1.05], [.55, -.42, 3, .62]].map(([x, z, i, h]) => { const l = hypot(x, z), u = x / l, v = z / l, p = [[x, .5, z, .52], [x + u * .45, 1.35 * h, z + v * .4, .4], [x + u * .62, 2.2 * h, z + v * .55, .28], [x + u * .3 + R() * .1, 3.05 * h, z + v * .2, h < .7 ? .17 : .06]]; return S.blend(.16, ...p.slice(1).map((q, k) => S.limb(p[k].slice(0, 3), q.slice(0, 3), p[k][3], q[3]))); });
    const body = S.blend(.3, S.ellipsoid([1.15, .95, 1.05], [0, .25, 0]), ...claws), whole = (x, y, z) => body(x, y, z) + .05 * noise(x * 3, y * .6, z * 3, 6), t = { whole, field: S.cut(whole, S.box([.5, .4, .5], [1.1, 2.1, -.9])), neck: () => 4.4, H: 4, k: 1 };
    return levels(fit(solid(t, [-1.9, 0, -1.8], [1.9, 3.4, 1.8], .06, { old: .6, foot: .8, seed: 61 }).shade(), [3.2, 3.2, 2.8]), [1500, 380, 90]);
  },
  /* -------------------------------------------------------------- what people made of them */
  // A molar hollowed out to pray in: a carved arch, an eye above it, a step at the back where candles burn. The enamel is
  // thin enough there to let their light through.
  molar_hut() {
    const t = molar({ a: 2.42, b: 2.3, neck: .3, top: 4.8, cusps: [...SQUARE(2.42, 2.3, 5.55, .35), [0, 1.5, 4.9]], slope: .66, grooves: [[.3, .08], [PI, .12], [PI / 2, .07], [-PI / 2, .08]], roots: [[-1.4, 1.2, -1.75, -.8, 1.5, .6, .8], [1.4, 1.2, 1.75, -.8, 1.5, .6, .8], [0, -1.2, 0, -.8, -1.75, .7, .9]], stub: .5, n: 2.5, k: 1.5, seed: 71, chips: [S.ellipsoid([.9, .5, .8], [-1.9, 5.1, .9])] });
    const arch = (x, y, w, h) => y > h ? hypot(x, y - h) - w : abs(x) - w, room = S.blend(.4, S.ellipsoid([1.72, 2.1, 1.6], [0, 1.35, 0]), S.cylinder(1.6, -.4, 1.5)), eye = (x, y, z) => max(hypot(x, y - 3.42) - .3, .3 - z), side = (x, y, z) => max(hypot(z - .1, (y - 2) * .7) - .16, .4 - abs(x)), door = (x, y, z) => max(arch(x, y, .62, 1.55), -z);
    const frame = (x, y, z) => z < 0 ? 9 : max(min(abs(arch(x, y, .62, 1.55) - .2) - .13, abs(hypot(x, y - 3.42) - .44) - .11), t.whole(x, y, z) - .2, .3 - max(0, 2 - z) - y), old = t.field;
    t.field = S.cut((x, y, z) => min(old(x, y, z), frame(x, y, z)), room, door, eye, side);
    t.inner = (x, y, z, c) => room(x, y, z) < .12 ? mix(mix(CREAM, AMBER, .5 + .5 * noise(x * 2, y * 2, z * 2, 3)), BROWN, .5 * smooth(2.2, 3.3, y)) : c;
    const s = solid(t, [-2.75, 0, -2.65], [2.75, 5.5, 2.75], .082, { old: .6, foot: .9, seed: 71 }).shade({ reach: 2.4, dark: .34 });
    for (const [, g] of s.groups) for (let v = 0; v < g.p.length / 3; v++) {
      const x = g.p[v * 3], y = g.p[v * 3 + 1], z = g.p[v * 3 + 2], q = v * 4, far = hypot(x, y - 1.2, z + 1.1); let k = 0, a = 0;
      if (room(x, y, z) < .14) { k = .3 * Math.exp(-far / 1.7) + .02; a = .8; } else if (t.whole(x, y, z) > -.06 && y > 1) { k = .05 * Math.exp(-(((y - 2.3) / 1.15) ** 2)) * (.6 + .5 * noise(x * 1.5, y * 1.5, z * 1.5, 8)) * (g.n[v * 3 + 1] > .7 ? .3 : 1); a = min(1, k * 14); }
      g.c[q + 1] *= 1 - .3 * a; g.c[q + 2] *= 1 - .62 * a; g.c[q + 3] = max(0, k);
    }
    fit(s, [5, 5.7, 4.8]); const R = rng(9), row = Array.from({ length: 15 }, (_, i) => i < 9 ? [-.72 + i * .18 + (R() - .5) * .08, .52, -1.12 + (R() - .5) * .16, .1 + R() * .26] : [(i % 2 ? 1 : -1) * (.62 + R() * .5), .02, -.95 + R() * .7, .08 + R() * .2]);
    return levels(s, [3000, 860, 320], (o, l) => {
      if (l < 2) o.add(l ? box(2, .52, .6) : warp(split(box(2, .52, .6, .05), .5), (x, y, z) => [x, y + .03 * noise(x * 3, y, z * 3, 4), z + .03 * noise(x * 3, y * 3, z, 5)]), 'bone', { at: [0, 0, -1.18], tint: paint('bone', (x, y) => mix(AMBER, CREAM, .5 * smooth(.3, .55, y))), glow: (x, y) => y > .45 ? .1 : .03 });
      row.forEach(([x, y, z, h], i) => { if (l === 2 ? i % 4 === 0 : l ? i % 2 === 0 : true) candle(o, x, y, z, l === 2 ? h * 1.4 : h, .035 + .02 * (i % 3) / 2, l, .09); });
      if (!l) cracks(o, [[.75, 4.4, 2.6, .05], [-.62, 1.3, 2.9, .04], [2.3, 4.2, 2, .05], [3.6, 1.2, 3.4, .045], [-1.7, 4.2, 2.4, .045], [1.3, 1.1, 1.7, .04]], 71, undefined, .24);
    });
  },
  // A tooth cut to a tomb: in its niche somebody hooded, hands folded, worn until nobody can say who.
  tooth_tomb() {
    const t = molar({ a: 1.22, b: 1.02, neck: .95, top: 3.75, cusps: [[-.45, .1, 4.1], [.5, .1, 3.95], [0, -.5, 3.8]], slope: .66, grooves: [[PI / 2, .06], [-PI / 2, .07], [PI, .12]], roots: [[0, 0, 0, -.6, 0, .75, .85]], stub: .55, n: 2.9, k: .95, seed: 83, chips: [S.ellipsoid([.5, .35, .5], [1.0, 3.8, .3])] });
    const arch = (x, y, w, h) => y > h ? hypot(x, y - h) - w : abs(x) - w, old = t.field, niche = (x, y, z) => max(arch(x, y, .6, 2.1), .72 - y, .52 - z), Z = .66;
    const frame = (x, y, z) => z < 0 ? 9 : max(abs(arch(x, y, .6, 2.1) - .13) - .07, t.whole(x, y, z) - .08, .6 - y), lines = (x, y, z) => z < 0 || y < .2 || y > .66 || abs(x) > .62 ? 9 : max(abs(((y / .15) % 1) - .5) * .15 - .035 * (1 + .9 * noise(x * 9, y * 3, 2, 6)), -t.whole(x, y, z) - .045);
    t.field = (x, y, z) => max(min(old(x, y, z), frame(x, y, z)), -niche(x, y, z), -lines(x, y, z));
    t.inner = (x, y, z, c) => niche(x, y, z) < .06 ? mix(mix(CREAM, AMBER, .4 + .6 * fbm(x * 3, y * 2, z * 3, 5)), BROWN, .75 * smooth(.75, .55, z)) : c;
    // robe, shoulders, a hood sunk over what was a face, the arms folded into the sleeves
    const cowl = S.blend(.07, S.ellipsoid([.21, .25, .2], [0, 2.3, Z + .02]), S.limb([0, 2.44, Z - .02], [0, 2.5, Z - .06], .1, .05), S.ellipsoid([.4, .2, .19], [0, 2.02, Z - .02])), robe = S.blend(.12, S.limb([0, 1.95, Z - .06], [0, .75, Z - .1], .3, .43), cowl), arms = S.blend(.06, S.limb([-.4, 1.95, Z], [-.36, 1.55, Z + .1], .12, .12), S.limb([.4, 1.95, Z], [.36, 1.55, Z + .1], .12, .12), S.limb([-.36, 1.52, Z + .1], [0, 1.5, Z + .24], .13, .12), S.limb([.36, 1.52, Z + .1], [0, 1.5, Z + .24], .13, .12)), face = S.blend(.05, S.ellipsoid([.115, .16, .12], [0, 2.27, Z + .2]), S.ellipsoid([.08, .05, .1], [0, 1.47, Z + .4]));
    const who = (x, y, z) => { const d = robe(x, y, z) + (y < 1.6 ? .028 * cos(x * 30 + 2 * sin(y * 2.2)) * smooth(1.6, 1.1, y) : 0); return max(smin(d, arms(x, y, z), .04), -face(x, y, z)) + .016 * noise(x * 7, y * 5, z * 7, 4); };
    const s = solid(t, [-1.5, 0, -1.35], [1.5, 4, 1.4], .05, { old: .65, foot: .7, seed: 83 }), body = lighter(new Shape().add(carve(who, [-.62, .7, .4], [.62, 2.66, 1.3], .026), 'bone', { tint: paint('bone', (x, y, z) => { let c = mix(CREAM, AMBER, .35 + .8 * fbm(x * 4, y * 2, z * 4, 5)); c = mix(c, BROWN, .9 * smooth(.03, -.04, face(x, y, z)) + .3 * smooth(1.2, .72, y)); return mix(c, IVORY, .35 * smooth(.85, 1.0, z)); }) }), 1500);
    return levels(fit(lighter(s, 2600).join(body).shade({ reach: 1.2 }), [2.5, 3.9, 2.2]), [2450, 600, 110], (s, l) => l || cracks(s, [[1.0, 3.2, 1.3, .035], [-.95, 1.2, 2.6, .03], [2.6, 3, 1.4, .035], [-2.2, 1.2, 2.8, .03]], 83));
  },
  // Split from cusp to root, one half standing: enamel, dentine in rings, and the hollow of the nerve, where candles burn now.
  tooth_split() {
    const t = molar({ a: 1.7, b: 1.5, neck: 2.1, top: 4.5, cusps: SQUARE(1.7, 1.5, 4.95, .2), grooves: [[PI, .13], [PI / 2, .06], [-PI / 2, .06]], roots: [[-.85, 0, -1.15, -.5, -.1, .3, .62], [.85, 0, 1.12, -.5, 0, .3, .62]], stub: .32, seed: 97 });
    const nerve = S.blend(.16, S.ellipsoid([.62, .7, .55], [-.04, 2.72, 0]), S.limb([-.3, 3.1, 0], [-.62, 3.95, .05], .24, .04), S.limb([.05, 3.1, 0], [.16, 3.5, 0], .2, .05), S.limb([.34, 2.9, 0], [.9, 3.42, 0], .2, .05), S.limb([-.4, 2.4, 0], [-1.05, -.2, -.05], .2, .1), S.limb([.4, 2.4, 0], [1.02, -.2, 0], .2, .1)), rift = (x, y) => .1 + .16 * noise(x * 1.4, y * 1.1, 1, 9) + .07 * noise(x * 4, y * 4, 1, 10);
    t.inner = (x, y, z, c) => mix(c, mix(PULP, BROWN, .3), smooth(.09, .02, nerve(x, y, z)));
    const old = t.whole, half = (keep, look) => { t.field = (x, y, z) => max(old(x, y, z), keep(x, y, z), -nerve(x, y, z)); return look(); }, look = { old: .6, foot: .9, seed: 97 };
    const s = half((x, y, z) => z - rift(x, y), () => solid(t, [-2, 0, -1.8], [2, 4.9, .5], .055, look)), o = half((x, y, z) => max(rift(x, y) - z, 2.0 + .15 * noise(x * 3, z * 3, 1, 4) - y), () => solid(t, [-2, 1.7, -.3], [2, 4.9, 1.8], .055, { ...look, foot: .001 }));
    s.join(o, { at: [.35, .62, -1.2], rot: [PI / 2 - .1, .3, .16] }); fit(stain(footed(s), (x, y, z) => 1 - .5 * smooth(.6, 0, y + .2 * noise(x * 3, y * 3, z * 3, 5))).shade(), [3.8, 4.6, 5]); const m = s.moved([0, 2.2, 0]);
    return levels(s, [2300, 580, 130], (q, l) => { [[-.3, .2], [-.16, .32], [0, .22], [.14, .13], [.3, .26]].forEach(([x, h], i) => { if (l < 2 || i % 2) candle(q, m[0] + x, m[1] - .03 + abs(x) * .3, m[2] - .16 - .05 * (i % 2), h, .045, l, .1); }); });
  },
  // A tablet of baked clay with teeth pressed in: an eye of rings above, lines of them below, like writing nobody reads.
  tooth_tablet() {
    const R = rng(3), out = [], clay = paint('stone', (x, y, z) => mix(rgb(140, 136, 124), CLAY_DARK, .35 + .9 * fbm(x * 2.5, y * 2.5, z * 2.5, 4) + .6 * smooth(.5, 0, y))); for (let k = 0; k <= 10; k++) { const a = k / 10 * PI; out.push([cos(a) * .8, 1.42 + sin(a) * .8]); } out.push([-.84, 0], [.84, 0]);
    const set = []; for (const [r, n, h] of [[.25, 7, .15], [.44, 12, .16], [.62, 17, .17]]) for (let i = 0; i < n; i++) if (R() > .06) set.push([cos(i / n * TAU + r) * r, 1.42 + sin(i / n * TAU + r) * r, h, i / n * TAU + r - PI / 2]);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 11; i++) if (R() > .24) set.push([-.64 + i * .128 + (R() - .5) * .03, .62 - j * .145, .075 + R() * .025, (R() - .5) * .5]);
    return [0, 1, 2].map(l => {
      const s = new Shape(); s.add(warp(split(extrude(l === 2 ? out.filter((_, k) => !(k % 2) || k > 10) : out, .4, { bevel: l ? 0 : .05 }), l ? 9 : .5), (x, y, z) => [x + .03 * noise(x * 2, y * 2, z, 5), y - .06 * max(0, noise(x * 3, y * 3, 2, 7)) * smooth(1.6, 2.2, y), z + .035 * noise(x * 2.2, y * 2.2, z * 2, 6)], 40), 'stone', { tint: clay });
      const tooth = lathe(l ? [[.32, 0], [0, .3]] : [[.3, 0], [.36, .14], [.2, .3], [0, .24]], l ? 4 : 5, { hard: 70 });
      if (l < 2) for (const [x, y, h, a] of set) { const c = mix(IVORY, AMBER, R() * .8); s.add(tooth, 'bone', { at: [x, y, .19], rot: [PI / 2, 0, a], scale: [h * 1.5, h * 1.35, h * 1.9], tint: paint('bone', c) }); }
      else for (const r of [.62, .3]) s.add(lathe([[r - .1, .25], [r + .1, .26]], 8), 'bone', { at: [0, 1.42, 0], rot: [PI / 2, 0, 0], tint: paint('bone', mix(CREAM, CLAY, .4)) });
      if (l < 2) s.add(put(kept('u-eye', () => lighter(unit.molar(), 90)).groups.get('bone'), { at: [0, 1.42, 0], rot: [PI / 2, 0, .2], scale: .38 }), 'bone', {});
      return fit(s.shade({ reach: .4, rays: 24 }), [1.7, 2.3, .55]);
    });
  },
  // Headstones: an incisor with a ring cut in it, and one broken slantwise with a hole bored through.
  stone_incisor_a() {
    const t = incisor({ a: .52, b: .3, neck: .5, top: 1.95, seed: 101, k: .75, edge: .3 }), R = rng(8), coil = Array.from({ length: 27 }, (_, i) => { const a = i / 26 * TAU * 2.6, r = .025 + a * .0145; return [cos(a) * r + .01, 1.38 + sin(a) * r * 1.05]; }), lines = [];
    for (let j = 0; j < 4; j++) for (let x = -.26 + R() * .08; x < .2;) { const w = .07 + R() * .17, y = 1.0 - j * .085 + (R() - .5) * .02; if (R() < .78) lines.push([[x, y], [min(.27, x + w), y + (R() - .5) * .03]]); x += w + .05; }
    return levels(fit(solid(t, [-.65, 0, -.5], [.65, 2.05, .5], .026, { old: .7, foot: .45, seed: 101 }).shade({ reach: .8 }), [1.05, 1.95, .6]), [560, 150, 36], (s, l) => { if (l < 2) scratch(s, l ? [coil.filter((_, i) => i % 2 === 0)] : [coil, ...lines], .03); });
  },
  stone_incisor_b() {
    const t = incisor({ a: .5, b: .28, neck: .42, top: 1.8, seed: 107, k: .75, edge: .3, chips: [S.move(S.box([1.2, .5, 1]), [.5, 1.75, 0], 0, 0, -.62)] }), old = t.field; t.field = (x, y, z) => max(old(x, y, z), .11 - hypot(x + .1, y - .95));
    return levels(fit(solid(t, [-.65, 0, -.5], [.65, 1.85, .5], .026, { old: 1, foot: .4, seed: 107 }).shade({ reach: .8 }), [1, 1.6, .55]), [560, 140, 32]);
  },
  /* -------------------------------------------------------------- rows, crowds, jaws */
  // Front teeth shoulder to shoulder like a stockade; the second has a way through where one was knocked out.
  incisors_a() { const s = new Shape(), R = rng(21); [-2.6, -1.62, -.55, .5, 1.5, 2.55].forEach((x, i) => plant(s, i === 3 ? 'chipped' : i === 5 ? 'canine' : 'incisor', [x, -.35 - R() * .25, (i % 2 ? .17 : -.13)], [3.3, 3.8, 3.5, 3.6, 3.7, 3.2][i], (R() - .5) * .5, (R() - .5) * .16, (R() - .5) * .16, .82 + R() * .2)); gums(s, 6, 1.0, 7); return levels(rooted(s, [6.2, 3.5, 1.6]), [2100, 520, 120]); },
  incisors_b() { const s = new Shape(), R = rng(22); [[-3.25, 3.4, 'incisor'], [-2.1, 3.7, 'chipped'], [2.05, 3.8, 'incisor'], [3.25, 3.3, 'incisor']].forEach(([x, k, kind], i) => plant(s, kind, [x, -.4 - R() * .2, i % 2 ? .15 : -.1], k, (R() - .5) * .4, (R() - .5) * .14, -sign(x) * (.03 + R() * .08), .8 + R() * .2)); gums(s, 2.4, 1.0, 8, -2.7); gums(s, 2.4, 1.0, 9, 2.7); return levels(rooted(s, [8, 3.6, 1.6]), [2000, 500, 116]); },
  // Teeth of every kind crowding forward, as on the way to the Stair.
  tooth_crowd() { const s = new Shape(); [['molar', -1.55, -.5, 4.6, .3, .16, .06, .95], ['canine', .1, -.75, 4.7, .2, .2, -.03, .88], ['premolar', 1.5, -.35, 4.1, -.4, .14, -.1, 1], ['incisor', -.55, .72, 3.0, .15, .22, .08, .92], ['chipped', .75, .8, 2.4, -.3, .3, -.06, .78], ['canine', 2.35, .45, 2.9, .4, .26, -.12, .9]].forEach(([k, x, z, h, yaw, tx, tz, tone]) => plant(s, k, [x, -.55, z], h, yaw, tx, tz, tone)); return levels(rooted(s, [6.7, 4.7, 3.7]), [2100, 560, 150]); },
  // One side of a jaw, sunk to its gums. Inside is +z; the hinge rises at +x.
  jaw_side() {
    const path = Array.from({ length: 15 }, (_, k) => { const u = k / 14; return [-5.7 + u * 11, -.55 + 1.1 * (1 - u) ** 2.4, .72 + .5 * u, .55 + .3 * u]; }), hinge = S.blend(.35, S.limb([4.6, .9, -.55], [5.2, 2.7, -.7], 1.0, .95), S.limb([5.7, .9, -.55], [5.75, 2.7, -.7], .8, .7), S.limb([4.8, 2.6, -.7], [4.3, 3.7, -.7], .6, .34), S.limb([4.3, 3.7, -.7], [4.45, 4.4, -.7], .32, .1), S.limb([5.8, 2.5, -.7], [6.15, 3.2, -.78], .5, .4));
    const s = jaw(path, [-6.4, 0, -1.9], [6.8, 4.7, 1.4], (x, y, z) => hinge(x, y, z) + max(0, abs(z + .65) - .22) * 1.1), R = rng(33);
    [['canine', .02, 2.5], ['incisor', .115, 2.2], ['premolar', .215, 2.7], ['premolar', .325, 2.9], ['molar', .45, 2.9], ['molar', .6, 3.2], ['molar', .755, 3.0]].forEach(([k, u, h]) => { const q = along(path, u); plant(s, k, [q.x, q.top - .47 * h, q.z], h, q.yaw + PI + (R() - .5) * .25, -.06 - R() * .1, (R() - .5) * .14, .8 + R() * .2); });
    return levels(rooted(s, [12.4, 4.5, 2.8]), [3600, 900, 300]);
  },
  // The whole lower jaw of something, open toward +z: one walks in along the teeth. Its chin is broken through.
  jaw_arc() {
    const path = Array.from({ length: 31 }, (_, k) => { const u = k / 30 * 2 - 1, a = clamp(u / .62, -1, 1) * PI / 2, r = max(0, abs(u) - .62) / .38; return [5.1 * sin(a) + sign(u) * r * .55, -5.2 * cos(a) * .92 + r * 5.6, .95 + .55 * abs(u), .62 + .22 * abs(u)]; });
    const ramus = sx => S.blend(.35, S.limb([sx * 5.55, .9, 4.7], [sx * 5.75, 3, 5.3], 1.05, 1.0), S.limb([sx * 5.65, .9, 5.8], [sx * 5.8, 3, 6.0], .85, .75), S.limb([sx * 5.75, 2.9, 4.9], [sx * 5.7, 4.1, 4.4], .66, .36), S.limb([sx * 5.7, 4.1, 4.4], [sx * 5.65, 4.85, 4.6], .34, .1), S.limb([sx * 5.8, 2.8, 6.0], [sx * 5.7, 3.55, 6.45], .52, .42)), l = ramus(-1), r = ramus(1), flat = (x, y, z) => min(l(x, y, z), r(x, y, z)) + max(0, abs(abs(x) - 5.7) - .24) * 1.1;
    const s = jaw(path, [-6.8, 0, -5.9], [6.8, 5.1, 7.1], flat, (x, y, z) => S.box([1.35, 3, 2], [2.5, 1, -4.6])(x, y, z) + .3 * noise(x * 1.6, y * 1.6, z * 1.6, 5)), R = rng(35);
    [[-.03, 'incisor', 2.3], [-.135, 'incisor', 2.35], [-.25, 'canine', 2.9], [-.36, 'premolar', 2.8], [-.47, 'premolar', 2.9], [-.6, 'molar', 3], [-.735, 'molar', 3.2], [.36, 'canine', 2.8], [.47, 'premolar', 2.8], [.6, 'molar', 3.1], [.735, 'molar', 3.0]].forEach(([u, k, h]) => { const q = along(path, (u + 1) / 2); plant(s, k, [q.x, q.top - .47 * h, q.z], h, q.yaw + (R() - .5) * .3, -.05 - R() * .1, (R() - .5) * .16, .8 + R() * .2); });
    return levels(rooted(s, [13, 4.9, 12.6]), [5400, 1300, 420]);
  },
  // A jaw set on its hinges by those who came later: a gate six metres wide, its teeth all pointing in.
  jaw_gate() {
    const pts = [[4.05, -.4, .62], [4.3, 1.6, .56], [4.2, 3.4, .6], [3.55, 5.2, .62], [2.35, 6.7, .58], [0, 7.6, .5]], bow = x => { const p = pts.map(([a, b, r]) => [x * a, b, 0, r]); return S.blend(.25, ...p.slice(1).map((q, k) => S.limb(p[k].slice(0, 3), q.slice(0, 3), p[k][3], q[3]))); }, l = bow(-1), r = bow(1), whole = (x, y, z) => { const d = smin(l(x, y, z * .8), r(x, y, z * .8), .1); return d + .1 * noise(x * 1.2, y * 1.2, z * 1.6, 3) + .03 * noise(x * 5, y * 5, z * 5, 4) + (abs(x) < .12 ? .14 : 0); };
    const s = new Shape(); s.add(carve(whole, [-5.2, 0, -1.1], [5.2, 8.3, 1.1], .1, 0, { floor: true }), 'bone', { tint: jawPaint(9) }); const R = rng(37);
    const C = new THREE.CatmullRomCurve3(pts.map(([a, b, w]) => new THREE.Vector3(a, b, w)));
    for (const m of [-1, 1]) for (let i = 0; i < 9; i++) for (const row of i % 2 ? [0, 1] : [0]) {
      const u = .29 + (i + row * .5) * .078, p = C.getPoint(u), d = C.getTangent(u), nx = -d.y, ny = d.x, L = hypot(nx, ny), a = nx / L, b = ny / L, k = (row ? 1.25 : 1.95 + .45 * sin(i * 1.1 + 1)) * (.9 + R() * .2); if (R() < .1) continue;
      plant(s, row || i % 3 ? 'canine' : 'incisor', [m * (p.x + a * (.35 - .3 * k)), p.y + b * (.35 - .3 * k), row ? -.34 : .16], k, 0, .12, atan2(-m * a, b), .85 + R() * .2);
    }
    return levels(rooted(s, [9.8, 8.1, 2]), [4600, 1150, 250], (o, l) => chain(o, 0, 7.3, 0, 5.7, l, { link: .3, r: .03, seed: 5 }));
  },
  // What is left of the gums: a leathery ridge with empty sockets and the stumps nobody pulled.
  gum_ridge() {
    const body = (x, y, z) => { const u = x / 3.5, h = 1.05 * sqrt(max(.02, 1 - u * u)) * (1 + .2 * noise(x * .9, 1, 1, 4)), w = 1.1 * sqrt(max(.02, 1 - u * u * u * u)) * (1 + .16 * noise(x * .8, 3, 1, 5)); return (hypot(y / h, (z - .2 * sin(x * .8)) / w) - 1) * min(h, w) * .8 + .05 * noise(x * 1.4, y * 4, z * 4, 6) + .05 * abs(noise(x * 5, y * 1.5, z * 1.5, 8)); };
    const holes = [[-2.1, .42], [.25, .5], [1.3, .4]].map(([x, r]) => S.ellipsoid([r, .7, r * .9], [x, 1.05, .2 * sin(x * .8)])), f = S.carve(.12, body, ...holes), s = new Shape();
    s.add(carve(f, [-3.8, 0, -1.5], [3.8, 1.7, 1.6], .065, 0, { floor: true }), 'hide', { tint: paint('hide', (x, y, z, nx, ny) => { const hole = holes.reduce((d, h) => min(d, h(x, y, z)), 9); let c = mix(GUM, GUM_DRY, smooth(-.1, .6, noise(x * 1.7, y * 2, z * 1.7, 3) + .5 * ny)); c = mix(c, GUM_DARK, .9 * smooth(.12, -.02, hole) + .5 * smooth(.5, 0, y)); return mix(c, IVORY, .22 * smooth(.25, .1, hole) * smooth(-.02, .08, hole)); }) });
    plant(s, 'chipped', [-1.05, -.05, -.12], 1.65, .2, .1, .12, .8); plant(s, 'premolar', [2.25, -.1, .2], 1.5, .5, -.1, -.2, .74); plant(s, 'molar', [-2.95, -.25, .05], 1.2, .1, .1, .3, .7);
    return levels(rooted(s, [7.2, 1.55, 2.6]), [2200, 540, 120]);
  },
  /* -------------------------------------------------------------- on the ground */
  teeth_loose() { return [0, 1, 2].map(l => { const s = new Shape(), R = rng(51), kinds = ['molar', 'incisor', 'canine', 'premolar', 'chipped']; for (let i = 0; i < [13, 13, 7][l]; i++) { const k = kinds[i % 5], a = R() * TAU, r = sqrt(R()) * .8, h = .2 + R() * .2, q = [R() * TAU, R() * .7, R()]; s.join(kept('l' + l + k, () => lighter(unit[k](), [46, 16, 8][l], { error: .3 })), { at: [sin(a) * r, .06 + (i > 9 ? .06 : 0), cos(a) * r * .85], scale: h * (l === 2 ? 1.3 : 1), rot: [PI / 2 + (q[1] - .35) * .8, q[0], 0], tint: [1, .97, .92].map(v => v * (.75 + q[2] * .35)) }); } return fit(s.shade({ reach: .3, rays: 24 }), [1.7, .24, 1.5]); }); },
  // Flakes of dried clay, curling at their rims; and the same thrown up in a ring where a tooth came through.
  clay_plates() { return [0, 1, 2].map(l => { const s = new Shape(), N = 5, P = (i, j) => { const R = rng(i * 31 + j * 57 + 900); return [(i - N / 2 + (R() - .5) * .62) * .68, (j - N / 2 + (R() - .5) * .62) * .64]; }; for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const R = rng(i * 7 + j * 13 + 40); if (hypot(i - 2, j - 2) > 2.5 || R() < .1) continue; flake(s, [P(i, j), P(i, j + 1), P(i + 1, j + 1), P(i + 1, j)], .02, R() < .3 ? .16 + R() * .08 : .035 + R() * .05, l, i + j * 9); } return fit(s, [3.3, .24, 3.1]); }); },
  clay_heave() { return [0, 1, 2].map(l => { const s = new Shape(), R = rng(66), n = 9; for (let ring = 0; ring < (l === 2 ? 1 : 2); ring++) { const r0 = ring ? 1.95 : 1.32, r1 = ring ? 2.6 : 2.0, h0 = ring ? .2 : .56; for (let i = 0; i < n; i++) { const a = (i + ring * .5) / n * TAU, b = a + TAU / n * (.84 + R() * .12), q = (g, r) => [sin(g) * r * (1 + (R() - .5) * .12), cos(g) * r * (1 + (R() - .5) * .12)], up = h0 * (.45 + R() * .6); if (R() < .12) continue; flake(s, [q(a, r0), q(a, r1), q(b, r1), q(b, r0)], .03, 0, l, i + ring * 20, p => hypot(...p) < (r0 + r1) / 2 ? up : .02); } } return fit(s, [4.8, .5, 4.7]); }); }
};
await build(parts);
