// The Hollow: the Narthex, the first room of The Hollow Heart: its shell, its bronze door, the dead who died against it,
// the conductor with the key, and the front of the church as it stands in the rock on the other side.
//
//   node scripts/abyss/build/narthex.mjs [name ...]
//
// Bodies are the game's own creatures (public/models/creatures), posed by hand joint by joint, thinned and turned to
// stone, bronze or a dead man in his coat; masonry is laid stone by stone; the rest is carved from fields.
import path from 'node:path';
import { THREE, MeshoptSimplifier, io, sharp, REPO } from '../../plain/tools.mjs';
import { Shape, S, box, lathe, cylinder, tube, extrude, sheet, face, put, warp, split, normals, boxUV, carve, thin, compact, rng, noise, fbm, ridged, clamp, lerp, smooth, flame, build } from '../kit.mjs';

const { PI, sin, cos, hypot, abs, max, min, floor, round, sqrt, atan2, sign } = Math, DEG = PI / 180;
const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
const times = (a, b) => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];

/* ---------------------------------------------------------------- colour */
// Old limestone under a hill: pale where dry, green-black with damp at the foot, runs of lime down it, soot high up.
const LIME = [1.12, 1.08, .98], DAMP = [.34, .42, .4], SOOT = [.36, .34, .32], RUN = [1.45, 1.42, 1.3];
const old = (seed, { base = LIME, foot = .9, soot = 0, runs = .5, dark = 0 } = {}) => (x, y, z, nx, ny, nz) => {
  const n = fbm(x * .9, y * .9, z * .9, seed), m = fbm(x * 4, y * 3, z * 4, seed + 5, 2); let c = mul(base, 1 - dark + n * .3 + m * .16);
  c = mix3(c, DAMP, clamp(smooth(foot, 0, y + n * .8) * .75 + smooth(.15, .6, n) * .3));
  if (soot) c = mix3(c, SOOT, clamp(smooth(soot, soot + 4, y + n * 2) * .7));
  const r = smooth(.35, .75, noise(x * 3.1 + z * 3.1, y * .16, seed * 1.7, seed + 9)) * smooth(-.1, .3, n) * (1 - abs(ny)); if (runs) c = mix3(c, RUN, r * runs);
  return c;
};

/* ---------------------------------------------------------------- bodies */
const loaded = new Map(), HAND = { hand_l: 'fingers_l', hand_r: 'fingers_r' };
// A creature as it was modelled: its skin, its joints (where they are, whose child), and the colour of every corner.
async function creature(name) {
  if (loaded.has(name)) return loaded.get(name);
  const doc = await io().read(path.join(REPO, 'public/models/creatures', name + '.glb')), root = doc.getRoot(), pr = root.listNodes().find(n => n.getMesh() && n.getName() === name).getMesh().listPrimitives()[0], skin = root.listSkins()[0], ibm = skin.getInverseBindMatrices(), list = skin.listJoints(), e = [];
  const joints = list.map((j, k) => { ibm.getElement(k, e); return { name: j.getName(), up: list.findIndex(q => q.listChildren().includes(j)), at: new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(e).invert()) }; });
  const A = k => pr.getAttribute(k), all = (k, n) => { const a = A(k), o = new Float32Array(a.getCount() * n); for (let v = 0; v < a.getCount(); v++) { a.getElement(v, e); for (let q = 0; q < n; q++) o[v * n + q] = e[q]; } return o; };
  const tex = pr.getMaterial().getBaseColorTexture(), img = await sharp(Buffer.from(tex.getImage())).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const uv = all('TEXCOORD_0', 2), c = new Float32Array(uv.length / 2 * 3), W = img.info.width, H = img.info.height; for (let v = 0; v < uv.length / 2; v++) { const o = (min(H - 1, max(0, floor(uv[v * 2 + 1] * H))) * W + min(W - 1, max(0, floor(uv[v * 2] * W)))) * 3; for (let k = 0; k < 3; k++) c[v * 3 + k] = (img.data[o + k] / 255) ** 2.2; }
  const b = { name, joints, p: all('POSITION', 3), n: all('NORMAL', 3), j: all('JOINTS_0', 4), w: all('WEIGHTS_0', 4), c, i: Array.from(pr.getIndices().getArray()) };
  loaded.set(name, b); return b;
}
// The creature posed. pose: { joint: [x, y, z] } points that bone that way (the world's, he looks along +z);
// { joint: { turn: [x, y, z] } } turns it by degrees about the world's axes, on top of what its parent did; { twist } rolls it
// about itself. scale: metres of his 2. Joints not named follow. drop: joints whose flesh is left out; keep: only those stay.
// colour: with the creature's own colours.
async function man(name, pose = {}, { scale = .9, drop = [], keep = null, colour = false } = {}) {
  const B = await creature(name), J = B.joints, idx = n => J.findIndex(j => j.name === n), G = [], q = new THREE.Quaternion(), T = new THREE.Matrix4();
  const next = { pelvis: 'spine_01', spine_01: 'spine_02', spine_02: 'spine_03', spine_03: 'neck_01', neck_01: 'Head' }, tip = k => { const n = J[k].name, s = n.slice(-2), to = next[n] || { clavicle: 'upperarm', upperarm: 'lowerarm', lowerarm: 'hand', thigh: 'calf', calf: 'foot', foot: 'ball', lowerarmb: 'hand' }[n.slice(0, -2)] + s; let c = idx(n === 'lowerarm' + s && idx('lowerarmb' + s) > 0 ? 'lowerarmb' + s : HAND[n] && idx(HAND[n]) > 0 ? HAND[n] : to); return c >= 0 ? J[c].at.clone().sub(J[k].at) : J[k].up >= 0 ? J[k].at.clone().sub(J[J[k].up].at) : new THREE.Vector3(0, 1, 0); };
  J.forEach((j, k) => {
    const up = j.up >= 0 ? G[j.up] : new THREE.Matrix4(), at = j.at.clone().applyMatrix4(up), P = pose[j.name], g = up.clone();
    if (P) {
      const o = Array.isArray(P) ? { aim: P } : P, dir = tip(k).transformDirection(up);
      const by = r => { T.makeTranslation(at.x, at.y, at.z).multiply(new THREE.Matrix4().makeRotationFromQuaternion(r)).multiply(new THREE.Matrix4().makeTranslation(-at.x, -at.y, -at.z)); g.premultiply(T); };
      if (o.aim) by(q.setFromUnitVectors(dir, new THREE.Vector3(...o.aim).normalize()));
      if (o.turn) by(q.setFromEuler(new THREE.Euler(o.turn[0] * DEG, o.turn[1] * DEG, o.turn[2] * DEG, 'YXZ')));
      if (o.twist) by(q.setFromAxisAngle(o.aim ? new THREE.Vector3(...o.aim).normalize() : dir, o.twist * DEG));
    }
    G[k] = g;
  });
  const n = B.p.length / 3, m = { p: new Array(n * 3), n: new Array(n * 3), uv: new Array(n * 2).fill(0), c: new Array(n * 4), i: [] }, v = new THREE.Vector3(), a = new THREE.Vector3(), s = new THREE.Vector3(), out = new Set(drop.map(idx)), only = keep && new Set(keep.map(idx)), gone = new Uint8Array(n);
  for (let k = 0; k < n; k++) {
    a.set(0, 0, 0); s.set(0, 0, 0); let big = -1, bw = 0;
    for (let q2 = 0; q2 < 4; q2++) { const w = B.w[k * 4 + q2]; if (!w) continue; const M = G[B.j[k * 4 + q2]]; if (w > bw) { bw = w; big = B.j[k * 4 + q2]; } v.set(B.p[k * 3], B.p[k * 3 + 1], B.p[k * 3 + 2]).applyMatrix4(M); a.addScaledVector(v, w); v.set(B.n[k * 3], B.n[k * 3 + 1], B.n[k * 3 + 2]).transformDirection(M); s.addScaledVector(v, w); }
    if (out.has(big) || only && !only.has(big)) gone[k] = 1; s.normalize(); m.p[k * 3] = a.x * scale; m.p[k * 3 + 1] = a.y * scale; m.p[k * 3 + 2] = a.z * scale; m.n[k * 3] = s.x; m.n[k * 3 + 1] = s.y; m.n[k * 3 + 2] = s.z; m.c[k * 4] = B.c[k * 3]; m.c[k * 4 + 1] = B.c[k * 3 + 1]; m.c[k * 4 + 2] = B.c[k * 3 + 2]; m.c[k * 4 + 3] = 0;
  }
  for (let t = 0; t < B.i.length; t += 3) if (!(gone[B.i[t]] && gone[B.i[t + 1]] && gone[B.i[t + 2]])) m.i.push(B.i[t], B.i[t + 1], B.i[t + 2]);
  if (!colour) delete m.c;
  // (where a joint stands in the end, to put things into his hand)
  m.at = jn => J[idx(jn)].at.clone().applyMatrix4(G[idx(jn)]).multiplyScalar(scale).toArray();
  return m;
}
// Corners that lie together made one, so that the thinner sees a closed skin.
function weld(m, near = 2e3) {
  const at = new Map(), o = { p: [], n: [], uv: [], i: [], c: m.c ? [] : undefined };
  const id = v => { const k = round(m.p[v * 3] * near) + ',' + round(m.p[v * 3 + 1] * near) + ',' + round(m.p[v * 3 + 2] * near); let j = at.get(k); if (j === undefined) { at.set(k, j = o.p.length / 3); o.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); o.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); o.uv.push(0, 0); if (m.c) o.c.push(...m.c.slice(v * 4, v * 4 + 4)); } return j; };
  for (let t = 0; t < m.i.length; t += 3) { const a = id(m.i[t]), b = id(m.i[t + 1]), c = id(m.i[t + 2]); if (a !== b && b !== c && c !== a) o.i.push(a, b, c); }
  return o;
}
// About `count` triangles of it, whatever that costs in likeness (thin() stops where it would hurt).
function less(m, count, sharpness = .12) {
  m = weld(m); if (m.i.length / 3 <= count) return m;
  const p = Float32Array.from(m.p), n = Float32Array.from(m.n), go = (I, error, flags) => MeshoptSimplifier.simplifyWithAttributes(I, p, 3, n, 3, [sharpness, sharpness, sharpness], null, count * 3, error, flags)[0];
  let idx = go(Uint32Array.from(m.i), .04, ['Prune']); if (idx.length > count * 3) idx = go(idx, 1, []);         // (specks go first: buttons, threads)
  if (idx.length > count * 5) [idx] = MeshoptSimplifier.simplifySloppy(idx, p, 3, null, count * 3, 1);
  return compact({ ...m, i: Array.from(idx) });
}
// Leaves out the triangles of which fn(x, y, z, nx, ny, nz) says so at their middle.
function without(m, fn) { const i = []; for (let t = 0; t < m.i.length; t += 3) { const v = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 3; k++) for (let q = 0; q < 3; q++) { v[q] += m.p[m.i[t + k] * 3 + q] / 3; v[q + 3] += m.n[m.i[t + k] * 3 + q] / 3; } if (!fn(...v)) i.push(m.i[t], m.i[t + 1], m.i[t + 2]); } return compact({ ...m, i }); }


/* ---------------------------------------------------------------- masonry */
// A hollow seen from within: its faces turned about.
const inside = m => { const i = m.i.slice(); for (let k = 0; k < i.length; k += 3) [i[k + 1], i[k + 2]] = [i[k + 2], i[k + 1]]; return { ...m, i, n: m.n.map(v => -v) }; };
const N = m => m.p.length / 3, dress = (m, from, c) => { m.c ||= []; for (let v = from; v < N(m); v++) m.c.push(c[0], c[1], c[2], 0); return m; };
// Rows of stones, columns and threads fall apart when pack.mjs thins them. A part made of such is built once for every level:
// far off (1, 2) a stone is one face before its dark joint, an edge is sharp, a round thing has fewer sides.
let far = 0;
const levels = make => async () => { const all = []; for (far of [0, 1, 2]) all.push(await make()); far = 0; return all; };
const sides = n => max(4, round(n * [1, .55, .4][far])), worn = v => far ? 0 : v;
// One hewn stone, seen from +z: its face a little proud of the wall and uneven, its edges broken, now and then a corner gone.
function stone(m, x0, x1, y0, y1, r, { z = 0, proud = .02, edge = .022, joint = .03, chip = .14 } = {}) {
  const from = N(m), j = .006, q = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map(([x, y]) => [x + r.range(-j, j), y + r.range(-j, j)]), up = z + r.range(-.4, 1) * proud, tilt = [r.range(-1, 1), r.range(-1, 1)].map(v => v * proud * .35), bad = r() < chip ? floor(r() * 4) : -1;
  const f = q.map(([x, y], k) => { const e = edge * r.range(.7, 1.5) * (k === bad ? r.range(2.5, 5) : 1), sx = k === 0 || k === 3 ? 1 : -1, sy = k < 2 ? 1 : -1; return [x + sx * e, y + sy * e, up + sx * tilt[0] + sy * tilt[1] - (k === bad ? .012 : 0)]; }), b = q.map(([x, y]) => [x, y, z - joint]);
  face(m, f, [0, 1, 0]); if (!far) for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; face(m, [b[k], b[n], f[n], f[k]], [0, 1, 0]); }
  const u = r() * 7, v = r() * 7; for (let k = from; k < N(m); k++) { m.uv[k * 2] += u; m.uv[k * 2 + 1] += v; }
  const g = r.range(.82, 1.12); return dress(m, from, [g * r.range(.98, 1.05), g, g * r.range(.93, 1.02)]);
}
// A wall of them in courses on the plane z = 0. open(y): the ways through at that height, [[from, to], ...] (doors, arches);
// ends(y): [left, right] when the wall is not straight there; past: metres its ground runs on beyond them, into the next wall.
function masonry({ x0, x1, y0 = 0, y1, seed = 1, open = () => [], ends = null, course = [.36, .52], long = [.5, 1.15], past = 0, ...o }) {
  const r = rng(seed), m = { p: [], n: [], uv: [], i: [], c: [] };
  for (let y = y0; y < y1 - .05;) {
    let h = r.range(...course); if (y1 - y - h < course[0] * .7) h = y1 - y; const mid = y + h / 2, [l, e] = ends ? ends(mid) : [x0, x1]; let free = [[l, e]];
    for (const [a, b] of open(mid)) free = free.flatMap(([p, q]) => b <= p || a >= q ? [[p, q]] : [[p, a], [b, q]].filter(([p, q]) => q - p > .06));
    for (const [a, b] of free) for (let x = a; x < b - .01;) { let w = r.range(...long); if (b - x - w < long[0] * .7) w = b - x; stone(m, x, x + w, y, y + h, r, o); x += w; }
    for (const [p, q] of free) { const from = N(m), a = p - (p === l ? past : 0), b = q + (q === e ? past : 0); face(m, [[a, y, -.028], [b, y, -.028], [b, y + h, -.028], [a, y + h, -.028]], [0, 1, 0]); dress(m, from, [.42, .42, .4]); }
    y += h;
  }
  return m;
}
// Wedge stones round an arch of inner radius R, `wide` high, from z = 0 back to -deep: their faces and undersides. squash: how
// high the arch is against its half width.
function voussoirs(R, wide, deep, n, seed, { a0 = 0, a1 = PI, squash = 1, proud = .03, y = 0 } = {}) {
  const r = rng(seed), m = { p: [], n: [], uv: [], i: [], c: [] };
  for (let k = 0; k < n; k++) {
    const from = N(m), g = .012 / R, a = lerp(a0, a1, k / n) + g, b = lerp(a0, a1, (k + 1) / n) - g, z = r.range(-.3, 1) * proud, e = worn(.02), low = far ? z : z - .035, R1 = R + wide * r.range(.94, 1.06), at = (q, t, d) => [cos(t) * q, y + sin(t) * q * squash, d], w = e / R;
    const f = [at(R + e, a + w, z), at(R1 - e, a + w, z), at(R1 - e, b - w, z), at(R + e, b - w, z)], o = [at(R, a, z - .035), at(R1, a, z - .035), at(R1, b, z - .035), at(R, b, z - .035)], up = [cos((a + b) / 2), sin((a + b) / 2), 0];
    face(m, f, up); if (!far) for (let q = 0; q < 4; q++) face(m, [o[q], o[(q + 1) % 4], f[(q + 1) % 4], f[q]], up);
    face(m, [at(R, a, low), at(R, b, low), at(R, b, -deep), at(R, a, -deep)], [0, 0, 1]);
    const u = r() * 5; for (let k = from; k < N(m); k++) m.uv[k * 2] += u; const v = r.range(.84, 1.12); dress(m, from, [v, v, v * .97]);
  }
  return m;
}
// A roll or a rib along an arch: points on half an ellipse.
const bow = (R, H, y0, z, r, n = 18, a0 = 0, a1 = PI) => Array.from({ length: n + 1 }, (_, k) => { const a = lerp(a0, a1, k / n); return [cos(a) * R, y0 + sin(a) * H, z, r]; });
// A broken lump of rock: a block cut by planes at random, its corners worn. count: triangles.
function lump(seed, size, count = 70) {
  const r = rng(seed), cut = Array.from({ length: 11 }, () => { const a = r() * 2 * PI, h = r.range(-.8, 1), k = sqrt(1 - h * h); return [cos(a) * k, h, sin(a) * k, r.range(.55, .92)]; }), R = max(...size) / 2;
  const f = (x, y, z) => { x /= size[0] / 2; y /= size[1] / 2; z /= size[2] / 2; let d = -9; for (const c of cut) d = max(d, x * c[0] + y * c[1] + z * c[2] - c[3]); return (d + noise(x * 2, y * 2, z * 2, seed) * .05) * min(...size) / 2; };
  const m = carve(f, size.map(v => -v * .56), size.map(v => v * .56), R / 9, 0); return boxUV(normals(less(m, count, .3), 34));
}

/* ---------------------------------------------------------------- the room's measures (metres; narthex.js has the same) */
const BAY = 9.4, NAVE = 5.4, WALL = 8, SPRING = 5.4, RISE = 5.3, PIER = .75, ARCH = BAY / 2 - PIER;    // a bay's length, half the nave, half the room, where the vault springs, how far it rises, half a pier's width, a side arch's radius

/* ---------------------------------------------------------------- carved heads */
// A man's head, its middle between the ears, looking +z, .24 high. eyes: 'shut' | 'gone' (hollow) | 'bound' (a cloth over
// them). mouth: 0 shut .. 1 screaming.
function head({ eyes = 'shut', mouth = 0, beard = 0, moustache = 0, hair = 0, gaunt = .5, old = .5, seed = 1, neck = true } = {}) {
  const drop = mouth * .03, M = f => (x, y, z) => f(abs(x), y, z), B = S.blend;
  let f = B(.022, S.ellipsoid([.074, .088, .094], [0, .038, -.012]), S.ellipsoid([.057, .078, .058], [0, -.022, .026]), M(S.limb([.05, -.045 - drop * .3, .0], [.012, -.098 - drop, .062], .021, .019)), S.sphere(.02, [0, -.1 - drop, .066]));
  f = B(.012, f, M(S.limb([.044, .021, .06], [.01, .018, .08], .01, .009)), M(S.ellipsoid([.021, .013, .019], [.045, -.017, .057])), S.limb([0, .012, .081], [0, -.03, .102], .0075, .0125), M(S.sphere(.0085, [.0115, -.034, .092])));
  f = S.carve(.012, f, M(S.ellipsoid([.02, .0155, .02], [.031, .0, .09])), ...(gaunt ? [M(S.ellipsoid([.016 + gaunt * .008, .03, .012 + gaunt * .012], [.058, -.055, .05])), M(S.ellipsoid([.012, .026, .03], [.079, .03, .035]))] : []));
  if (eyes === 'shut') f = S.cut(B(.004, f, M(S.sphere(.0168, [.031, -.001, .0675]))), M((x, y, z) => hypot(max(abs(x - .031) - .014, 0), y + .006 - (x - .031) ** 2 * 14, max(.07 - z, 0)) - .0019));
  if (eyes === 'gone') f = S.carve(.006, f, M(S.sphere(.016, [.031, -.001, .074])));
  if (eyes === 'bound') { const band = (x, y, z) => { const e = hypot(x / .0815, (z + .008) / .1) - 1, w = abs(y - .003 + noise(x * 30, y * 60, z * 30, seed) * .004) - .026; return max(abs(e * .086) - .006 - sin(y * 420 + x * 25) * .0014, w); }; f = B(.004, f, band); }
  if (mouth) f = S.carve(.007, f, S.ellipsoid([.02, .012 + mouth * .026, .04], [0, -.07 - drop * .55, .085])); else f = S.cut(B(.005, f, S.limb([-.02, -.066, .078], [.02, -.066, .078], .0068), S.limb([-.015, -.077, .077], [.015, -.077, .077], .0075)), (x, y, z) => hypot(max(abs(x) - .023, 0), y + .0715 + x * x * 5, max(.06 - z, 0)) - .0017);
  f = B(.004, f, M(S.both(S.ellipsoid([.013, .031, .019], [.079, -.006, -.004]), S.cut(S.ellipsoid([.02, .034, .022], [.079, -.006, -.004]), S.ellipsoid([.007, .02, .011], [.093, -.004, .001])))));
  if (old) f = (g => (x, y, z) => { const d = g(x, y, z); return abs(d) > .02 ? d : d + (y > .03 && z > .03 ? sin(y * 330 + abs(x) * 60) * .0011 * old * smooth(.03, .045, y) * smooth(.095, .07, y) : 0) + sin(abs(x) * 260 - y * 190) * .0009 * old * smooth(.02, .05, abs(x)) * (z > .02 ? 1 : 0); })(f);
  if (moustache) f = B(.004, f, M((x, y, z) => S.limb([.003, -.049, .097], [.03, -.06, .083], .0095, .0085)(x, y, z) + sin(x * 700 + y * 300) * .0009), M(S.limb([.03, -.06, .083], [.047, -.076, .066], .0075, .003)));
  if (beard) f = B(.012, f, (x, y, z) => S.ellipsoid([.05, .05 + beard * .07, .035], [0, -.115 - beard * .05, .045])(x, y, z) + sin(x * 330 + sin(y * 60) * 1.4) * .003 + sin(y * 90) * .0012);
  if (hair) { const g = (x, y, z) => S.cut(S.ellipsoid([.081, .094, .103], [0, .038, -.018]), S.box([.2, .06, .09], [0, .005, .115]))(x, y, z) + sin(atan2(x, y + .02) * 34 + sin(z * 50)) * .0016 * hair; f = B(.004, f, g); }
  return neck ? B(.02, f, S.limb([0, -.07, -.018], [0, -.2, -.035], .046, .05), M(S.limb([.055, -.05, -.02], [.012, -.19, .012], .011, .012))) : f;
}
const headMesh = (o, count, cell = .0052) => boxUV(less(carve(head(o), [-.115, -.21 - (o.beard || 0) * .06, -.13], [.115, .145, .125], cell, 0), count, .22));

/* ================================================================ the room */
const WAY = 5.2, HIGH = 7;                                   // the door's way, wide and high
const under = (R, y0) => y => y < y0 ? R : y < y0 + R ? sqrt(R * R - (y - y0) ** 2) : 0;                // half the width of an arch at a height
// Half the width of the vault's own arch on a wall `half` wide, at a height: a wall beneath it ends there.
const vaultEnds = half => y => { const k = clamp((y - SPRING) / RISE), w = half * sqrt(max(0, 1 - k * k)); return [-w, w]; };

const parts = {
  // A bay of the side: the recess between two piers under its round arch, a niche in its back wall, a bench, and the wall over
  // it up to the vault. Its back stands on z = 0, the nave's side at z = 2.6.
  ...Object.fromEntries(['a', 'b'].map((v, q) => ['narthex_bay_' + v, levels(() => {
    const s = new Shape(), D = WALL - NAVE, r = rng(40 + q), Y = 4, nw = .78, ny = 3.05, niche = y => y > .95 ? under(nw + .06, ny)(y) : 0, hole = y => { const w = niche(y); return w > 0 ? [[-w, w]] : []; }, t = old(20 + q, { foot: 1.4, soot: 5.5 }), dull = q ? .9 : 1;
    s.add(masonry({ x0: -ARCH, x1: ARCH, y1: Y + .1, seed: 3 + q * 7, open: hole, past: .1 }), 'stone', { tint: t });
    // over the hewn stone, plaster under the arch, and the soffit
    s.add(sheet((u, k) => { const y = Y + .05 + k * ARCH * .995, w = under(ARCH + .06, Y)(y); return [lerp(-w, w, u), y, .015 + noise(u * 9, k * 9, q, 5) * .03]; }, sides(16), sides(9), { width: ARCH * 2, height: ARCH, double: false }), 'wall', { tint: (...a) => mul(t(...a), .9 * dull) });
    s.add(warp(sheet((u, k) => { const a = u * PI; return [cos(a) * ARCH, Y + sin(a) * ARCH, (1 - k) * D]; }, sides(22), sides(5), { width: PI * ARCH, height: D, double: false }), (x, y, z) => { const n = noise(x * 1.7, y * 1.7, z * 1.7, 31 + q) * .035, a = atan2(y - Y, x); return [x - cos(a) * n, y - sin(a) * n, z]; }), 'wall', { tint: (...a) => mul(t(...a), .82) });
    // the niche: a half round of plaster, its frame, a sill for whoever stands in it
    s.add(inside(lathe([[nw, 0], [nw, ny - .95], [nw * .92, ny - .65], [nw * .7, ny - .4], [nw * .38, ny - .25], [0, ny - .19]], sides(10), { from: PI / 2, sweep: PI, hard: 80 })), 'wall', { at: [0, .95, 0], tint: (x, y, z, ...n) => mul(t(x, y, z, ...n), lerp(.42, .8, smooth(-.75, 0, z)) * lerp(1, .7, smooth(ny - .5, ny + .6, y))) });
    s.add(voussoirs(nw, .3, .1, 9, 50 + q, { y: ny, proud: .05 }), 'stone', { at: [0, 0, .045], tint: t });
    for (const e of [-1, 1]) s.add(masonry({ x0: nw, x1: nw + .3, y0: .95, y1: ny, seed: 60 + q * 3 + e, course: [.4, .6], long: [.3, .3], proud: .05 }), 'stone', { at: [e < 0 ? -nw * 2 - .3 : 0, 0, .045], tint: t });
    s.add(box(nw * 2 + .75, .15, .62, worn(.03)), 'stone', { at: [0, .84, .04], tint: t });
    // the bench along the wall, hollowed by those who waited
    for (let x = -ARCH; x < ARCH - .1;) { const w = min(ARCH - x, r.range(1.1, 1.9)), end = ARCH - x - w < .5 ? ARCH - x : w; s.add(warp(split(box(end - .02, .46, .44, worn(.025)), far ? 9 : .6), (X, y, z) => [X, y - (y > .3 ? .028 * (1 - (X / end * 2) ** 2) * smooth(-.2, .2, z) : 0), z]), 'stone', { at: [x + end / 2, 0, .2 + r.range(-.02, .02)], rot: [0, r.range(-.012, .012), 0], tint: t }); x += end; }
    // the arch toward the nave and the wall above it, ending where the vault meets it
    s.add(voussoirs(ARCH, .52, .5, 21, 70 + q, { y: Y, proud: .035 }), 'stone', { at: [0, 0, D + .02], tint: t });
    s.add(put(tube(bow(ARCH + .62, ARCH + .62, 0, 0, .055, sides(24)), sides(5)), { at: [0, Y, D + .02] }), 'stone', { tint: t });
    const edge = vaultEnds(BAY / 2 + .4); s.add(masonry({ x0: -BAY / 2, x1: BAY / 2, y0: Y, y1: SPRING + RISE - .1, seed: 80 + q, ends: edge, course: [.42, .56], long: [.6, 1.2], open: y => { const w = under(ARCH + .1, Y)(y); return w > 0 ? [[-w, w]] : []; } }), 'stone', { at: [0, 0, D - .025], tint: t });
    return s.shade({ reach: 1.6 });
  })])),

  // A wall pier with the half column that carries the vault: its face at z = 0, its root in the side wall. Heads look out of
  // its capital with their eyes shut.
  narthex_pier: levels(() => {
    const s = new Shape(), D = WALL - NAVE, t = old(33, { foot: 1.3, soot: 6 }), H = SPRING;
    s.add(masonry({ x0: -PIER, x1: PIER, y0: .5, y1: 9.6, seed: 5, long: [.45, .8], edge: .03 }), 'stone', { tint: t });
    for (const e of [-1, 1]) s.add(masonry({ x0: 0, x1: D, y0: .5, y1: 5.2, seed: 8 + e, long: [.5, .95], edge: .03 }), 'stone', { at: [e * PIER, 0, e > 0 ? 0 : -D], rot: [0, e * PI / 2, 0], tint: t });
    s.add(box(PIER * 2 + .24, .34, D + .24, worn(.03)), 'stone', { at: [0, 0, -D / 2 + .1], tint: t }); s.add(box(PIER * 2 + .12, .18, D + .12, worn(.05)), 'stone', { at: [0, .33, -D / 2 + .05], tint: t });
    // an impost where the side arches spring
    for (const e of [-1, 1]) s.add(box(.16, .2, D, worn(.05)), 'stone', { at: [e * (PIER + .02), 3.86, -D / 2], tint: t });
    const r = rng(3); s.add(lathe([[.44, 0], [.44, .16], [.46, .22], [.43, .3], [.36, .34], [.37, .4], [.33, .46]], sides(12), { from: -PI / 2, sweep: PI, hard: 50 }), 'stone', { at: [0, 0, .06], tint: t });
    for (let y = .46, k = 0; y < H - .75; k++) { const h = min(H - .74 - y, r.range(.7, 1)); s.add(lathe([[.27, 0], [.285, .02], [.285, h - .02], [.27, h]], sides(12), { from: -PI / 2, sweep: PI, hard: 30 }), 'stone', { at: [r.range(-.008, .008), y, .06 + r.range(-.008, .012)], tint: (() => { const g = r.range(.85, 1.1); return (...a) => mul(t(...a), g); })() }); y += h; }
    // the capital: a basket of stone, a ring, three sleepers
    s.add(lathe([[.29, 0], [.33, .03], [.33, .08], [.29, .11], [.3, .2], [.36, .42], [.5, .6]], sides(12), { from: -PI / 2, sweep: PI, hard: 45 }), 'stone', { at: [0, H - .78, .06], tint: t });
    const sleeper = headMesh({ eyes: 'shut', gaunt: .9, old: .4, neck: false, mouth: .25 }, [420, 110, 50][far], .0075); for (const [a, k] of [[-.95, 1.5], [0, 1.65], [.95, 1.5]]) s.add(sleeper, 'stone', { at: [sin(a) * .4, H - .42, .02 + cos(a) * .38], rot: [.25, a, 0], scale: k, tint: t });
    s.add(box(1.25, .2, .8, worn(.05)), 'stone', { at: [0, H - .2, .12], tint: t }); s.add(box(1.05, .08, .62, worn(.02)), 'stone', { at: [0, H - .27, .1], tint: t });
    return s.shade({ reach: 1.4 });
  }),

  // The arch across the nave between two bays of vault. Its foot (y = 0) is where the vault springs.
  narthex_arch: levels(() => {
    const s = new Shape(), t = old(35, { foot: -9, soot: 1.5 }), m = voussoirs(NAVE - .32, .5, .42, 23, 90, { squash: (RISE - .32) / (NAVE - .32), proud: .02 });
    s.add(m, 'stone', { at: [0, 0, .42], tint: t }); s.add(voussoirs(NAVE - .32, .5, .42, 23, 90, { squash: (RISE - .32) / (NAVE - .32), proud: .02 }), 'stone', { at: [0, 0, -.42], rot: [0, PI, 0], tint: t });
    for (const e of [-1, 1]) s.add(tube(bow(NAVE - .36, RISE - .36, 0, e * .3, .07, sides(22)), sides(5)), 'stone', { tint: t });
    return s.shade({ reach: 1.2, ground: false });
  }),

  // A bay of the vault: four webs of plastered stone that meet in the groins, a rib along each. Its foot is where it springs.
  narthex_vault: () => vaultBay(0),
  // The same broken open: roots have come through where the light falls in, and the rock stands round the hole.
  narthex_vault_broken: () => vaultBay(1),

  // The north wall as one sees it from inside: the way of the door in it (5.2 x 7 m), a flat arch, and over it a blind arch
  // for the sleeper's face. Its face is z = 0, the door hangs 1.4 m behind.
  narthex_north: levels(() => {
    const s = new Shape(), t = old(51, { foot: 1.6, soot: 4.5 }), h = WAY / 2, R = 2.95, A = HIGH + .55, D = 1.45;
    const gap = y => y < HIGH + .28 ? [[-h, h]] : (w => w > 0 ? [[-w, w]] : [])(under(R + .08, A)(y));
    s.add(masonry({ x0: -NAVE, x1: NAVE, y1: SPRING + RISE - .1, seed: 21, ends: y => y < SPRING ? [-NAVE, NAVE] : vaultEnds(NAVE + .4)(y), past: .1, course: [.4, .55], long: [.55, 1.2], edge: .028, open: gap }), 'stone', { tint: t });
    // the flat arch over the door: nine wedges and their undersides; the ways' sides
    { const r = rng(9), n = 9; for (let k = 0; k < n; k++) { const m = { p: [], n: [], uv: [], i: [], c: [] }, a = lerp(-h - .5, h + .5, k / n), b = lerp(-h - .5, h + .5, (k + 1) / n), lean = (x, up) => x * (up ? 1 : .86), z = r.range(0, .06), g = .012; const q = [[lean(a, 0) + g, HIGH], [lean(b, 0) - g, HIGH], [lean(b, 1) - g, A], [lean(a, 1) + g, A]]; face(m, q.map(([x, y], i) => [x + (i === 0 || i === 3 ? .02 : -.02), y + (i < 2 ? .02 : -.02), z]), [0, 1, 0]); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(m, [[...q[i], -.03], [...q[j], -.03], [q[j][0] + (j === 0 || j === 3 ? .02 : -.02), q[j][1] + (j < 2 ? .02 : -.02), z], [q[i][0] + (i === 0 || i === 3 ? .02 : -.02), q[i][1] + (i < 2 ? .02 : -.02), z]], [0, 1, 0]); } face(m, [[q[0][0], HIGH, -D], [q[1][0], HIGH, -D], [q[1][0], HIGH, -.03], [q[0][0], HIGH, -.03]], [0, 0, 1]); const v = r.range(.85, 1.1); dress(m, 0, [v, v, v]); s.add(m, 'stone', { at: [0, 0, .02], tint: t }); } }
    for (const e of [-1, 1]) s.add(masonry({ x0: 0, x1: D, y1: HIGH, seed: 23 + e, course: [.4, .6], long: [.5, .8], edge: .025 }), 'stone', { at: [e * h, 0, e < 0 ? 0 : -D], rot: [0, -e * PI / 2, 0], tint: t });
    s.add(voussoirs(R, .42, .5, 19, 25, { y: A, proud: .05 }), 'stone', { at: [0, 0, .06], tint: t }); s.add(put(tube(bow(R + .5, R + .5, 0, 0, .06, sides(24)), sides(5)), { at: [0, A, .03] }), 'stone', { tint: t });
    return s.shade({ reach: 1.6 });
  }),
  // What sleeps over the door, in the blind arch: a face as big as a man, eyes shut, ribs going out from it like rays.
  narthex_sleeper() {
    const s = new Shape(), R = 2.95, t = old(61, { foot: -9, soot: 1.4, runs: .8 }), face1 = without(put(headMesh({ eyes: 'shut', gaunt: .8, old: 1, neck: false }, 2300, .0046), { scale: [9.2, 8.6, 6], at: [0, 1.18, -.18] }), (x, y, z) => z < -.12);
    s.add(sheet((u, k) => { const y = k * R * .995, w = under(R, 0)(y); return [lerp(-w, w, u), y, -.2 + noise(u * 5, k * 5, 1, 7) * .05]; }, 14, 8, { width: R * 2, height: R, double: false }), 'stone', { tint: (...a) => mul(t(...a), .7) });
    s.add(face1, 'stone', { tint: t });
    for (let k = 0; k < 13; k++) { const a = lerp(.06, PI - .06, k / 12), l = R - .1, r0 = abs(k - 6) < 3 ? 1.35 : 1; const pts = Array.from({ length: 6 }, (_, q) => { const u = q / 5, d = lerp(r0, l, u), b = a + sin(u * 2.4 + k) * .05; return [cos(b) * d, max(.03, sin(b) * d), -.13 + sin(u * PI) * .16, lerp(.085, .035, u) * (1 + (k % 3) * .12)]; }); s.add(tube(pts, 5), 'stone', { tint: t }); }
    s.add(box(R * 2 + .3, .16, .4, .05), 'stone', { at: [0, -.08, -.02], tint: t });
    return s.shade({ reach: 1, ground: false });
  },

  // The south wall: the arch of the stair they came down by, and what is left of the stair. It looks +z.
  narthex_south: levels(() => {
    const s = new Shape(), t = old(71, { foot: 1.6, soot: 4 }), R = 1.75, A = 2.7;
    s.add(masonry({ x0: -NAVE, x1: NAVE, y1: SPRING + RISE - .1, seed: 31, ends: y => y < SPRING ? [-NAVE, NAVE] : vaultEnds(NAVE + .4)(y), past: .1, course: [.4, .56], long: [.55, 1.2], open: y => { const w = under(R + .06, A)(y); return w > 0 ? [[-w, w]] : []; } }), 'stone', { tint: t });
    s.add(voussoirs(R, .45, .6, 13, 33, { y: A, proud: .05 }), 'stone', { at: [0, 0, .06], tint: t }); for (const e of [-1, 1]) s.add(masonry({ x0: R, x1: R + .45, y1: A, seed: 35 + e, long: [.45, .45], proud: .05 }), 'stone', { at: [e < 0 ? -2 * R - .45 : 0, 0, .06], tint: t });
    s.add(sheet((u, k) => { const a = u * PI; return [cos(a) * (R + .02), A + sin(a) * (R + .02), -k * 4]; }, 12, 4, { width: PI * R, height: 4, double: false }), 'wall', { tint: (x, y, z, ...n) => mul(t(x, y, z, ...n), lerp(.2, .8, smooth(-3, 0, z))) });
    for (const e of [-1, 1]) s.add(put(masonry({ x0: 0, x1: 4, y1: A, seed: 37 + e, long: [.9, 1.5], course: [.5, .7] }), { rot: [0, -e * PI / 2, 0], at: [e * R, 0, e < 0 ? 0 : -4] }), 'stone', { tint: (x, y, z, ...n) => mul(t(x, y, z, ...n), lerp(.2, .8, smooth(-3, 0, z))) });
    { const m = { p: [], n: [], uv: [], i: [] }; face(m, [[-R, 0, -2.6], [R, 0, -2.6], [R, A + R, -2.6], [-R, A + R, -2.6]]); s.add(m, 'earth', { tint: [1.1, 1.05, .95] }); }
    for (let k = 0; k < 3; k++) s.add(warp(split(box(R * 2, .2, .5, worn(.03)), .7), (x, y, z) => [x, y - (y > .1 ? .045 * smooth(1.1, 0, abs(x + .1)) * smooth(-.3, .25, z) : 0), z]), 'stone', { at: [0, k * .2, -.45 - k * .4], tint: t });
    return s.shade({ reach: 1.6 });
  }),
  // The hill that came down behind them and shut the stair.
  narthex_fall() {
    const s = new Shape(), r = rng(77), t = (x, y, z, nx, ny) => { const n = fbm(x * 1.3, y * 1.3, z * 1.3, 78); return mul([2.5, 2.4, 2.2], .62 + n * .3 + ny * .28); };
    s.add(sheet((u, k) => { const x = lerp(-1.9, 1.9, u), y = k * 4.6; return [x, y, 1.6 - k * 2.3 + noise(x * 1.4, y * 1.4, 0, 79) * .35]; }, 9, 9, { width: 4, height: 5, double: false }), 'earth', { tint: (x, y, z) => mul([2.5, 2.35, 2.1], .7 + noise(x * 3, y * 3, z * 3, 5) * .3) });
    for (let k = 0; k < 26; k++) { const v = r(), y = v * 3.9, w = lerp(1, .5, v), z = 1.75 - v * 2.4 + r.range(-.1, .25), q = r.range(.35, 1.05) * (k < 8 ? 1.15 : .9); s.add(lump(100 + k, [q * r.range(.9, 1.4), q * r.range(.6, .9), q], 46), k % 5 === 1 ? 'stone' : 'rock', { at: [r.range(-1.75, 1.75) * w, y + q * .22, z], rot: [r.range(-.5, .5), r() * 6, r.range(-.5, .5)], tint: k % 5 === 1 ? LIME : t }); }
    for (let k = 0; k < 12; k++) { const q = r.range(.12, .3); s.add(lump(140 + k, [q * 1.3, q * .8, q], 20), 'rock', { at: [r.range(-2, 2), q * .28, r.range(1.7, 2.7)], rot: [0, r() * 6, 0], tint: t }); }
    return s.shade({ reach: 1.4 });
  },

  // Saints without eyes, as long and narrow as columns: one has bound his and holds them in a dish, one has none and holds
  // a bell, one covers them with his hands.
  saint_bound: () => saint(0), saint_hollow: () => saint(1), saint_covered: () => saint(2),

  // The wall of small drawers, each with somebody's bones. It stands on the bench and hides the niche behind it.
  bone_drawers() {
    const s = new Shape(), r = rng(14), W = 6.3, n = 14, rows = 9, w = W / n, h = .385, D = .5, wood = (x, y, z) => { const g = 1.15 + noise(x * 2, y * 2, z * 2, 15) * .3 + noise(x * 14, y * 1.5, z, 16) * .18; return mul([1.1, .9, .68], g * lerp(.75, 1.1, smooth(0, 1.4, y))); };
    s.add(box(W + .22, .14, D + .1, .02), 'planks', { tint: wood }); s.add(box(W + .3, .16, D + .16, .04), 'planks', { at: [0, rows * h + .14, .02], tint: wood });
    for (const e of [-1, 1]) s.add(box(.11, rows * h, D + .04, .015), 'planks', { at: [e * (W / 2 + .05), .14, 0], tint: wood });
    s.add(face({ p: [], n: [], uv: [], i: [] }, [[-W / 2, .14, -.12], [W / 2, .14, -.12], [W / 2, rows * h + .14, -.12], [-W / 2, rows * h + .14, -.12]], [0, 1, 0]), 'planks', { tint: [.12, .11, .1] });
    for (let k = 1; k < n; k++) s.add(box(.028, rows * h, .06), 'planks', { at: [k * w - W / 2, .14, D / 2 - .05], tint: wood }); for (let j = 1; j < rows; j++) s.add(box(W, .026, .06), 'planks', { at: [0, .14 + j * h - .013, D / 2 - .045], tint: wood });
    for (let j = 0; j < rows; j++) for (let k = 0; k < n; k++) {
      const x = (k + .5) * w - W / 2, y = .14 + j * h, v = r(), out = v < .035 ? null : v < .19 ? r.range(.12, .32) : v < .3 ? r.range(.01, .05) : 0; if (out === null) continue;
      const g = r.range(.75, 1.25), tone = (...a) => mul(wood(...a), g), q = w - .05, z = D / 2 + out - .02, tip = out > .1 ? r.range(.02, .07) : 0;
      const m = { p: [], n: [], uv: [], i: [] }; stone(m, -q / 2, q / 2, 0, h - .05, r, { proud: 0, edge: .016, joint: .035, chip: .05 }); s.add(put(m, { rot: [tip, 0, r.range(-.02, .02)] }), 'planks', { at: [x, y + .02, z + .02], tint: tone });
      s.add(lathe([[.012, 0], [.022, .02], [0, .036]], 4, { hard: 80 }), 'iron', { at: [x, y + h / 2, z + .018], rot: [PI / 2, 0, 0], tint: [1.5, 1.15, .6] });
      if (out > .1) { for (const e of [-1, 1]) s.add(box(.018, h * .6, out + .1), 'planks', { at: [x + e * (q / 2 - .012), y + .03, z - out / 2 - .05], tint: tone }); s.add(box(q - .04, .02, out + .1), 'planks', { at: [x, y + .05, z - out / 2 - .05], tint: mul(wood(x, y, 0), .6) });
        for (let i = 0; i < 4; i++) { const a = r.range(-.4, .4), X = x + r.range(-.1, .1), Y = y + h * .62 + i * .03, l = r.range(.12, .2), c = r.range(1.1, 1.5); s.add(tube([[X - sin(a) * l, Y, z - .2, .026], [X, Y + r.range(0, .05), z - .1, .017], [X + sin(a) * l * .5, Y + r.range(.02, .09), z + .03, .031]], 5), 'bone', { tint: [c, c * .95, c * .82] }); } }
    }
    return s.shade({ reach: .7 });
  },

  // The font: a stone bowl on a pillar, and over it a thousand years of candles run down to the floor.
  font_waxed() {
    const s = new Shape(), r = rng(8), t = old(81, { foot: .5, runs: .2 }), oct = (R, y0, y1) => (x, y, z) => { let d = max(y0 - y, y - y1); for (let k = 0; k < 4; k++) { const a = k * PI / 4; d = max(d, abs(x * cos(a) + z * sin(a)) - R); } return d; };
    s.add(put(cylinder(.62, .16, 8), { rot: [0, PI / 8, 0] }), 'stone', { tint: t }); s.add(put(lathe([[.27, .1], [.24, .3], [.24, .55], [.34, .66], [.58, .78], [.6, 1.0], [.52, 1.03]], 8, { hard: 30 }), { rot: [0, PI / 8, 0] }), 'stone', { tint: t });
    const runs = Array.from({ length: 17 }, (_, k) => { const a = k / 17 * 2 * PI + r.range(-.12, .12), long = r.range(.25, 1.05); return [a, long, r.range(.045, .1)]; }).filter(([a]) => abs(a - 2.2) > .5);
    const f = S.rough(S.blend(.07, S.ellipsoid([.55, .17, .55], [0, 1.03, 0]), S.torus(.56, .055, [0, .99, 0]), S.ellipsoid([.3, .22, .28], [.06, 1.14, -.05]), ...runs.flatMap(([a, l, w]) => { const c = cos(a), q = sin(a), R = .6, foot = 1 - l; const at = [[c * R, .98, q * R], [c * (foot < .62 ? .52 : .62), max(foot, .7), q * (foot < .62 ? .52 : .62)]]; return [S.limb(at[0], at[1], w, w * .8), ...(foot < .62 ? [S.limb([c * .5, .74, q * .5], [c * .56, max(foot, .02), q * .56], w * .75, w * .6)] : [])]; }), S.ellipsoid([.8, .1, .75], [.02, .0, .02]), S.ellipsoid([.5, .2, .46], [-.1, .02, .12])), .035, .16, 82, 3);
    s.add(boxUV(less(carve(f, [-.95, -.04, -.95], [.95, 1.45, .95], .03, 0, { floor: true }), 2300, .2)), 'wax', { tint: (x, y, z, nx, ny) => { const n = fbm(x * 3, y * 1.2, z * 3, 83); return mul([.6, .53, .42], .8 + n * .4 + ny * .1 - smooth(.6, 0, y) * .3); } });
    for (let k = 0; k < 15; k++) { const a = r() * 6.28, d = k < 5 ? r.range(0, .18) : r.range(.24, .5), h = k === 0 ? .2 : r.range(.03, .15), x = cos(a) * d + .04, z = sin(a) * d - .03, y = 1.3 - d * .62 - .05, q = r.range(.02, .034), lx = r.range(-.12, .12); s.add(lathe([[q * 1.15, -.04], [q, h * .4], [q * .94, h], [q * .5, h - .012], [0, h - .015]], 7, { hard: 60 }), 'wax', { at: [x, y, z], rot: [lx, 0, k ? r.range(-.1, .1) : 0], tint: [.68, .6, .46] }); if (k) s.add(tube([[x, y + h - .02, z, .003], [x + .004, y + h + .014, z, .002]], 3, { cap: false }), 'cloth', { tint: [.05, .05, .05] }); else flame(s, x, y + h, z, .075); }
    return s.shade({ reach: 1 });
  },

  // What hangs down the hole: roots that found the way, and the threads of glow-worms, each a string of cold drops. With
  // the dust that turns in it they are the shaft of light. It hangs: its top is y = 0.
  narthex_roots: levels(() => {
    const s = new Shape(), r = rng(29), g = rng(30), few = [1, 2, 4][far], big = [1, 1.35, 2][far], dark = (x, y, z) => mul([.75, .72, .68], .55 + noise(x * 3, y * 2, z * 3, 28) * .22 + smooth(-2, 0, y) * .2);
    const root = (x, z, y, l, q, deep) => { const pts = []; let a = r() * 6.28, X = x, Z = z; const n = max(3, round(l / .62)); for (let k = 0; k <= n; k++) { const u = k / n; pts.push([X, y - l * u, Z, max(.007, q * (1 - u * .82))]); a += r.range(-1, 1); X += cos(a) * .11; Z += sin(a) * .11; } s.add(tube(pts, far ? 3 : q > .05 ? 6 : 4, { cap: false }), 'bark', { tint: dark, sway: (X, Y) => clamp(-Y / 9) * .12 }); if (deep) for (let k = 1; k < n; k++) if (r() < .5) root(pts[k][0], pts[k][2], pts[k][1], l * (1 - k / n) * r.range(.35, .7), pts[k][3] * .55, deep - 1); };
    for (let k = 0; k < 11; k++) { const a = k / 11 * 6.28 + r.range(-.2, .2), d = r.range(1, 1.5); root(cos(a) * d, sin(a) * d, r.range(-.3, .3), k % 4 === 0 ? r.range(5, 6.6) : r.range(1.6, 3.8), r.range(.045, .1), k % 4 === 0 ? 2 : 1); }
    for (let k = 0; k < 40; k += far > 1 ? 2 : 1) { const a = g() * 6.28, d = sqrt(g()) * 1.2, x = cos(a) * d, z = sin(a) * d, l = g.range(3, 8.6) * lerp(1, .7, d / 1.2), sw = (X, Y) => clamp(-Y / 9) * .22; s.add(tube([[x, 0, z, .0035 * big], [x, -l, z, .0025 * big]], 3, { cap: false }), 'bone', { tint: [.5, .9, .95], glow: .16, sway: sw }); for (let y = -g.range(.2, .6); y > -l; y -= g.range(.3, .75) * few) { const q = g.range(.009, .016) * big; s.add(lathe([[0, -q * 1.5], [q, 0], [0, q * 1.8]], 3, { hard: 180 }), 'bone', { at: [x, y, z], tint: [.7, 1.9, 2], glow: (X, Y) => lerp(1, .5, clamp(-Y / 8)), sway: sw }); } }
    for (let k = 0; k < 130 / few; k++) { const a = g() * 6.28, y = -g.range(2.5, 10.4), d = sqrt(g()) * lerp(1.1, 1.9, -y / 10.4), q = g.range(.006, .011) * big; s.add(lathe([[0, -q], [q, 0], [0, q]], 3, { hard: 180 }), 'bone', { at: [cos(a) * d, y, sin(a) * d], tint: [.8, 1.6, 1.65], glow: .3, sway: .5 }); }
    return s;
  }),
  // The stones that fell out of the vault, and the earth that came after them.
  narthex_rubble() {
    const s = new Shape(), r = rng(66), t = old(67, { foot: .2 });
    s.add(boxUV(sheet((u, v) => { const x = lerp(-1.5, 1.5, u), z = lerp(1.2, -1.2, v), d = hypot(x / 1.5, z / 1.2); return [x, max(-.03, .36 * (1 - d * d) + noise(x * 2.4, 0, z * 2.4, 68) * .1 - .02), z]; }, 11, 9, { double: false })), 'earth', { tint: (x, y, z) => mul([.72, .7, .66], .75 + noise(x * 4, y, z * 4, 69) * .3) });
    for (let k = 0; k < 22; k++) { const a = r() * 6.28, d = sqrt(r()), q = lerp(.55, .2, d) * r.range(.7, 1.1), x = cos(a) * d * 1.35, z = sin(a) * d * 1.05; s.add(k % 3 ? lump(200 + k, [q * 1.5, q * .8, q], 34) : put(box(q * 1.3, q * .6, q * .8, .02), { at: [0, -q * .3, 0] }), 'stone', { at: [x, .34 * (1 - d * d) + q * .2, z], rot: [r.range(-.5, .5), r() * 6.28, r.range(-.5, .5)], tint: t }); }
    return s.shade({ reach: .9 });
  },

  // The door's two leaves, 2.6 x 7 m each, hinged at x = 0; the left one reaches to x = 2.6, the right one to -2.6. The side
  // toward the room (+z) tells everything: over the left the body that crept under the hill, over the right the descent,
  // below them the bells and the climb, and in the middle, half on each leaf, the Heart. The dead still have their hands on it.
  narthex_leaf_l: () => leaf(1), narthex_leaf_r: () => leaf(-1),

  // The key, .3 long, lying along x: a ring that is an eye, a stem, a bit cut like teeth.
  door_key() {
    const s = new Shape(), gold = (x, y, z, nx, ny) => mul([2.1, 1.5, .62], .75 + .35 * ny + noise(x * 60, y * 60, z * 60, 7) * .15), O = { tint: gold, glow: .1 };
    s.add(put(tube(Array.from({ length: 13 }, (_, k) => { const a = k / 12 * 2 * PI; return [cos(a) * .042, 0, sin(a) * .03, .0075]; }), 6, { cap: false }), {}), 'iron', { at: [-.105, .012, 0], ...O }); s.add(put(lathe([[0, -.012], [.013, 0], [0, .012]], 8, { hard: 80 }), {}), 'iron', { at: [-.105, .012, 0], ...O });
    for (const e of [-1, 1]) s.add(tube([[-.105 + e * .012, .012, 0, .003], [-.105 + e * .04, .012, 0, .004]], 4), 'iron', O);
    s.add(tube([[-.064, .012, 0, .0115], [-.052, .012, 0, .0125], [-.046, .012, 0, .0085], [.09, .012, 0, .0078], [.1, .012, 0, .0105], [.108, .012, 0, .0078], [.148, .012, 0, .0075]], 8), 'iron', O);
    s.add(box(.044, .009, .042), 'iron', { at: [.122, .0075, .026], ...O }); for (const [x, l] of [[.104, .018], [.119, .026], [.137, .014]]) s.add(box(.0095, .009, l), 'iron', { at: [x, .0075, .046 + l / 2], ...O });
    return s;
  },

  // The dead who tried to get out: they stood on one another, and stood there until they were stone. Their front (+z) is the
  // side they show the room; behind them (z = 0) is the wall and the door. _l stands left of the way as one comes to it.
  narthex_dead_l: () => crowd(0), narthex_dead_r: () => crowd(1),
  // Two who did not get as far: one on his belly, reaching; one sitting with his head on his knees.
  async narthex_dead_crawl() {
    const s = new Shape(), t = husk(141), m = await man('cinder', { pelvis: { turn: [82, 0, 4] }, spine_02: { turn: [-14, 0, 0] }, spine_03: { turn: [-16, 0, 6] }, neck_01: { turn: [-22, 0, 0] }, Head: { turn: [-26, 14, 0] }, upperarm_l: [.35, .02, 1], lowerarm_l: [-.1, -.06, 1], hand_l: { aim: [0, -.12, 1], twist: 80 }, upperarm_r: [-.9, -.1, .25], lowerarm_r: [.1, -.35, 1], hand_r: { aim: [.2, -.1, 1], twist: -70 }, thigh_l: [.3, -.06, -1], calf_l: [.1, .02, -1], foot_l: [0, -.1, -1], thigh_r: [-.85, -.02, -.2], calf_r: [.4, -.1, -1], foot_r: [-.2, -.06, -1] }, { scale: .92 });
    const low = min(...m.p.filter((_, k) => k % 3 === 1)); s.add(boxUV(less(put(m, { at: [0, -low - .035, 0] }), 1700)), 'stone', { tint: t, at: [0, 0, .12] }); s.add(ooze(1.1, 1.9, .05, 143), 'stone', { tint: t }); return s.shade({ reach: .8 });
  },
  async narthex_dead_sit() {
    const s = new Shape(), t = husk(145), m = await man('cinder', { pelvis: { turn: [-14, 0, 0] }, spine_02: { turn: [24, 0, 0] }, spine_03: { turn: [26, 0, 0] }, neck_01: { turn: [16, 0, 0] }, Head: { turn: [28, 0, 10] }, thigh_l: [.16, .62, 1], calf_l: [-.05, -1, .16], foot_l: [.1, -.25, 1], thigh_r: [-.2, .7, 1], calf_r: [.05, -1, .1], foot_r: [-.1, -.25, 1], upperarm_l: [.3, -.55, .8], lowerarm_l: [-.75, -.25, .8], upperarm_r: [-.3, -.5, .8], lowerarm_r: [.75, -.1, .8] }, { scale: .92 });
    const low = min(...m.p.filter((_, k) => k % 3 === 1)); s.add(boxUV(less(put(m, { at: [0, -low, 0] }), 1500)), 'stone', { tint: t }); s.add(ooze(.7, .75, .06, 147), 'stone', { tint: t, at: [0, 0, .12] }); return s.shade({ reach: .8 });
  },

  // The conductor: he sits with his back to a pier, one leg out, and holds the key toward whoever comes. His cap lies in his
  // lap, the watch hangs out of his waistcoat. He is not petrified: he died last. Its back is z = 0 less a hand's breadth.
  async conductor() {
    const s = new Shape(), G = .93, pose = { pelvis: { turn: [-12, 0, 0] }, spine_01: { turn: [2, 0, 0] }, spine_02: { turn: [5, 0, -2] }, spine_03: { turn: [8, 0, -3] }, neck_01: { turn: [8, 0, -4] }, thigh_l: [.2, -.02, 1], calf_l: [.1, -.12, 1], thigh_r: [-.36, .74, 1], calf_r: [-.06, -1, .3], coat_l: [.45, -.24, 1], coat_r: [-.6, -.24, .8], upperarm_l: [.42, -1, .2], lowerarm_l: [-.42, -.2, .9], hand_l: { aim: [-.6, -.25, .8], twist: -30 }, upperarm_r: [-.42, -.8, .42], lowerarm_r: [-.12, .06, 1], hand_r: { aim: [-.05, -.04, 1], twist: 95 } };
    const m = await man('follower', pose, { scale: G, colour: true, drop: ['Head', 'calf_l', 'foot_l', 'ball_l', 'calf_r', 'foot_r', 'ball_r'] }), floorAt = -m.at('thigh_l')[1] + .11;
    // (the creature's own colours tell cloth from skin: what is pale is a hand or his throat)
    const cut = less(m, 2200, .16), lum = v => (cut.c[v * 4] + cut.c[v * 4 + 1] + cut.c[v * 4 + 2]) / 3, H = ['hand_l', 'hand_r'].map(m.at), neck = m.at('neck_01'), near = v => { const p = [cut.p[v * 3], cut.p[v * 3 + 1], cut.p[v * 3 + 2]]; return H.some(h => hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]) < .23 && p[2] - h[2] > -.05 && (lum(v) > .035 || hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]) < .13)) || hypot(p[0] - neck[0], p[1] - neck[1], p[2] - neck[2]) < .1 && lum(v) > .05; };
    const cloth = [], skin = []; for (let k = 0; k < cut.i.length; k += 3) (near(cut.i[k]) && near(cut.i[k + 1]) && near(cut.i[k + 2]) ? skin : cloth).push(cut.i[k], cut.i[k + 1], cut.i[k + 2]); delete cut.c;
    const wool = (x, y, z, nx, ny, nz) => { const n = fbm(x * 3, y * 3, z * 3, 151), dust = smooth(.2, .95, ny) * .7 + smooth(.35, .05, y) * .4; return mix3(mul([.17, .2, .3], 1 + n * .35), [.62, .6, .54], clamp(dust * (.55 + n * .6))); }, flesh = (x, y, z, nx, ny) => mul([1.4, 1.22, 1], .82 + noise(x * 30, y * 30, z * 30, 152) * .16 + ny * .1);
    for (let k = 1; k < cut.p.length; k += 3) cut.p[k] = max(cut.p[k], -floorAt + .006 + (k % 7) * .002);      // (the coat lies on the floor)
    const base = { at: [0, floorAt, .3] }; s.add(boxUV(compact({ ...cut, i: cloth })), 'cloth', { ...base, tint: wool }); s.add(boxUV(compact({ ...cut, i: skin })), 'cloth', { ...base, tint: flesh });
    // trousers and boots in the place of the creature's bare shins
    const at = j => { const p = m.at(j); return [p[0], p[1] + floorAt, p[2] + .3]; };
    for (const e of ['l', 'r']) { const hip = at('thigh_' + e), k = at('calf_' + e), f = at('foot_' + e), d = [f[0] - k[0], f[1] - k[1], f[2] - k[2]], q = u => [k[0] + d[0] * u, max(.075, k[1] + d[1] * u), k[2] + d[2] * u], th = u => [lerp(hip[0], k[0], u), lerp(hip[1], k[1], u), lerp(hip[2], k[2], u)];
      s.add(warp(tube([[...th(.35), .1], [...th(.7), .088], [...th(.95), .08], [...q(.06), .078], [...q(.3), .078], [...q(.55), .074], [...q(.78), .078], [...q(.88), .085], [...q(.92), .06]], 9, { tile: 1.2 }), (x, y, z) => { const n = noise(x * 13, y * 13, z * 13, 153) * .012; return [x + n, y + n * .6, z + n]; }, 70), 'cloth', { tint: (...a) => mul(wool(...a), .8) });
      const toe = e === 'l' ? [.35, .86, .28] : [-.28, -.1, 1], l = hypot(...toe), T = toe.map(v => v / l), heel = q(1.02), sole = e === 'l' ? [0, 0, 1] : [0, -1, 0], P = (u, v) => [0, 1, 2].map(i => heel[i] + T[i] * u + sole[i] * v), leather = (x, y, z, nx, ny) => mul([.2, .15, .12], .8 + ny * .5 + noise(x * 16, y * 16, z * 16, 154) * .3);
      const boot = S.blend(.02, S.limb(P(-.01, -.05), P(.0, .02), .05, .046), S.limb(P(.0, .03), P(.15, .035), .044, .046), S.limb(P(.13, .035), P(.19, .04), .046, .036)), A = P(.08, 0); s.add(boxUV(less(S2(boot, A, .24, .016), 210, .2)), 'cloth', { tint: leather }); }
    // his own face, sunk but at peace, a grey moustache; the head has dropped toward the shoulder
    const hx = at('Head'), look1 = { eyes: 'shut', moustache: 1, hair: 1, gaunt: .85, old: 1 }, tone = (x, y, z, nx, ny) => { const g = .84 + noise(x * 24, y * 24, z * 24, 155) * .12 + ny * .08; return [1.5 * g, 1.3 * g, 1.06 * g]; };
    const H0 = carve(head(look1), [-.115, -.19, -.13], [.115, .145, .125], .0046, 0), local = less(H0, 1900, .3), grey = (x, y, z) => { const hair = (y > .062 && z < .078 + (y - .06) * .1 && hypot(x, y - .038, z + .018) > .089) || (z < .03 && y > .0 && abs(x) > .06 && abs(y + .006) > .036), tash = y < -.044 && y > -.08 && z > .062 && abs(x) < .05 && y < -.046 - abs(x) * .3 && z > .079 - abs(x) * .3; return tash ? [1.75, 1.7, 1.55] : hair ? [1.05, 1.02, .96] : null; };
    { const c = []; for (let v = 0; v < N(local); v++) { const [x, y, z] = [0, 1, 2].map(k => local.p[v * 3 + k]), g = grey(x, y, z) || tone(x, y, z, 0, local.n[v * 3 + 1]), eye = smooth(.034, .014, hypot(abs(x) - .031, y + .002, (z - .07) * .6)), cheek = smooth(.03, .008, hypot(abs(x) - .056, (y + .055) * .7, z - .05)); c.push(...mix3(g, [.62, .46, .36], clamp(eye * .6 + cheek * .35)), 0); } local.c = c; }
    s.add(boxUV(local), 'cloth', { at: [hx[0] - .004, hx[1] + .075, hx[2] + .03], rot: [.42, .16, .16], scale: 1.03 });
    // collar, waistcoat and tie, brass
    const chest = at('spine_03'), brass = (x, y, z, nx, ny) => mul([2, 1.42, .6], .7 + ny * .3 + noise(x * 40, y * 40, z * 40, 156) * .2);
    s.add(tube(Array.from({ length: 9 }, (_, k) => { const a = lerp(-2.5, 2.5, k / 8); return [hx[0] + sin(a) * .066, hx[1] - .045 + cos(a) * -.012, hx[2] - .02 + cos(a) * .066, .019]; }), 5), 'cloth', { tint: [.78, .74, .64] });
    // the watch: its chain from a buttonhole to where it has slipped down his side
    { const swag = (a, b, sag, n) => { const pts = Array.from({ length: n + 1 }, (_, k) => { const u = k / n; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u) - sin(u * PI) * sag, lerp(a[2], b[2], u) + sin(u * PI) * .02]; }); for (let k = 0; k < n; k++) s.add(tube([[...pts[k], .0048], [...pts[k + 1], .0048]], 4), 'iron', { tint: brass }); };
      const a = [chest[0] - .055, .5, chest[2] + .175], b = [chest[0] + .02, .47, chest[2] + .19], c = [chest[0] - .055, .315, chest[2] + .315]; swag(b, a, .045, 6); swag(a, c, .01, 7);
      s.add(put(lathe([[0, -.007], [.03, -.007], [.034, 0], [.03, .007], [0, .009]], 12, { hard: 50 }), { rot: [1.05, 0, .2] }), 'iron', { at: [c[0], c[1] - .03, c[2] + .02], tint: brass }); s.add(put(cylinder(.026, .002, 12), { rot: [1.05, 0, .2] }), 'bone', { at: [c[0], c[1] - .026, c[2] + .028], tint: [1.3, 1.25, 1.15] }); }
    // the cap in his lap: its crown fallen in, a band, a peak, a badge that is a bell
    { const c = [chest[0] + .16, .285, chest[2] + .46], tilt = [.5, .35, -.12], cap = (mm, l, o) => s.add(put(mm, { rot: tilt, at: c }), l, o); cap(lathe([[.118, 0], [.12, .045], [.146, .075], [.144, .092], [.1, .096], [.05, .082], [0, .076]], 16, { hard: 70, squash: 1.12 }), 'cloth', { tint: wool }); cap(lathe([[.121, .004], [.1235, .038], [.121, .042]], 16, { squash: 1.12 }), 'cloth', { tint: [.4, .33, .2] }); cap(sheet((u, v) => { const a = lerp(-1.05, 1.05, u), d = lerp(.118, .185 - .03 * (a / 1.05) ** 2, v); return [sin(a) * d, .006 - v * .022, cos(a) * d * 1.12]; }, 8, 2), 'bark', { tint: [.16, .15, .15] }); cap(lathe([[.026, 0], [.021, .012], [.013, .03], [0, .036]], 7, { squash: .5 }), 'iron', { at: [0, .042, .134], tint: brass }); }
    // buttons down the coat
    for (const [x, y, z] of [[.1, .55, .2], [.115, .47, .215], [-.1, .55, .19], [-.115, .47, .2]]) s.add(put(lathe([[.013, 0], [.009, .006], [0, .008]], 7), { rot: [1.35, 0, 0] }), 'iron', { at: [chest[0] + x, y, chest[2] + z], tint: brass });
    return s.shade({ reach: .6 });
  },

  /* ------------------------------------------------------------------------------------------------ from the Street */
  // The way of the door from outside: three steps of the wall going in to it, a roll in every corner, three arches over them.
  // z = 0 is the front's plane, the door hangs 2.4 m behind; the sleeper lies in the arch once more.
  narthex_portal: levels(() => {
    const s = new Shape(), t = old(161, { foot: 2, soot: 9, runs: .8 }), step = [2.6, 3.15, 3.7, 4.25], deep = [-2.4, -1.85, -1.2, -.55, 0], A = 7.1, r = rng(162);
    for (const e of [-1, 1]) for (let k = 0; k < 4; k++) { const x = step[k], d = deep[k + 1] - deep[k];
      s.add(masonry({ x0: 0, x1: d, y0: 0, y1: A, seed: 170 + k * 3 + e, course: [.42, .6], long: [.65, .8], edge: .03 }), 'stone', { at: [e * x, 0, e < 0 ? deep[k + 1] : deep[k]], rot: [0, -e * PI / 2, 0], tint: t });
      if (k < 3) { const w = step[k + 1] - x; s.add(masonry({ x0: 0, x1: w, y0: 0, y1: A, seed: 180 + k * 3 + e, course: [.42, .6], long: [.55, .55], edge: .03 }), 'stone', { at: [e < 0 ? -x - w : x, 0, deep[k + 1]], tint: t });
        // the round shaft that stands in the corner, where no saint stands before it
        const cx = e * (x + w * .55), cz = deep[k + 1] + .2; s.add(lathe([[.2, 0], [.2, .5], [.16, .56], [.17, .64], [.125, .7]], sides(9), { hard: 50 }), 'stone', { at: [cx, 0, cz], tint: t }); s.add(cylinder(.125, A - 1.3, sides(9), { caps: false }), 'stone', { at: [cx, .7, cz], tint: t }); s.add(lathe([[.13, 0], [.16, .04], [.13, .08], [.16, .3], [.25, .46]], sides(9), { hard: 45 }), 'stone', { at: [cx, A - .62, cz], tint: t }); s.add(box(.56, .16, .56, worn(.04)), 'stone', { at: [cx, A - .16, cz - .04], tint: t }); } }
    for (let k = 0; k < 3; k++) { const R = step[k] + .33; s.add(voussoirs(R, step[k + 1] - step[k] + .04, deep[k + 2] - deep[k + 1] + .05, 17 + k * 4, 190 + k, { y: A, proud: .03 }), 'stone', { at: [0, 0, deep[k + 1] + .55], tint: t }); s.add(put(tube(bow(R + .02, R + .02, 0, 0, .1, sides(22)), sides(6)), { at: [0, A, deep[k + 1] + .55] }), 'stone', { tint: t }); }
    s.add(voussoirs(step[3] + .3, .62, .5, 27, 196, { y: A, proud: .06 }), 'stone', { at: [0, 0, .06], tint: t });
    // the lintel, and hands along its edge: they come out of the stone from the other side
    s.add(warp(split(box(5.5, .5, .6, worn(.03)), .8), (x, y, z) => [x, y + noise(x * 2, y, z, 163) * .02, z]), 'stone', { at: [0, A - .12, -2.1], tint: t });
    return s.shade({ reach: 1.6 });
  }),
  // The front of the church, 18 m high, as the rock has left it: a gable with a round window in it whose spokes are arms,
  // a row of sleepers under the ledge, and beside the way in a niche for a lantern (on its right, y = 1.2).
  narthex_front: levels(async () => {
    const s = new Shape(), t = old(201, { foot: 2.4, runs: 1, dark: .04 }), A = 7.1, R = 4.6, EYE = 14, RR = 1.55, r = rng(202), n1 = [6.75, 1.15, .5, 2.1];
    const gable = y => { const w = y < 12.2 ? 9.6 : lerp(8.2, .8, clamp((y - 12.2) / 6)), b = noise(y * 1.3, 1, 1, 203) * .5; return [-w - b * .6, w - max(0, y - 9) * .18 + b]; };
    const open = y => [...(w => w > 0 ? [[-w, w]] : [])(y < A ? 4.27 : under(R, A)(y)), ...(abs(y - EYE) < RR + .1 ? (w => [[-w, w]])(sqrt((RR + .1) ** 2 - (y - EYE) ** 2)) : []), ...(y > n1[1] ? (w => w > 0 ? [[n1[0] - w, n1[0] + w]] : [])(under(n1[2] + .05, n1[3])(y)) : [])];
    s.add(masonry({ x0: -9.6, x1: 9.6, y1: 18, seed: 204, ends: gable, open, course: [.6, .85], long: [1.1, 2.1], proud: .05, edge: .045, chip: .3 }), 'stone', { tint: t });
    // ledges
    for (const [y, w, d] of [[11.7, 9.3, .3], [.0, 9.7, .28]]) for (const e of [-1, 1]) for (let x = y ? 0 : R + .2; x < w - .2;) { const l = min(w - x, r.range(1.2, 2.4)); s.add(box(l - .03, y ? .28 : .5, d, worn(.06)), 'stone', { at: [e * (x + l / 2), y, d / 2 - .02 + r.range(-.03, .03)], rot: [0, 0, r.range(-.01, .01)], tint: t }); x += l; }
    const sleeper = less(without(headMesh({ eyes: 'shut', neck: false, gaunt: .8, mouth: .3 }, 500, .008), (x, y, z) => z < -.05), [78, 36, 20][far]); for (let k = 0; k < 15; k++) if (k !== 3 && k !== 11) s.add(sleeper, 'stone', { at: [(k - 7) * 1.22, 11.4, .1], rot: [.35, r.range(-.2, .2), r.range(-.15, .15)], scale: 1.9, tint: t });
    // the gable's edges, capped with long stones, some of them gone
    for (const e of [-1, 1]) for (let k = 0; k < 7; k++) { const a = k / 7, b = (k + .93) / 7, P = u => [e * lerp(e < 0 ? 8.9 : 7.6, .7, u), 12 + u * 5.7]; if (e > 0 && k === 1 || e < 0 && k === 5) continue; const [p, q] = [P(a), P(b)], l = hypot(q[0] - p[0], q[1] - p[1]); s.add(put(box(.5, l, .75, worn(.07)), { rot: [r.range(-.02, .02), 0, atan2(p[0] - q[0], q[1] - p[1]) + r.range(-.03, .03)] }), 'stone', { at: [p[0], p[1], -.1 + r.range(-.05, .05)], tint: t }); }
    // the window
    s.add(put(voussoirs(RR, .42, .7, 20, 205, { a1: 2 * PI, proud: .06 }), { at: [0, EYE, .05] }), 'stone', { tint: t }); s.add(face({ p: [], n: [], uv: [], i: [] }, Array.from({ length: 16 }, (_, k) => [cos(k / 16 * 2 * PI) * (RR + .06), EYE + sin(k / 16 * 2 * PI) * (RR + .06), -.6])), 'slate', { tint: [.22, .3, .32] });
    const arm = weld(await man('cinder', { upperarm_l: [0, 1, 0], lowerarm_l: [.06, 1, .05], hand_l: { aim: [0, 1, 0], twist: 60 } }, { scale: .95, keep: ['hand_l', 'lowerarm_l', 'upperarm_l'] })), lo = min(...arm.p.filter((_, k) => k % 3 === 1)), base = [0, 1, 2].map(q => { let v = 0, n = 0; for (let k = 0; k < arm.p.length; k += 3) if (arm.p[k + 1] < lo + .12) { v += arm.p[k + q]; n++; } return v / n; });
    const limb = boxUV(less({ ...arm, p: arm.p.map((v, k) => v - base[k % 3]) }, [110, 50, 30][far], .15)); for (let k = 0; k < 12; k++) { const a = k / 12 * 2 * PI + .13; s.add(limb, 'stone', { at: [cos(a) * (RR + .04), EYE + sin(a) * (RR + .04), -.22], rot: [0, 0, a + PI / 2], scale: k % 3 === 1 ? 1.24 : 1.42, tint: t }); }
    s.add(put(tube(Array.from({ length: 11 }, (_, k) => { const a = k / 10 * 2 * PI; return [cos(a) * .2, sin(a) * .2, 0, .045]; }), 5, { cap: false }), { at: [0, EYE, -.2] }), 'stone', { tint: t });
    // the lantern's niche
    s.add(inside(lathe([[n1[2], 0], [n1[2], n1[3] - n1[1]], [n1[2] * .72, n1[3] - n1[1] + .34], [0, n1[3] - n1[1] + .5]], 9, { from: PI / 2, sweep: PI, hard: 70 })), 'wall', { at: [n1[0], n1[1], 0], tint: (...a) => mul(t(...a), .8) }); s.add(voussoirs(n1[2], .24, .1, 7, 206, { y: n1[3], proud: .05 }), 'stone', { at: [n1[0], 0, .06], tint: t }); s.add(box(1.5, .16, 1.2, worn(.04)), 'stone', { at: [n1[0], n1[1] - .14, -.1], tint: t });
    // the finial: a hand, held open to the vault
    s.add(put(boxUV(less({ ...arm, p: arm.p.map((v, k) => v - base[k % 3]) }, [160, 70, 40][far], .15)), { scale: 2.2 }), 'stone', { at: [.0, 17.6, -.2], tint: t }); s.add(lathe([[.5, 0], [.42, .3], [.24, .5], [.2, .8]], 8), 'stone', { at: [0, 17.1, -.25], tint: t });
    return s.shade({ reach: 2 });
  }),
  // The hill round the church: walls of wet rock 17 m long that overlap at their ends, cut off at the back.
  narthex_cliff_a: () => cliff(211, 18.5), narthex_cliff_b: () => cliff(223, 15.5), narthex_cliff_c: () => cliff(237, 20),
  // What hangs over the gable: the same rock, only as high as is seen above the church. Its foot is in the air.
  narthex_crest: () => cliff(251, 11, 1900),

  // A pew that was thrown: one end split off, a slat gone from its back.
  narthex_pew() {
    const s = new Shape(), r = rng(260), t = (x, y, z) => mul([1.25, 1.02, .78], .95 + noise(x * 2.2, y * 3, z * 3, 261) * .3 - smooth(.25, 0, y) * .3), O = { tint: t };
    const end = [[-.3, 0], [.3, 0], [.3, .08], [.26, .12], [.24, .44], [.27, .52], [.22, .6], [.08, .6], [.02, .66], [-.05, .92], [-.12, .98], [-.2, .96], [-.23, .88], [-.24, .12], [-.3, .08]];
    s.add(put(extrude(end, .07, { bevel: .012 }), { rot: [0, -PI / 2, 0] }), 'planks', { at: [-1.12, 0, 0], ...O }); s.add(put(extrude(end.map(([x, y]) => [x, min(y, .7 + x * .4)]), .07, { bevel: .012 }), { rot: [0, -PI / 2, .13] }), 'planks', { at: [1.13, 0, .02], ...O });
    s.add(box(2.22, .045, .43, .012, { along: [1, 0, 0] }), 'planks', { at: [0, .42, .04], ...O }); s.add(box(2.2, .14, .03, .008, { along: [1, 0, 0] }), 'planks', { at: [0, .28, .2], ...O });
    for (const [y, x, l, a] of [[.52, 0, 2.2, 0], [.66, -.42, 1.35, .05], [.82, .02, 2.2, -.012]]) s.add(box(l, .11, .03, .008, { along: [1, 0, 0] }), 'planks', { at: [x, y, -.17 - (y - .5) * .12], rot: [-.1, 0, a], ...O });
    s.add(box(2.18, .035, .16, .01, { along: [1, 0, 0] }), 'planks', { at: [0, .1, .28], rot: [r.range(-.2, .2), 0, .02], ...O });
    return s.shade({ reach: .7 });
  },

  // The floor: gravestones laid edge to edge and walked on for a thousand years. On some a sleeper can still be made out.
  narthex_floor_a: () => floorBay(1), narthex_floor_b: () => floorBay(2)
};

/* ---------------------------------------------------------------- the dead */
// Flesh gone to stone: pale lime over grey, dark in the hollows, blackened hands and mouths.
const husk = seed => old(seed, { base: [1.02, 1, .94], foot: .5, runs: .7, dark: .04 });
// Lime that has run off them and set: a low puddle of stone, w x l metres.
const ooze = (w, l, h, seed) => boxUV(inside(sheet((u, v) => { const a = u * 2 * PI, d = v; const k = 1 + noise(cos(a) * 2, sin(a) * 2, 0, seed) * .22; return [sin(a) * d * w * .5 * k, h * (1 - d ** 3) + noise(sin(a) * d * 3, cos(a) * d * 3, 1, seed) * h * .5 * (1 - d) - d ** 4 * .02, cos(a) * d * l * .5 * k]; }, 14, 4, { double: false })));
async function crowd(side) {
  const s = new Shape(), t = husk(130 + side * 7);
  const reach = (l, r, o = {}) => ({ pelvis: { turn: [12, 180 + (o.yaw || 0), o.roll || 0] }, spine_02: { turn: [-6, 0, 0] }, upperarm_l: l[0], lowerarm_l: l[1], hand_l: { aim: [0, 1, -.35], twist: 90 }, upperarm_r: r[0], lowerarm_r: r[1], hand_r: { aim: [0, 1, -.35], twist: -90 }, thigh_l: [-.12, -1, o.stride ?? -.25], calf_l: [0, -1, .2], thigh_r: [.14, -1, -(o.stride ?? -.25)], calf_r: [0, -1, .42], Head: { turn: o.head || [-20, 0, 0] } });
  // [creature, scale, x, y, z, pose]: against the wall and the door first, those who climbed on them after, those who gave up last
  const list = side ? [
    ['cinder', .95, .1, 0, .42, reach([[-.35, 1, -.3], [.1, 1, -.3]], [[.5, .9, -.3], [-.1, 1, -.25]], { roll: 5 })],
    ['lurker', .97, .82, 0, .5, reach([[-.6, .75, -.3], [-.3, 1, -.2]], [[.3, 1, -.2], [.1, 1, -.4]], { head: [-32, 60, 0], roll: 6 })],
    ['cinder', .92, .42, .98, .5, reach([[-.5, .9, -.2], [-.5, .8, -.2]], [[.2, 1, -.35], [0, 1, -.3]], { roll: -10, stride: -.6, head: [-30, 10, 0] })],
    ['follower', .95, 1.5, 0, .72, reach([[-.9, .5, -.1], [-.8, .7, -.3]], [[.4, .3, .8], [-.2, 1, .1]], { yaw: -30, roll: 9 })],
    ['lurker', .92, -.42, -.3, 1.0, { pelvis: { turn: [26, 190, 0] }, thigh_l: [-.25, -.75, -.5], calf_l: [-.05, -.12, 1], thigh_r: [.2, -.95, .12], calf_r: [.05, -.1, 1], upperarm_l: [-.2, .9, -.6], lowerarm_l: [.1, 1, -.4], upperarm_r: [.4, .6, -.8], lowerarm_r: [0, 1, -.3], Head: { turn: [-40, 20, 0] } }],
    ['cinder', .92, .62, 0, 1.12, reach([[-.45, .75, -.6], [-.1, .8, -.7]], [[.2, .8, -.7], [0, 1, -.5]], { yaw: 14, roll: -4, head: [-8, 26, 0], stride: -.5 })],
    ['cinder', .92, 1.35, -.52, 1.6, { pelvis: { turn: [-10, 20, 0] }, spine_02: { turn: [16, 0, 0] }, spine_03: { turn: [18, 0, 8] }, Head: { turn: [24, 10, 0] }, thigh_l: [.35, .55, 1], calf_l: [.1, -1, .25], thigh_r: [-.3, -.05, 1], calf_r: [-.1, -.1, 1], upperarm_l: [.4, -.6, .7], lowerarm_l: [-.6, .5, .6], upperarm_r: [-.5, -1, .1], lowerarm_r: [-.3, -.6, .7] }]
  ] : [
    ['lurker', .98, -.15, 0, .42, reach([[-.25, 1, -.3], [.1, 1, -.35]], [[.65, .8, -.2], [.1, 1, -.2]], { head: [-34, -30, 0], roll: -5 })],
    ['cinder', .95, -.85, 0, .5, reach([[-.5, .9, -.2], [-.1, 1, -.3]], [[.7, .7, -.2], [.5, .9, -.2]], { roll: -7, head: [-16, -50, 0] })],
    ['cinder', .94, -.35, 1.02, .5, reach([[-.1, 1, -.4], [.1, 1, -.2]], [[.75, .7, -.2], [.6, .8, -.3]], { roll: 12, stride: -.7, head: [-34, -20, 0] })],
    ['follower', .95, -1.55, 0, .7, reach([[-.6, .4, .6], [.2, 1, .0]], [[.85, .5, -.2], [.7, .8, -.2]], { yaw: 24, roll: -8 })],
    ['cinder', .92, .42, -.26, .95, { pelvis: { turn: [30, 172, 0] }, thigh_l: [-.2, -.8, -.45], calf_l: [-.05, -.12, 1], thigh_r: [.25, -.95, .1], calf_r: [.05, -.1, 1], upperarm_l: [-.35, .8, -.7], lowerarm_l: [.05, 1, -.3], upperarm_r: [.2, .75, -.7], lowerarm_r: [.05, 1, -.4], Head: { turn: [-38, -14, 0] } }],
    ['follower', .93, -.7, 0, 1.15, reach([[-.3, .8, -.6], [0, 1, -.5]], [[.5, .6, -.6], [.3, 1, -.4]], { yaw: -16, roll: 6, head: [-6, -30, 0], stride: .4 })],
    ['lurker', .92, -1.4, -.5, 1.65, { pelvis: { turn: [-24, -30, 0] }, spine_03: { turn: [-8, 0, 0] }, Head: { turn: [-26, -8, 14] }, thigh_l: [.3, .4, 1], calf_l: [.1, -1, .4], thigh_r: [-.5, .02, 1], calf_r: [-.2, -.08, 1], upperarm_l: [.7, -.7, .1], lowerarm_l: [.2, -.7, .7], upperarm_r: [-.7, -.6, .3], lowerarm_r: [.2, .5, 1] }]
  ];
  for (const [name, k, x, y, z, pose] of list) { const m = await man(name, pose, { scale: k }), lowest = min(...m.p.filter((_, q) => q % 3 === 1)); s.add(boxUV(less(m, 830, .1)), 'stone', { at: [x, y > .5 ? k + y : -lowest - .02, z], tint: t }); }
  s.add(ooze(3.8, 2.8, .16, 150 + side), 'stone', { at: [side ? .75 : -.75, 0, 1], tint: t });
  return s.shade({ reach: .9 });
}
// A field meshed in a cube `r` to either side of a point.
const S2 = (f, c, r, cell) => carve(f, c.map(v => v - r), c.map(v => v + r), cell, 0);

/* ---------------------------------------------------------------- the door */
// Bronze: brown where it lies in, green where the damp stood, bright where hands have gone over it.
const bronze = (seed, rub = () => 0) => (x, y, z, nx, ny, nz) => { const n = fbm(x * 1.6, y * 1.6, z * 3, seed), m = noise(x * 9, y * 7, z * 9, seed + 1), high = smooth(.02, .16, z) * .5 + smooth(-.2, .9, nz) * .15; let c = mul([1.02, 1, .6], .66 + high * .85 + m * .1); c = mix3(c, [.44, .82, .7], clamp(smooth(.05, .5, n + m * .2 - high * .5) * .62 + smooth(.9, 0, y) * .2)); return mix3(c, [2.3, 2.05, 1.05], clamp(rub(x, y, z) * smooth(.03, .14, z)) * .75); };
// A figure cast flat against its ground: the half that looks at one, pressed to `flat` of its depth.
const cast = (m, count, { flat = .5, back = -.06 } = {}) => { const w = without(weld(m), (x, y, z, nx, ny, nz) => nz < -.35); return less({ ...w, p: w.p.map((v, k) => k % 3 === 2 ? max(back, v * flat) : v) }, count, .1); };
const KNEEL = { spine_02: { turn: [14, 0, 0] }, Head: { turn: [26, 0, 0] }, thigh_l: [.1, -.5, .8], calf_l: [.02, -.3, -1], thigh_r: [-.1, -.9, .3], calf_r: [0, -.16, -1], upperarm_l: [.2, -.4, 1], upperarm_r: [-.2, -.4, 1], lowerarm_l: [-.2, .7, .8], lowerarm_r: [.2, .7, .8] };
async function leaf(e) {
  const s = new Shape(), W = 2.6, H = 7, L = e > 0, M = 1.98, MID = 3.32, R = 1.02, r = rng(L ? 5 : 6), X = x => e * x, rub = (x, y) => smooth(.9, .1, abs(y - 1.35)) * smooth(1.2, .1, W - abs(x)) * .9 + smooth(.5, .1, hypot(W - abs(x), y - MID) - .5) * .5, t = bronze(L ? 101 : 111, rub);
  const at = (m, o = {}) => s.add(m, 'iron', { tint: t, ...o }), side = m => L ? m : put(m, { rot: [0, PI, 0] });
  // plate, frame, the strips between the fields, ropes along them
  at(box(W - .02, H - .03, .12, .02), { at: [X(W / 2), .02, 0] });
  const bar = (x0, x1, y0, y1, z = .1) => at(without(put(box(x1 - x0, y1 - y0, .1, .022), {}), (x, y, z, nx, ny, nz) => nz < -.5), { at: [X((x0 + x1) / 2), y0, z] });
  bar(.02, .2, .03, H - .03); bar(W - .1, W - .012, .03, H - .03, .085); for (const [a, b] of [[.03, .24], [1.86, 2.04], [4.66, 4.84], [H - .2, H - .03]]) bar(.2, W - .1, a, b);
  for (const y of [.27, 1.83, 2.07, 4.63, 4.87, H - .23]) at(tube([[X(.2), y, .085, .02], [X(W - .1), y, .085, .02]], 5, { cap: false }));
  // sleepers' heads where the strips cross
  const boss = cast(headMesh({ eyes: 'shut', neck: false, gaunt: .6, old: 0 }, 260, .008), 66, { flat: .8, back: -.02 }); for (const y of [.13, 1.95, 4.75, H - .12]) for (const x of [.11, 1.3]) at(boss, { at: [X(x), y, .15], rot: [0, 0, r.range(-.12, .12)], scale: .92 });
  // the middle: the ribs, the Heart cut in two by the gap, its vessels to the four corners, those who kneel to it
  const seam = W - .015, heart = (() => { const f = S.rough(S.blend(.12, S.ellipsoid([.62, .8, .36], [.05, -.02, 0]), S.ellipsoid([.4, .42, .3], [-.32, .3, .02]), S.ellipsoid([.36, .4, .3], [.36, .34, .02]), S.limb([-.12, .5, .05], [-.3, 1.05, 0], .15, .12), S.limb([.14, .55, .05], [.2, 1.12, 0], .17, .13), S.limb([.38, .4, .05], [.75, .72, 0], .11, .08), S.limb([0, -.5, .1], [.0, -.98, .02], .3, .08), S.limb([-.45, .1, .12], [.18, -.6, .3], .05, .035), S.limb([.42, .2, .14], [-.02, -.45, .32], .045, .03), S.limb([.1, -.1, .36], [-.4, -.35, .22], .035, .02)), .035, .13, 9); return less(without(carve(f, [-1.1, -1.2, -.1], [1.1, 1.3, .6], .035, 0), (x, y, z, nx, ny, nz) => z < -.02), 900, .16); })();
  // (what lies beyond the gap is drawn back onto it)
  { const m = weld(heart), p = m.p.slice(); for (let k = 0; k < p.length; k += 3) { p[k] = L ? min(p[k], 0) : max(p[k], 0); p[k + 2] = max(-.02, p[k + 2] * .8); } const half = compact({ ...m, p, i: m.i.filter((_, q) => { const f = floor(q / 3) * 3; return p[m.i[f] * 3] || p[m.i[f + 1] * 3] || p[m.i[f + 2] * 3]; }) }); at(boxUV(normals(half, 50)), { at: [X(seam), MID, .08] }); }
  for (let k = 0; k < 6; k++) { const a = lerp(-1.18, 1.18, k / 5), l = lerp(1.95, 1.5, abs(a) / 1.18), pts = Array.from({ length: 5 }, (_, q) => { const u = q / 4, d = lerp(R * .55, l, u); return [X(seam - cos(a) * d), MID + sin(a) * d * .92 + sin(u * PI) * .06, .06 + sin(u * PI) * .1, lerp(.055, .024, u)]; }); at(tube(pts, 5)); }
  for (const [y1, sway] of [[4.5, .2], [2.2, -.16]]) { const pts = Array.from({ length: 8 }, (_, q) => { const u = q / 7; return [X(lerp(seam - .45, .3, u)), lerp(MID + (y1 > MID ? .55 : -.5), y1, u) + sin(u * PI * 2) * sway * .5, .09, lerp(.075, .03, u)]; }); at(tube(pts, 6)); }
  const adore = await man('cinder', KNEEL, { scale: .5 }); for (const [x, y, k] of [[.52, 2.52, 1.06], [.62, 3.5, .8]]) at(boxUV(cast(put(adore, { rot: [0, X(1.25), 0] }), 280)), { at: [X(x), y, .1], scale: k });
  // the vessel that runs from the Heart down to the lock
  at(tube(Array.from({ length: 7 }, (_, q) => { const u = q / 6; return [X(seam - .05 - sin(u * PI) * .07), lerp(MID - .8, 1.5, u), .1, .045]; }), 6));

  if (L) {
    // the body: it lies curled under the line of the hill, and people as small as nails stand on top
    const giant = await man('cinder', { pelvis: { turn: [0, 0, 78] }, spine_01: { turn: [0, 0, -10] }, spine_02: { turn: [0, 0, -16] }, spine_03: { turn: [0, 0, -16] }, neck_01: { turn: [0, 0, -14] }, Head: { turn: [10, 30, -22] }, thigh_l: [.75, .5, .3], calf_l: [.2, -1, .1], foot_l: [.8, -.3, .3], thigh_r: [.95, .12, .4], calf_r: [-.35, -.8, .2], foot_r: [.7, -.4, .2], upperarm_l: [.6, -.5, .5], lowerarm_l: [-.9, -.35, .3], upperarm_r: [-.1, -.7, .6], lowerarm_r: [-1, .1, .2] }, { scale: 1.06 });
    at(boxUV(cast(giant, 900, { flat: .62 })), { at: [1.55, 5.38, .1], tint: t });
    at(tube(Array.from({ length: 11 }, (_, k) => { const u = k / 10; return [lerp(.22, 2.48, u), 5.15 + sin(u * PI) ** .8 * 1.12 + noise(u * 7, 0, 0, 3) * .07, .07, .035]; }), 5));
    const small = await man('follower', { upperarm_l: [.5, 1, .2], upperarm_r: [-.3, -1, .3] }, { scale: .15 }); for (const [x, y] of [[.95, 6.18], [1.22, 6.31], [1.45, 6.33], [1.86, 6.18]]) at(boxUV(cast(small, 50)), { at: [x, y + .13, .1], rot: [0, r.range(-.6, .6), 0] });
    // the bells: three men and a rope, the bell already off the ground
    at(lathe([[.33, -.03], [.42, -.03], [.42, .03], [.33, .15], [.26, .36], [.22, .56], [.13, .65], [0, .67]], 12, { from: -PI / 2, sweep: PI, hard: 35, squash: .6 }), { at: [1.86, .72, .07] }); at(put(tube(bow(.33, .33, 0, 0, .014, 8), 4), {}), { at: [1.86, 1.42, .1], scale: [.3, .5, 1] });
    at(tube([[1.86, 1.55, .12, .016], [1.7, 1.77, .12, .016], [.9, 1.42, .16, .016], [.42, .92, .16, .016]], 4));
    for (const [k, x, lean] of [[0, .48, -34], [1, .84, -26], [2, 1.2, -18]]) { const hauler = await man('cinder', { pelvis: { turn: [0, 0, -lean * .9] }, thigh_l: [.6, -1, .3], calf_l: [-.1, -1, 0], thigh_r: [-.1, -1, .1], calf_r: [.2, -1, .1], upperarm_l: [.8, .5 + k * .1, .3], lowerarm_l: [.5, .9, .1], upperarm_r: [.6, .2, .6], lowerarm_r: [.9, .8, .1], Head: { turn: [0, 40, 0] } }, { scale: .56 }); at(boxUV(cast(hauler, 290)), { at: [x, .82, .1] }); }
  } else {
    // the descent: down the stair in the hill they come, each with a light, each smaller than the one before him
    for (let k = 0; k < 7; k++) at(box(.34, .06, .12, .012), { at: [-(.36 + k * .33), 4.92 + k * .2, .09] }); const T = { tint: [3, 2.1, .9], glow: .12 };
    for (let k = 0; k < 6; k++) { const m = await man(k % 2 ? 'follower' : 'cinder', { spine_03: { turn: [12, 0, 0] }, Head: { turn: [18, 0, 0] }, thigh_l: [.05, -1, k % 2 ? .35 : -.2], thigh_r: [-.05, -1, k % 2 ? -.2 : .4], upperarm_r: [-.2, -.5, .7], lowerarm_r: [0, .55, 1], upperarm_l: [.2, -.8, .3] }, { scale: lerp(.5, .33, k / 5) }), g = lerp(.5, .33, k / 5), x = -(.4 + k * .34), y = 4.98 + k * .2; at(boxUV(cast(put(m, { rot: [0, 1.15, 0] }), 165)), { at: [x, y + g * .98, .11] }); const h = m.at('hand_r'); s.add(lathe([[0, 0], [.013, .02], [0, .055]], 4), 'iron', { at: [x + h[2] * .9 + .03, y + g * .98 + h[1] + .06, .2], ...T }); }
    // the climb: over one another, toward nothing
    const climb = [[-.5, .82, .3, 20], [-.95, .74, .33, -14], [-1.42, .88, .32, 10], [-1.9, .76, .32, -22], [-.78, 1.25, .28, -8], [-1.62, 1.32, .28, 16], [-1.2, 1.46, .26, 0]];
    for (const [k, [x, y, g, roll]] of climb.entries()) { const u = r.range(-.2, .2), m = await man(k % 3 === 1 ? 'lurker' : 'cinder', { pelvis: { turn: [0, 180, roll] }, upperarm_l: [-.35 + u, 1, -.1], lowerarm_l: [.1, 1, -.25], upperarm_r: [.6, .7 + u, -.1], lowerarm_r: [.2, 1, -.25], thigh_l: [-.6, -.5, -.3], calf_l: [.1, -1, 0], thigh_r: [.35, -1, 0], calf_r: [.05, -1, .15], Head: { turn: [-24, 20 * (k % 2 ? 1 : -1), 0] } }, { scale: g * 1.5 }); at(boxUV(cast(m, 155)), { at: [x, y, .11 + (k > 3 ? .05 : 0)] }); }
    // the lock: a plate worn bright, the way in for the key, and something that shines behind it
    at(box(.27, .5, .05, .02), { at: [-(W - .2), 1.02, .15], tint: (...a) => mix3(t(...a), [1.9, 1.7, .9], .6) }); at(tube(bow(.05, .05, 0, 0, .012, 8, -.4, PI + .4), 5), { at: [-(W - .2), 1.33, .185], tint: [2, 1.4, .6] });
    s.add(put(cylinder(.032, .012, 8), { rot: [PI / 2, 0, 0] }), 'iron', { at: [-(W - .2), 1.33, .172], tint: [6, 3.1, .9], glow: 1 }); s.add(box(.022, .09, .012), 'iron', { at: [-(W - .2), 1.235, .178], tint: [6, 3.1, .9], glow: 1 });
  }
  // the hands: they were left on the bronze when the rest fell away
  const pale = old(120 + e, { base: [1.02, 1, .94], foot: -9, runs: .4, dark: .05 }), palm = weld(await man('cinder', { upperarm_l: [0, 1, 0], lowerarm_l: [0, 1, -.12], hand_l: { aim: [0, 1, -.2], twist: L ? 96 : 84 } }, { scale: .92, keep: ['hand_l', 'lowerarm_l'] })), c = [0, 0, 0]; for (let k = 0; k < palm.p.length; k += 3) for (let q = 0; q < 3; q++) c[q] += palm.p[k + q] / (palm.p.length / 3);
  const print = boxUV(less({ ...palm, p: palm.p.map((v, k) => v - c[k % 3]) }, 125, .2)); for (const [x, y, roll, k] of L ? [[2.05, 1.62, .3, 1], [1.5, 1.92, -.25, .95], [.75, 1.5, .5, 1.04], [2.32, 2.28, -.1, .9]] : [[1.75, 1.7, -.4, 1], [2.28, 2.02, .12, .95], [.9, 1.86, -.2, 1.05]]) s.add(print, 'stone', { at: [X(x), y, .2], rot: [-.1, 0, roll], scale: k, tint: pale });
  // the side toward the Street: plain fields, a ring in a sleeper's mouth
  for (const [a, b] of [[.03, .24], [2.3, 2.46], [4.55, 4.71], [H - .2, H - .03]]) at(put(without(box(W - .04, b - a, .08, .02), (x, y, z, nx, ny, nz) => nz < -.5), { rot: [0, PI, 0] }), { at: [X(W / 2), a, -.08] }); for (const x of [.11, W - .11]) at(put(without(box(.18, H - .06, .08, .02), (x, y, z, nx, ny, nz) => nz < -.5), { rot: [0, PI, 0] }), { at: [X(x), .03, -.075] });
  const knock = cast(headMesh({ eyes: 'shut', mouth: .3, neck: false, gaunt: 1 }, 900), 170, { flat: .8, back: -.01 }); at(knock, { at: [X(W - .55), 1.62, -.05], rot: [0, PI, 0], scale: 2, tint: bronze(131, () => .4) }); at(put(tube(Array.from({ length: 15 }, (_, k) => { const a = k / 14 * 2 * PI; return [sin(a) * .17, cos(a) * .17, 0, .017]; }), 5, { cap: false }), { at: [X(W - .55), 1.32, -.27] }), { tint: [1.8, 1.3, .65] });
  return s.shade({ reach: .5, ground: false, dark: .3 });
}

function saint(kind) {
  const s = new Shape(), t = old(90 + kind, { foot: .3, runs: .9, dark: .06 }), seed = 91 + kind, B = S.blend, Y = 2.02, pair = f => (x, y, z) => f(abs(x), y, z);
  const face1 = S.move(head([{ eyes: 'bound', beard: .9, gaunt: .7, old: 1 }, { eyes: 'gone', gaunt: 1, old: 1, mouth: .22 }, { eyes: 'shut', gaunt: .8, hair: 1 }][kind]), [0, Y, .035], kind === 1 ? .18 : 0, kind === 2 ? .34 : .16, kind === 0 ? .1 : 0, 1.12);
  // the robe: a narrow column of cloth, deep pleats falling from the girdle, small folds slung across the chest
  const robe = (x, y, z) => {
    const u = clamp(y / 1.78), rx = lerp(.255, .19, smooth(0, .55, u)) + .04 * smooth(.7, .93, u) - .15 * smooth(.95, 1.06, u), rz = lerp(.2, .125, smooth(0, .6, u)) + .015 * smooth(.62, .85, u) - .06 * smooth(.95, 1.05, u), a = atan2(x / rx, z / rz), k = hypot(x / rx, z / rz), low = smooth(1.22, 1.08, y), w = noise(a * 1.6, y * .7, seed, seed);
    const pleat = (abs(sin(a * 7.5 + w * 1.3)) ** .6 - .55) * .026 * low * lerp(.7, 1.2, smooth(1, 0, y)) + sin(y * 46 + abs(x) * 38 * (y > 1.45 ? 1 : -.6) + w * 3) * .0065 * smooth(1.2, 1.3, y) * smooth(1.76, 1.66, y);
    return max((k - 1) * min(rx, rz) * .85 - pleat, y - 1.82, .06 - y);
  };
  const elbow = [[.25, 1.3, .03], [.25, 1.28, .03], [.27, 1.5, .16]][kind], wrist = [[.1, 1.4, .235], [.07, 1.36, .22], [.085, 1.93, .175]][kind];
  const sleeve = pair(S.blend(.03, S.limb([.19, 1.68, 0], elbow, .068, .062), S.limb(elbow, wrist, .062, .05), kind === 2 ? S.limb([.24, 1.5, .15], [.23, 1.16, .12], .055, .03) : S.limb([.2, 1.3, .12], [.19, .84, .12], .06, .032)));
  // hands: a palm, four fingers and a thumb each
  const digit = (a, b, c, r) => S.union(S.limb(a, b, r, r * .92), S.limb(b, c, r * .92, r * .7));
  const hand = kind === 2 ? pair(S.union(B(.012, S.limb([.08, 1.93, .18], [.05, 1.985, .195], .026, .03), S.limb([.04, 1.965, .19], [.07, 1.985, .185], .02)), ...[0, 1, 2, 3].map(k => digit([.034 + k * .017, 1.995, .196 - k * .004], [.026 + k * .019, 2.04, .187 - k * .007], [.018 + k * .021, 2.085, .163 - k * .009], .0095))))
    : pair(S.union(B(.012, S.limb([wrist[0], wrist[1], wrist[2] - .01], [wrist[0] - .035, wrist[1] + .02, wrist[2] + .035], .026, .03)), ...[0, 1, 2, 3].map(k => digit([wrist[0] - .03, wrist[1] - .012 + k * .019, wrist[2] + .055], [wrist[0] - .065, wrist[1] - .014 + k * .019, wrist[2] + .066], [wrist[0] - .095, wrist[1] - .014 + k * .018, wrist[2] + .052], .0098)), S.limb([wrist[0] - .02, wrist[1] + .05, wrist[2] + .03], [wrist[0] - .06, wrist[1] + .068, wrist[2] + .03], .011, .008)));
  const holds = kind === 0 ? S.union(S.cut(S.ellipsoid([.125, .07, .1], [0, 1.45, .27]), S.ellipsoid([.108, .06, .085], [0, 1.49, .27]), S.box([.3, .1, .3], [0, 1.56, .27])), S.sphere(.027, [-.034, 1.452, .285]), S.sphere(.027, [.036, 1.45, .275])) : kind === 1 ? S.blend(.008, S.cylinder(.012, 1.36, 1.5, [0, .29]), S.cut(S.limb([0, 1.31, .29], [0, 1.2, .29], .045, .085), S.limb([0, 1.28, .29], [0, 1.08, .29], .035, .08), S.box([.3, .1, .3], [0, 1.09, .29]))) : null;
  const hem = S.union(...[-1, 1].map(e => S.ellipsoid([.05, .035, .1], [e * .09, .1, .17]))), mantle = S.cut(B(.03, S.ellipsoid([.27, .17, .17], [0, 1.64, -.03]), S.ellipsoid([.1, .1, .1], [0, 1.78, -.01])), S.ellipsoid([.1, .3, .12], [0, 1.52, .15]));
  const f = S.union(B(.018, S.union(B(.022, robe, mantle, sleeve), hem), S.cylinder(.27, 0, .075, [0, .02], .02)), face1, hand, ...(holds ? [holds] : []));
  s.add(boxUV(less(carve(f, [-.36, 0, -.27], [.36, 2.24, .42], .0125, 0, { floor: true }), 2900, .16)), 'stone', { tint: t });
  return s.shade({ reach: .7 });
}

function vaultBay(broken) {
  const s = new Shape(), n = 20, H = RISE, t = old(broken ? 47 : 43, { foot: -9, soot: 2.2, runs: .9 }), hx = NAVE, hz = BAY / 2, HOLE = [.9, -.5, 1.45];
  const up = (x, z) => max(sqrt(max(0, 1 - (x / hx) ** 2)), sqrt(max(0, 1 - (z / hz) ** 2))) * H;
  const gap = (x, z) => hypot(x - HOLE[0], z - HOLE[1]) - HOLE[2] - noise(x * 1.7, z * 1.7, 3, 48) * .42 - noise(x * 5, z * 5, 3, 49) * .14;
  const P = (i, j) => { const u = i / n * 2 - 1, v = j / n * 2 - 1, x = sin(u * PI / 2) * hx, z = sin(v * PI / 2) * hz, d = noise(x * .8, z * .8, 1, 41) * .07 * min(1, up(x, z)); return [x, up(x, z) + .1 + d, z]; };
  const m = { p: [], n: [], uv: [], i: [] };
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const p = P(i, j); if (broken) { const g = gap(p[0], p[2]); if (abs(g) < .3) { const k = g / hypot(p[0] - HOLE[0], p[2] - HOLE[1]); p[0] -= (p[0] - HOLE[0]) * k; p[2] -= (p[2] - HOLE[1]) * k; } } if (i % n === 0) p[0] += sign(p[0]) * .16; if (j % n === 0) p[2] += sign(p[2]) * .16; m.p.push(...p); m.n.push(0, -1, 0);        // (its rim lies in the walls)
    const side = abs(i / n * 2 - 1) > abs(j / n * 2 - 1); m.uv.push(side ? p[2] : p[0], side ? asin(p[0] / hx) * 5 : asin(p[2] / hz) * 5); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1, falling = (i < n / 2) === (j < n / 2); for (const q of falling ? [[a, b, d], [a, d, c]] : [[a, b, c], [b, d, c]]) { if (broken) { const x = q.reduce((v, k) => v + m.p[k * 3], 0) / 3, z = q.reduce((v, k) => v + m.p[k * 3 + 2], 0) / 3; if (gap(x, z) < -.02) continue; } m.i.push(...q); } }
  s.add(normals(m, 50), 'wall', { tint: t });
  for (const e of [-1, 1]) for (const f of [-1, 1]) { const pts = []; for (let k = 0; k <= 12; k++) { const u = k / 12, a = sin(u * PI / 2), x = a * hx * e, z = a * hz * f; if (broken && gap(x, z) < .25) continue; pts.push([x, up(x, z) - .02, z, .13]); } if (pts.length > 1) { const rib = tube(pts, 6); s.add(rib, 'stone', { tint: t }); s.add(tube(pts.map(([x, y, z]) => [x, y - .12, z, .06]), 5), 'stone', { tint: t }); } }
  if (!broken) { s.add(put(headMesh({ eyes: 'gone', mouth: .9, gaunt: 1, neck: false, old: 1 }, 700, .007), { rot: [PI / 2, 0, 0], scale: 2.6 }), 'stone', { at: [0, H - .08, 0], tint: t }); s.add(lathe([[.24, -.02], [.36, .02], [.4, .1], [.34, .2]], 12, { hard: 50 }), 'stone', { at: [0, H - .16, 0], tint: t }); return s.shade({ reach: 1.6, ground: false }); }
  // round the hole: broken stones of the web, then the rock's own throat, going up to where the light comes from
  const r = rng(49); for (let k = 0; k < 26; k++) { const a = k / 26 * 2 * PI + r.range(-.08, .08); let d = HOLE[2]; for (let q = 0; q < 6; q++) d -= gap(HOLE[0] + cos(a) * d, HOLE[1] + sin(a) * d) * .8; const x = HOLE[0] + cos(a) * (d + .1), z = HOLE[1] + sin(a) * (d + .1); s.add(put(box(r.range(.3, .5), r.range(.2, .34), r.range(.24, .42), .02), { rot: [r.range(-.2, .2), -a + r.range(-.3, .3), r.range(-.2, .2)] }), 'stone', { at: [x, up(x, z) + r.range(-.02, .12), z], tint: t }); }
  s.add(warp(inside(lathe([[1.95, 0], [2.1, .8], [1.7, 1.7], [1.5, 2.6], [1.15, 3.4]], 14, { hard: 180, tile: 5 })), (x, y, z) => { const g = 1 + noise(x, y, z, 53) * .22; return [x * g, y, z * g]; }), 'rock', { at: [HOLE[0], H - .4, HOLE[1]], tint: (x, y) => mix3([1.1, 1.25, 1.25], [1.6, 2.4, 2.3], smooth(H, H + 3, y)), glow: (x, y) => smooth(H + .6, H + 3, y) * .55 });
  s.add(cylinder(1.35, .02, 12), 'bone', { at: [HOLE[0], H + 2.9, HOLE[1]], tint: [.62, 1.45, 1.5], glow: 1 });
  return s.shade({ reach: 1.4, ground: false });
}
const asin = v => Math.asin(clamp(v, -1, 1));

// A length of cliff, 17.5 m long: buttresses and clefts, lime that has run down them in curtains, a broken top leaning back.
function cliff(seed, H, count = 3000) {
  const s = new Shape(), W = 17.5, D = 7.5, nu = 64, nv = 52, top = x => H * (.86 + noise(x * .28, 0, 0, seed) * .16 + noise(x * .9, 0, 0, seed + 1) * .05);
  const m = sheet((u, v) => {
    const x = (u - .5) * W, end = smooth(.7, 1, abs(u - .5) * 2), k = min(1, v / .8), over = max(0, v - .8) / .2, h = top(x) * (1 - end * .16) * (1 - (1 - k) ** 1.08), y = h - over * 1.2;
    const cleft = ridged(x * .16, y * .05, seed, seed + 2, 3) * 1.7, ledge = noise(x * .3, y * .55, 3, seed + 3) * .8 + Math.abs(noise(x * .22, y * .33, 5, seed + 4)) * 1.1, run = (abs(sin(x * 2.3 + noise(x * .5, y * .12, 1, seed + 5) * 3)) ** .7 - .5) * .55 * smooth(-.1, .5, noise(x * .2, y * .1, 7, seed + 6)), fine = ridged(x * .7 + y * .22, y * .5, 2, seed + 7, 4) * .55;
    const back = end * end * (5 + noise(x * .4, y * .35, 9, seed + 11) * 2.4 + fine * 2);
    return [x - sign(x) * end * (.5 + noise(1, y * .45, x * .2, seed + 12) * 1.2), y - (v === 0 ? .15 : 0), -.9 + cleft + ledge * .7 + run + fine - k * k * 2.2 - back - over * D];
  }, nu, nv, { double: false });
  const thinned = boxUV(normals(less(m, count, .16), 38)), t = (x, y, z, nx, ny, nz) => { const n = fbm(x * .3, y * .3, z * .3, seed + 8), v = noise(x * 1.4, y * .13, 1, seed + 9), lime = smooth(.1, .55, v) * smooth(-.35, .25, n) * (1 - smooth(.4, .9, ny)); return mix3(mul([1.35, 1.42, 1.4], .72 + n * .35 + ny * .2), [2.7, 2.65, 2.4], lime * .7); };
  s.add(thinned, 'rock', { tint: t }); return s.shade({ reach: 4, dark: .22 });
}

function floorBay(seed) {
  const s = new Shape(), r = rng(seed * 91), hx = WALL - .05, hz = BAY / 2;
  const tone = () => { const g = r.range(.62, 1.02), w = r.range(-.05, .05); return [g * (1.02 + w), g, g * (.96 - w)]; };
  // Laid in rows along the nave; the middle row wide, the outer ones as they came.
  const rows = [[-hx, -5.88], [-5.86, -4.6], [-4.58, -3.45], [-3.43, -2.2], [-2.18, -1.02], [-1, 1], [1.02, 2.15], [2.17, 3.4], [3.42, 4.55], [4.57, 5.8], [5.82, hx]];
  for (const [from, to] of rows) {
    let z = -hz - r.range(0, .1); while (z < hz - .02) {
      const a = from + (abs(from) > 7 ? 0 : r.range(-.012, .014)), b = to - (abs(to) > 7 ? 0 : r.range(-.012, .014)), wide = b - a, l = abs(a + b) < .1 ? r.range(2.1, 2.6) : r.range(1.5, 2.25), e = hz - z - l < .8 ? hz : z + l, L = e - z, cx = (a + b) / 2, cz = (z + e) / 2, c = tone(), lie = [r.range(-.006, .006), 0, r.range(-.008, .008)], sink = r.range(-.006, .014);
      const mark = wide > .9 && r() < (abs(cx) < .1 ? .75 : .32) ? r.pick(['sleeper', 'sleeper', 'ring', 'skull']) : null, cracked = !mark && r() < .24;
      const walked = (x, zz) => cracked ? .008 : .016 * smooth(1.3, .2, abs(cx + x)) + .006 * noise((cx + x) * 1.3, (cz + zz) * 1.3, seed, 6);      // (hollowed along the middle, where all went)
      let m;
      if (mark) {
        const w2 = wide / 2 - .03, l2 = L / 2 - .03, nu = 14, nv = mark === 'sleeper' ? 30 : 18, form = relief(mark, w2, l2, r());
        m = sheet((u, v) => { const x = lerp(-w2, w2, u), q = lerp(l2, -l2, v); return [x, .062 + form(x / w2, q / l2) - walked(x, q), q]; }, nu, nv, { width: wide, height: L, double: false }); m = boxUV(less(m, mark === 'sleeper' ? 230 : 130, .9));
      } else { m = without(split(box(wide - .014, .064, L - .014, .014), 1.3), (x, y, z, nx, ny) => ny < -.5); m = warp(m, (x, y, q) => [x, y > .04 ? y - walked(x, q) : y, q]); }
      s.add(m, 'stone', { at: [cx, sink, cz], rot: lie, tint: (x, y, zz, nx, ny) => { const n = fbm(x * .7, 1, zz * .7, seed + 60), k = clamp(.86 + n * .32 + smooth(1.5, .2, abs(x)) * .14), h = mark ? clamp((y - .066) * 17, -.34, .5) : 0; return times(mix3(mul(c, k + h), [c[0] * .4, c[1] * .5, c[2] * .47], smooth(.2, .55, n) * .7), [1, 1, 1]); } });
      if (cracked) { const q = r.range(-.3, .3) * L, pts = Array.from({ length: 6 }, (_, k) => { const x = lerp(-wide / 2 + .02, wide / 2 - .02, k / 5), z1 = q + r.range(-.12, .12); return [x + cx, .067 + sink - walked(x, z1), cz + z1]; }); const g = { p: [], n: [], uv: [], i: [] }; for (let k = 0; k < 5; k++) { const [p, o] = [pts[k], pts[k + 1]], w = .012; face(g, [[p[0], p[1], p[2] + w], [o[0], o[1], o[2] + w], [o[0], o[1], o[2] - w], [p[0], p[1], p[2] - w]], [0, 0, -1]); } s.add(g, 'stone', { tint: [.12, .13, .13] }); }
      z = e;
    }
  }
  // the dark between them
  const bed = { p: [], n: [], uv: [], i: [] }; face(bed, [[-hx, .012, hz], [hx, .012, hz], [hx, .012, -hz], [-hx, .012, -hz]], [0, 0, -1]); s.add(split(bed, 2.5), 'earth', { tint: [.7, .7, .66] });
  return s.shade({ reach: .5, rays: 24, dark: .4 });
}
// What was cut on a gravestone, as feet have left it: metres above its ground at (u, v), -1..1 each way, v toward the feet.
function relief(kind, w, l, k) {
  const hump = (d, r) => { const t = clamp(1 - d / r); return t * t * (3 - 2 * t); }, edge = (u, v) => .014 * smooth(.8, .86, max(abs(u), 1 - (1 - abs(v)) * l / w)) * smooth(1, .97, max(abs(u), abs(v)));
  return (u, v) => {
    const x = u * w, y = v * l; let h = edge(u, v);
    if (kind === 'sleeper') { const a = -l * .66; h += .07 * hump(hypot(x / 1.05, y - a), .2) + .055 * hump(hypot(x / 1.6, max(0, abs(y - (a + .62)) - .34)), .24) * (1 + .25 * sin(x * 34) * smooth(a + .7, a + 1, y)) + .042 * hump(hypot(x / .95, max(0, abs(y - l * .36) - .3)), .24); h += .02 * hump(hypot(x, y - a - .58), .1) - .02 * hump(hypot(abs(x) - .045, y - a), .035); }
    if (kind === 'ring') h += .045 * hump(abs(hypot(x, y + l * .2) - w * .5), .08) + .026 * hump(hypot(x, y + l * .2), .12) + (y > -l * .2 + w * .5 ? .02 * hump(abs(x), .05) * smooth(.7, .6, v) : 0);
    if (kind === 'skull') h += .07 * hump(hypot(x, (y + l * .1) * .9), .24) + .03 * hump(hypot(x / 1, y - .16 + l * .1), .15) - .065 * hump(hypot(abs(x) - .075, y + l * .1 - .02), .062) + .022 * hump(hypot(max(0, abs(x) - .3), y - x * .5 - l * .42), .05) + .022 * hump(hypot(max(0, abs(x) - .3), y + x * .5 - l * .42), .05);
    return h;
  };
}

await build(parts);
