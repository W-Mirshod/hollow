// The Hollow: photo-scanned things for the plain. Each scan (hundreds of thousands of triangles) becomes a game part of
// a few hundred: cut free of its ground, turned and scaled, thinned, unwrapped anew, and everything the thinning lost is
// baked into a skin: relief as a normal map, crevices as shade, the photographs as colour, regraded to the plain's palette
// with moss and damp laid on. Parts that belong together share one skin.
//
//   node scripts/plain/scans.mjs [part|skin|rocks ...]  (a part is always built with the others of its skin; all of it: 5 minutes)
//
//   /home/user/plain-parts/<part>.glb                   what pack.mjs takes; three levels of detail
//   public/textures/plain/skin_<name>/{c,n}-{512,256}.webp   format of scripts/landscape/textures.mjs
//
// The second level wears the finest one's skin; the third is a shape of its own and has a small painting of its own in the
// same skin (the game shows it from 16 m on, on phones from 7 m: one flat colour would read as cardboard there).
//
// Needs, besides tools.mjs: mkdir -p ~/plain-tools/scans && cd ~/plain-tools/scans && npm init -y && npm i watlas
// Sources are kept in RAW_DIR; who made them: public/models/plain/CREDITS.html.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { THREE, BVH, MeshoptSimplifier, sharp, io, functions, TOOLS, RAW_DIR, REPO } from './tools.mjs';
import { TILE, Shape, write, normals, compact, boxUV, put, box, lathe, cylinder, extrude, sheet, split, warp, fbm, noise, clamp, lerp, smooth, rng } from './kit.mjs';

const UA = { 'User-Agent': 'HollowAssets/1.0' }, SIZE = 512, SKINS = path.join(REPO, 'public/textures/plain');
const V3 = THREE.Vector3, DEG = Math.PI / 180, lin = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, srgb = v => v <= .0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - .055;
const lum = c => c[0] * .2126 + c[1] * .7152 + c[2] * .0722;

/* ---------------------------------------------------------------- where scans come from */
async function download(url, file) {
  if (fs.existsSync(file) && fs.statSync(file).size > 100) return file;
  const r = await fetch(url, { headers: UA }); if (!r.ok) throw new Error(url + ' ' + r.status);
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.from(await r.arrayBuffer())); return file;
}
const repo = f => async () => path.join(REPO, 'public/models', f);
// Two sources kept with the scripts: the game itself no longer loads them.
const kept = f => async () => path.join(REPO, 'scripts/plain/sources', f);
// Objaverse keeps Sketchfab models under their id, in numbered folders.
const objaverse = (folder, id) => () => download(`https://huggingface.co/datasets/allenai/objaverse/resolve/main/glbs/${folder}/${id}.glb`, path.join(RAW_DIR, 'objaverse', id, id + '.glb'));
const polyhaven = (id, res = '2k') => async () => {
  const dir = path.join(RAW_DIR, 'polyhaven', id), list = path.join(dir, 'files.json'), main = path.join(dir, id + '.gltf');
  const f = JSON.parse(fs.readFileSync(await download('https://api.polyhaven.com/files/' + id, list), 'utf8')).gltf[res].gltf;
  for (const [k, v] of Object.entries(f.include)) await download(v.url, path.join(dir, k));
  return download(f.url, main);
};

// Reads a scan: { P, N, U (v down, as glTF has it), I, M (material of each triangle), tex: [{ color, normal, rough }] }
const cache = new Map();
async function read(source, keep, max) {
  const file = await source(), key = file + keep + max; if (cache.has(key)) return cache.get(key);
  const doc = await io().read(file); if (doc.getRoot().listExtensionsUsed().some(e => /SpecularGloss/.test(e.extensionName))) await doc.transform(functions.metalRough());
  const P = [], N = [], U = [], I = [], M = [], mats = [], v = new V3(), e = [], re = keep && new RegExp(keep);
  for (const n of doc.getRoot().listNodes()) {
    const m = n.getMesh(); if (!m || re && !re.test(n.getName())) continue;
    const W = new THREE.Matrix4().fromArray(n.getWorldMatrix()), Q = new THREE.Matrix3().getNormalMatrix(W);
    for (const p of m.listPrimitives()) {
      const a = p.getAttribute('POSITION'), b = p.getAttribute('NORMAL'), t = p.getAttribute('TEXCOORD_0'), base = P.length / 3; let mi = mats.indexOf(p.getMaterial()); if (mi < 0) mi = mats.push(p.getMaterial()) - 1;
      for (let k = 0; k < a.getCount(); k++) { v.fromArray(a.getElement(k, e)).applyMatrix4(W); P.push(v.x, v.y, v.z); if (b) v.fromArray(b.getElement(k, e)).applyMatrix3(Q).normalize(); else v.set(0, 0, 0); N.push(v.x, v.y, v.z); if (t) { t.getElement(k, e); U.push(e[0], e[1]); } else U.push(0, 0); }
      const ix = p.getIndices() ? p.getIndices().getArray() : null, count = ix ? ix.length : a.getCount(), flip = W.determinant() < 0;
      for (let k = 0; k < count; k += 3) { const q = [0, 1, 2].map(j => (ix ? ix[k + j] : k + j) + base); if (flip) q.reverse(); I.push(...q); M.push(mi); }
    }
  }
  const image = async t => { if (!t) return null; let s = sharp(Buffer.from(t.getImage())).removeAlpha().toColourspace('srgb'); const { width } = await s.metadata(); if (width > max) s = s.resize(max, max); const { data, info } = await s.raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height }; };
  const tex = []; for (const m of mats) tex.push({ color: await image(m?.getBaseColorTexture()), normal: await image(m?.getNormalTexture()), rough: await image(m?.getMetallicRoughnessTexture()), factor: m?.getBaseColorFactor() || [1, 1, 1, 1], bump: m?.getNormalScale() ?? 1 });
  const s = { P, N, U, I, M, tex }; cache.set(key, s); return s;
}
// A colour or vector from a picture at glTF's u, v (smoothed between its dots, wrapping round).
function sample(t, u, v, out) {
  const x = (u - Math.floor(u)) * t.w - .5, y = (v - Math.floor(v)) * t.h - .5, x0 = Math.floor(x), y0 = Math.floor(y), f = x - x0, g = y - y0, X = k => ((k % t.w) + t.w) % t.w, Y = k => ((k % t.h) + t.h) % t.h;
  const a = (Y(y0) * t.w + X(x0)) * 3, b = (Y(y0) * t.w + X(x0 + 1)) * 3, c = (Y(y0 + 1) * t.w + X(x0)) * 3, d = (Y(y0 + 1) * t.w + X(x0 + 1)) * 3;
  for (let k = 0; k < 3; k++) out[k] = (t.data[a + k] * (1 - f) + t.data[b + k] * f) * (1 - g) + (t.data[c + k] * (1 - f) + t.data[d + k] * f) * g; return out;
}

/* ---------------------------------------------------------------- the scan, cut free and put in its place */
// c: { turn: [x, y, z] degrees; square: true turns it until its broad side looks straight ahead (a leaning stone stands up);
//      box: [min, max] in the turned scan's own units, what to keep; keep(x, y, z) the same as a function; height or scale;
//      off: [x, z] metres it is then moved, where the foot, not the middle, belongs on the spot;
//      parts: smallest share of the triangles a loose piece needs to stay; sink: metres below the ground }
function place(s, c) {
  const R = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(c.turn || [0, 0, 0]).map(v => v * DEG), 'ZXY')), P = new Float32Array(s.P.length), N = new Float32Array(s.N.length), v = new V3();
  if (c.square) R.premultiply(square(s, R, c.square));
  for (let k = 0; k < P.length; k += 3) { v.fromArray(s.P, k).applyMatrix4(R).toArray(P, k); v.fromArray(s.N, k).transformDirection(R).toArray(N, k); }
  { const b = bounds(P); for (let k = 0; k < P.length; k += 3) { P[k] -= (b.min[0] + b.max[0]) / 2; P[k + 1] -= b.min[1]; P[k + 2] -= (b.min[2] + b.max[2]) / 2; } }   // the whole scan's middle and foot: box and keep count from there
  const ok = c.box ? (x, y, z) => x >= c.box[0][0] && y >= c.box[0][1] && z >= c.box[0][2] && x <= c.box[1][0] && y <= c.box[1][1] && z <= c.box[1][2] : () => true, more = c.keep || (() => true);
  let I = [], M = []; const good = new Uint8Array(P.length / 3); for (let k = 0; k < good.length; k++) good[k] = ok(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]) && more(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]) ? 1 : 0;
  for (let t = 0; t < s.M.length; t++) if (good[s.I[t * 3]] && good[s.I[t * 3 + 1]] && good[s.I[t * 3 + 2]]) { I.push(s.I[t * 3], s.I[t * 3 + 1], s.I[t * 3 + 2]); M.push(s.M[t]); }
  // corners in the same place count as one: loose crumbs are then easy to find
  const same = weldMap(P, I);
  if (c.parts !== 0) {
    const up = new Int32Array(P.length / 3).map((_, k) => k), root = k => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; };
    for (let k = 0; k < I.length; k += 3) { const a = root(same[I[k]]); up[root(same[I[k + 1]])] = a; up[root(same[I[k + 2]])] = a; }
    const count = new Map(); for (let k = 0; k < I.length; k += 3) { const r = root(same[I[k]]); count.set(r, (count.get(r) || 0) + 1); }
    const least = (c.parts ?? .02) * M.length, I2 = [], M2 = []; for (let t = 0; t < M.length; t++) if (count.get(root(same[I[t * 3]])) >= least) { I2.push(I[t * 3], I[t * 3 + 1], I[t * 3 + 2]); M2.push(M[t]); } I = I2; M = M2;
  }
  const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const k of I) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], P[k * 3 + j]); hi[j] = Math.max(hi[j], P[k * 3 + j]); }
  const sink = c.sink ?? .06, k = c.scale || (c.height + sink) / (hi[1] - lo[1]), K = Array.isArray(k) ? k : [k, k, k], at = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2], off = [c.off?.[0] || 0, 0, c.off?.[1] || 0];
  for (let q = 0; q < P.length; q += 3) { for (let j = 0; j < 3; j++) P[q + j] = (P[q + j] + at[j]) * K[j] + off[j]; P[q + 1] -= sink; }
  if (c.mound) {                                      // a patch of ground with open edges: they are drawn down into the earth
    const use = new Map(); for (let q = 0; q < I.length; q += 3) for (let j = 0; j < 3; j++) { const a = same[I[q + j]], b = same[I[q + (j + 1) % 3]], e = a < b ? a * 1e7 + b : b * 1e7 + a; use.set(e, (use.get(e) || 0) + 1); }
    const rim = []; for (const [e, n] of use) if (n === 1) rim.push(Math.floor(e / 1e7)); const step = Math.max(1, rim.length >> 9), dot = rim.filter((_, q) => q % step === 0).map(q => [P[q * 3], P[q * 3 + 2]]);
    for (let q = 0; q < P.length; q += 3) { let d = 1e9; for (const [x, z] of dot) { const e = (P[q] - x) ** 2 + (P[q + 2] - z) ** 2; if (e < d) d = e; } P[q + 1] = lerp(-sink, P[q + 1], smooth(0, c.mound, Math.sqrt(d) + noise(P[q] * 4, P[q + 2] * 4, 0, 3) * .05)); }
  }
  if (c.settle) {                                     // a trunk that lay on uneven ground: bent until it lies along ours
    const n = 14, z0 = -(hi[2] - lo[2]) / 2 * K[2], span = -2 * z0, low = new Array(n).fill(1e9); for (const q of I) { const s = clamp(Math.floor((P[q * 3 + 2] - z0) / span * n), 0, n - 1); low[s] = Math.min(low[s], P[q * 3 + 1]); }
    for (let go = 0; go < 3; go++) for (let s = 0, was = low.slice(); s < n; s++) low[s] = (was[Math.max(0, s - 1)] + was[s] * 2 + was[Math.min(n - 1, s + 1)]) / 4;
    for (let q = 0; q < P.length; q += 3) { const s = clamp((P[q + 2] - z0) / span * n - .5, 0, n - 1.001), i = Math.floor(s); P[q + 1] -= (lerp(low[i], low[i + 1], s - i) + sink) * c.settle; }
  }
  return { P, N, U: s.U, I, M, tex: s.tex, same };
}
// The turn that sets a slab upright and square: the way most of its front and back look (its lean to a side is given by hand: roll, degrees).
// at: { above, below } heights over the scan's foot, in its own units, between which the stone is free of ground.
function square(s, R, at) {
  const list = [], a = new V3(), b = new V3(), c = new V3(); let foot = 1e9; for (let k = 0; k < s.P.length; k += 3) foot = Math.min(foot, a.fromArray(s.P, k).applyMatrix4(R).y); const lo = foot + (at.above ?? -1e9), hi = foot + (at.below ?? 1e9);
  for (let k = 0; k < s.I.length; k += 3) { a.fromArray(s.P, s.I[k] * 3).applyMatrix4(R); if (a.y < lo || a.y > hi) continue; b.fromArray(s.P, s.I[k + 1] * 3).applyMatrix4(R).sub(a); c.fromArray(s.P, s.I[k + 2] * 3).applyMatrix4(R).sub(a); b.cross(c); list.push([b.x, b.y, b.z, b.length() || 1e-12]); }
  const lean = v => { for (const wide of [40, 30, 20, 14, 10, 10, 10, 10]) { const cs = Math.cos(wide * DEG), o = new V3(); for (const n of list) { const d = (n[0] * v.x + n[1] * v.y + n[2] * v.z) / n[3]; if (Math.abs(d) > cs) { const g = Math.sign(d); o.x += n[0] * g; o.y += n[1] * g; o.z += n[2] * g; } } if (o.lengthSq() > 0) v = o.normalize(); } return v; };
  const f = lean(new V3(0, 0, 1)), y = new V3(0, 1, 0).addScaledVector(f, -f.y).normalize(); return new THREE.Matrix4().makeRotationZ((at.roll || 0) * DEG).multiply(new THREE.Matrix4().makeBasis(y.clone().cross(f), y, f).transpose());
}
function weldMap(P, I, grain) {
  let lo = 1e9, hi = -1e9; for (const k of I) { lo = Math.min(lo, P[k * 3 + 1]); hi = Math.max(hi, P[k * 3 + 1]); } grain = grain || (hi - lo) * 1e-5; const at = new Map(), out = new Int32Array(P.length / 3).fill(-1);
  for (const k of I) if (out[k] < 0) { const q = Math.round(P[k * 3] / grain) + ',' + Math.round(P[k * 3 + 1] / grain) + ',' + Math.round(P[k * 3 + 2] / grain); const j = at.get(q); if (j === undefined) { at.set(q, k); out[k] = k; } else out[k] = j; }
  return out;
}
const tree = (P, I) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(P), 3)); g.setIndex(new THREE.BufferAttribute(Uint32Array.from(I), 1)); return new BVH.MeshBVH(g, { indirect: true }); };

// Thins a scan to `count` triangles, keeping its form; faces meeting at less than `hard` degrees are then smoothed.
// First by place alone (a scan's fine crumbs would only hold it up), then with care for which way each face looks.
function reduce(h, count, { hard = 50, error = 1, keep = .12, first = 10 } = {}) {
  let I = []; const P = h.P; for (let k = 0; k < h.I.length; k += 3) { const a = h.same[h.I[k]], b = h.same[h.I[k + 1]], c = h.same[h.I[k + 2]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
  let idx = Uint32Array.from(I); if (idx.length / 3 > count * first) [idx] = MeshoptSimplifier.simplify(idx, P, 3, count * first * 3, 1, []);
  let m = compact({ p: P, n: P, uv: new Float32Array(P.length / 3 * 2), i: Array.from(idx) }); m.n = soften(m);
  for (let go = 0; go < 3 && m.i.length / 3 > count * 1.03; go++) { const [i] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.i), Float32Array.from(m.p), 3, Float32Array.from(m.n), 3, [keep, keep, keep], null, count * 3, error, []); m = compact({ ...m, i: Array.from(i) }); keep /= 3; }
  return normals(m, hard);
}
// Drops what nobody can see: insides, undersides, what lies in the ground.
const LOOK = [[1 / 3, 1 / 3, 1 / 3], [.8, .1, .1], [.1, .8, .1], [.1, .1, .8]]; for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6 - a; b++) LOOK.push([a, b, 6 - a - b].map(v => (v + .06) / 6.18));   // where on a triangle to look out from, its rims too
function seen(m, sink = .02, others = { p: [], i: [] }) {
  const b = bounds(m.p), r = 60, p = [...m.p, -r, -sink, -r, r, -sink, -r, r, -sink, r, -r, -sink, r], k = m.p.length / 3, o = p.length / 3, t = tree([...p, ...others.p], [...m.i, k, k + 2, k + 1, k, k + 3, k + 2, ...others.i.map(v => v + o)]), ray = new THREE.Ray(), n = new V3(), a = new V3(), q = new V3(), d = new V3(), far = Math.max(...b.size) * 3, keep = [];
  for (let i = 0; i < m.i.length; i += 3) {
    faceNormal(m.p, m.i, i / 3, n); let ok = false;
    for (const w of LOOK) { a.set(0, 0, 0); w.forEach((v, j) => a.addScaledVector(q.fromArray(m.p, m.i[i + j] * 3), v)); if (a.y < -sink) continue; ray.origin.copy(a).addScaledVector(n, 1e-3); for (let j = 0; j < 40 && !ok; j++) { const u = (j + .5) / 40 * 2 - 1, f = j * 2.399963, s = Math.sqrt(1 - u * u); d.set(s * Math.cos(f), u, s * Math.sin(f)); if (d.dot(n) < .02) continue; ray.direction.copy(d); if (!t.raycastFirst(ray, THREE.DoubleSide, 0, far)) ok = true; } if (ok) break; }
    if (ok || Math.min(...[0, 1, 2].map(j => m.p[m.i[i + j] * 3 + 1])) < -sink && Math.max(...[0, 1, 2].map(j => m.p[m.i[i + j] * 3 + 1])) > -sink) keep.push(m.i[i], m.i[i + 1], m.i[i + 2]);
  }
  return compact({ ...m, i: keep });
}
// One normal a corner, from the faces round it.
function soften(m) {
  const n = new Array(m.p.length).fill(0), q = new V3(), r = new V3(), a = new V3();
  for (let k = 0; k < m.i.length; k += 3) { a.fromArray(m.p, m.i[k] * 3); q.fromArray(m.p, m.i[k + 1] * 3).sub(a); r.fromArray(m.p, m.i[k + 2] * 3).sub(a); q.cross(r); for (let j = 0; j < 3; j++) { const o = m.i[k + j] * 3; n[o] += q.x; n[o + 1] += q.y; n[o + 2] += q.z; } }
  for (let k = 0; k < n.length; k += 3) { const l = Math.hypot(n[k], n[k + 1], n[k + 2]) || 1; n[k] /= l; n[k + 1] /= l; n[k + 2] /= l; } return n;
}

/* ---------------------------------------------------------------- unwrapping and packing */
let atlasKit = null;
async function unwrap(m, { cost = 7, ...more } = {}) {
  if (!atlasKit) { atlasKit = await import(pathToFileURL(path.join(TOOLS, 'scans/node_modules/watlas/dist/watlas.js')).href); await atlasKit.Initialize(); }
  // (by place, not by normal: a sharp edge alone is no reason to cut the skin)
  const P = Float32Array.from(m.p), same = weldMap(P, m.i, 1e-5), I = Uint32Array.from(m.i, k => same[k]), a = new atlasKit.Atlas();
  a.addMesh({ vertexPositionData: P, vertexCount: P.length / 3, vertexPositionStride: 12, indexData: I, indexCount: I.length, epsilon: 1e-9 });
  a.computeCharts({ maxCost: cost, maxIterations: 4, normalSeamWeight: .5, normalDeviationWeight: 1.4, ...more }); a.packCharts({ texelsPerUnit: 64, padding: 1, rotateCharts: false, rotateChartsToAxis: true });
  const w = a.getMesh(0), idx = new Uint32Array(w.indexCount); w.getIndexArray(idx); const T = idx.length / 3, charts = Array.from({ length: w.chartCount }, () => ({ uv: new Map(), tris: [] })), verts = Array.from({ length: w.vertexCount }, (_, k) => w.getVertex(k));
  const out = { p: [], n: [], uv: [], i: [], chart: [] }, made = new Map();
  for (let t = 0; t < T; t++) {
    const ci = verts[idx[t * 3]].chartIndex;
    for (let j = 0; j < 3; j++) { const x = verts[idx[t * 3 + j]], v = m.i[t * 3 + j], key = v + '|' + idx[t * 3 + j]; let k = made.get(key); if (k === undefined) { k = out.p.length / 3; made.set(key, k); out.p.push(m.p[v * 3], m.p[v * 3 + 1], m.p[v * 3 + 2]); out.n.push(m.n[v * 3], m.n[v * 3 + 1], m.n[v * 3 + 2]); out.uv.push(x.uv[0] / 64, x.uv[1] / 64); out.chart.push(ci); } out.i.push(k); }
    if (ci >= 0 && ci < charts.length) charts[ci].tris.push(t);
  }
  a.delete(); return { m: out, charts: charts.filter(c => c.tris.length) };
}
// Lays the charts of all parts of a skin into the square, as large as they fit. density(nx, ny, nz, x, y, z): how finely this
// side is painted (backs and undersides less). Charts are dropped in from the top like falling blocks, four ways turned.
function pack(jobs, gap = 3) {
  const list = [];
  for (const j of jobs) for (const c of j.charts) {
    const m = j.m, n = [0, 0, 0], at = [0, 0, 0]; let A = 0, flat = 0;
    for (const t of c.tris) { const [a, b, d] = [m.i[t * 3], m.i[t * 3 + 1], m.i[t * 3 + 2]], e = k => new V3(m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]), x = e(b).sub(e(a)).cross(e(d).sub(e(a))), l = x.length() / 2; A += l; flat += Math.abs((m.uv[b * 2] - m.uv[a * 2]) * (m.uv[d * 2 + 1] - m.uv[a * 2 + 1]) - (m.uv[d * 2] - m.uv[a * 2]) * (m.uv[b * 2 + 1] - m.uv[a * 2 + 1])) / 2; for (let q = 0; q < 3; q++) { n[q] += x.getComponent(q) / 2; at[q] += (m.p[a * 3 + q] + m.p[b * 3 + q] + m.p[d * 3 + q]) / 3 * l; } }
    const l = Math.hypot(...n) || 1, f = j.density ? j.density(n[0] / l, n[1] / l, n[2] / l, at[0] / (A || 1), at[1] / (A || 1), at[2] / (A || 1)) : 1;
    const vs = [...new Set(c.tris.flatMap(t => [m.i[t * 3], m.i[t * 3 + 1], m.i[t * 3 + 2]]))], k = f * Math.sqrt(A / (flat || 1e-9));
    list.push({ m, vs, tris: c.tris, pts: vs.map(v => [m.uv[v * 2] * k, m.uv[v * 2 + 1] * k]) });
  }
  const turned = (c, r) => c.pts.map(([x, y]) => r === 0 ? [x, y] : r === 1 ? [-y, x] : r === 2 ? [-x, -y] : [y, -x]);
  const tryAt = scale => {
    const horizon = new Float64Array(SIZE).fill(gap); const put = [];
    const order = list.map((c, k) => ({ c, k, h: Math.max(Math.max(...c.pts.map(p => p[0])) - Math.min(...c.pts.map(p => p[0])), Math.max(...c.pts.map(p => p[1])) - Math.min(...c.pts.map(p => p[1]))) })).sort((a, b) => b.h - a.h);
    for (const { c, k } of order) {
      let best = null; const at = new Map(c.vs.map((v, q) => [v, q]));
      for (let r = 0; r < 4; r++) {
        const p = turned(c, r).map(q => [q[0] * scale, q[1] * scale]), x0 = Math.min(...p.map(q => q[0])), y0 = Math.min(...p.map(q => q[1])), w = Math.ceil(Math.max(...p.map(q => q[0])) - x0) + gap; if (w > SIZE - gap) continue;
        const low = new Float64Array(w).fill(1e9), high = new Float64Array(w).fill(-1e9);
        for (const t of c.tris) for (let j = 0; j < 3; j++) { const a = p[at.get(c.m.i[t * 3 + j])], b = p[at.get(c.m.i[t * 3 + (j + 1) % 3])], [l, h] = a[0] < b[0] ? [a, b] : [b, a], s = Math.floor(l[0] - x0), e = Math.floor(h[0] - x0); for (let x = s; x <= e; x++) { const f = q => { const g = h[0] - l[0] > 1e-9 ? clamp((q + x0 - l[0]) / (h[0] - l[0])) : 0; return lerp(l[1], h[1], g) - y0; }, m0 = Math.min(f(x), f(x + 1)), m1 = Math.max(f(x), f(x + 1)); low[x] = Math.min(low[x], m0); high[x] = Math.max(high[x], m1); } }
        for (let x = w - gap; x < w; x++) { low[x] = low[w - gap - 1]; high[x] = high[w - gap - 1]; }
        const H = Math.max(...high);
        for (let x = gap >> 1; x + w <= SIZE; x += 2) { let y = 0; for (let q = 0; q < w; q++) y = Math.max(y, horizon[x + q] - low[q]); const cost = y + H; if (!best || cost < best.cost) best = { cost, r, x, y, x0, y0, high, w, p }; }
      }
      if (!best || best.cost + gap > SIZE) return null;
      for (let q = 0; q < best.w; q++) horizon[best.x + q] = Math.max(horizon[best.x + q], best.y + best.high[q] + gap);
      put[k] = best;
    }
    return put;
  };
  let lo = 0, hi = SIZE * 2, got = null; for (let k = 0; k < 14; k++) { const mid = (lo + hi) / 2, r = tryAt(mid); if (r) { got = r; lo = mid; } else hi = mid; }
  if (!got) throw new Error('the skin has no room');
  list.forEach((c, k) => { const b = got[k]; c.vs.forEach((v, q) => { c.m.uv[v * 2] = (b.x + b.p[q][0] - b.x0) / SIZE; c.m.uv[v * 2 + 1] = (b.y + b.p[q][1] - b.y0) / SIZE; }); });
  return lo;                                          // dots a metre at density 1
}

/* ---------------------------------------------------------------- baking */
// Paints the thinned part's skin from its scan. Fills S (one record a dot, twice as fine as the skin each way).
const FINE = SIZE * 2;
function bake(job, S) {
  const { h, m } = job, bvh = h.bvh || (h.bvh = tree(h.P, h.I)), size = Math.max(...bounds(m.p).size), D = (job.reach || .035) * size, ray = new THREE.Ray(), p = new V3(), n = new V3(), a = new V3(), b = new V3(), c = new V3(), bc = new V3(), g = new V3(), hn = new V3(), T = new V3(), B = new V3(), col = [], near = {};
  const e1 = new V3(), e2 = new V3(), q1 = new V3(), q0 = new V3(), tN = new V3(), P = h.P, N = h.N; let lost = 0, dots = 0;
  const own = h.N.some(v => v), wide = job.ao ?? .22 * size, dirs = [], RAYS = 20; for (let k = 0; k < RAYS; k++) { const u = (k + .5) / RAYS, f = k * 2.399963; dirs.push([Math.sqrt(u) * Math.cos(f), Math.sqrt(u) * Math.sin(f), Math.sqrt(1 - u)]); }
  for (let t = 0; t < m.i.length; t += 3) {
    const v = [m.i[t], m.i[t + 1], m.i[t + 2]], u = v.map(k => [m.uv[k * 2] * FINE, m.uv[k * 2 + 1] * FINE]), area = (u[1][0] - u[0][0]) * (u[2][1] - u[0][1]) - (u[2][0] - u[0][0]) * (u[1][1] - u[0][1]); if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.floor(Math.min(u[0][0], u[1][0], u[2][0]) - 1)), x1 = Math.min(FINE - 1, Math.ceil(Math.max(u[0][0], u[1][0], u[2][0]) + 1)), y0 = Math.max(0, Math.floor(Math.min(u[0][1], u[1][1], u[2][1]) - 1)), y1 = Math.min(FINE - 1, Math.ceil(Math.max(u[0][1], u[1][1], u[2][1]) + 1));
    const A = v.map(k => new V3().fromArray(m.p, k * 3)), An = v.map(k => new V3().fromArray(m.n, k * 3)), slack = 1.2 / Math.sqrt(Math.abs(area));
    // where u and v grow on this face: the axes the shader reads the normal map along
    e1.copy(A[1]).sub(A[0]); e2.copy(A[2]).sub(A[0]); const du1 = u[1][0] - u[0][0], du2 = u[2][0] - u[0][0], dv1 = u[1][1] - u[0][1], dv2 = u[2][1] - u[0][1];
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + .5, py = y + .5, w1 = ((px - u[0][0]) * dv2 - (py - u[0][1]) * du2) / area, w2 = ((py - u[0][1]) * du1 - (px - u[0][0]) * dv1) / area, w0 = 1 - w1 - w2, out = Math.max(0, -w0, -w1, -w2);
      if (out > slack) continue; const id = y * FINE + x; if (S.cover[id] && S.cover[id] <= out + 1e-6) continue;
      const first = !S.cover[id]; S.cover[id] = out + 1e-6; const k0 = clamp(w0), k1 = clamp(w1), k2 = clamp(w2), ks = k0 + k1 + k2;
      p.set(0, 0, 0).addScaledVector(A[0], k0 / ks).addScaledVector(A[1], k1 / ks).addScaledVector(A[2], k2 / ks); n.set(0, 0, 0).addScaledVector(An[0], k0).addScaledVector(An[1], k1).addScaledVector(An[2], k2).normalize();
      // the scan's surface nearest along the normal, outward or inward
      let hit = null; dots += first ? 1 : 0;
      if (job.outer) { ray.origin.copy(p).addScaledVector(n, D); ray.direction.copy(n).negate(); const q = bvh.raycastFirst(ray, THREE.FrontSide, 0, D * 2); if (q) hit = { point: q.point.clone(), distance: 0, face: q.faceIndex }; }   // (hoops over staves: the outermost counts)
      if (!hit) for (const s of [1, -1]) { ray.origin.copy(p).addScaledVector(n, -s * 1e-5); ray.direction.copy(n).multiplyScalar(s); const q = bvh.raycastFirst(ray, THREE.DoubleSide, 0, D); if (!q || hit && q.distance >= hit.distance) continue; faceNormal(P, h.I, q.faceIndex, g); if (g.dot(n) > .15) hit = { point: q.point.clone(), distance: q.distance, face: q.faceIndex }; }
      if (!hit) { const q = bvh.closestPointToPoint(p, near); hit = { point: q.point.clone(), face: q.faceIndex }; lost += first ? 1 : 0; }
      const f = hit.face, ia = h.I[f * 3], ib = h.I[f * 3 + 1], ic = h.I[f * 3 + 2], tex = h.tex[h.M[f]]; a.fromArray(P, ia * 3); b.fromArray(P, ib * 3); c.fromArray(P, ic * 3);
      THREE.Triangle.getBarycoord(hit.point, a, b, c, bc) || bc.set(1, 0, 0);
      if (own) { hn.set(0, 0, 0); for (const [i, w] of [[ia, bc.x], [ib, bc.y], [ic, bc.z]]) { hn.x += N[i * 3] * w; hn.y += N[i * 3 + 1] * w; hn.z += N[i * 3 + 2] * w; } hn.normalize(); } else faceNormal(P, h.I, f, hn);
      const uu = h.U[ia * 2] * bc.x + h.U[ib * 2] * bc.y + h.U[ic * 2] * bc.z, vv = h.U[ia * 2 + 1] * bc.x + h.U[ib * 2 + 1] * bc.y + h.U[ic * 2 + 1] * bc.z;
      if (tex.normal) {                               // the scan's own normal map, turned into the world
        sample(tex.normal, uu, vv, col); const nx = (col[0] / 127.5 - 1) * tex.bump, ny = (col[1] / 127.5 - 1) * tex.bump, nz = Math.max(.05, col[2] / 127.5 - 1);
        b.sub(a); c.sub(a); const s1 = h.U[ib * 2] - h.U[ia * 2], s2 = h.U[ic * 2] - h.U[ia * 2], t1 = h.U[ia * 2 + 1] - h.U[ib * 2 + 1], t2 = h.U[ia * 2 + 1] - h.U[ic * 2 + 1], d = s1 * t2 - s2 * t1;   // (v turned up)
        if (Math.abs(d) > 1e-14) { T.copy(b).multiplyScalar(t2).addScaledVector(c, -t1).multiplyScalar(Math.sign(d)); T.addScaledVector(hn, -T.dot(hn)).normalize(); B.copy(c).multiplyScalar(s1).addScaledVector(b, -s2).multiplyScalar(Math.sign(d)); B.addScaledVector(hn, -B.dot(hn)).normalize(); hn.multiplyScalar(nz).addScaledVector(T, nx).addScaledVector(B, ny).normalize(); }
      }
      q1.crossVectors(e2, n); q0.crossVectors(n, e1);  // as three.js does it: normal = x * grad u + y * grad v + z * n
      T.set(0, 0, 0).addScaledVector(q1, du1).addScaledVector(q0, du2); B.set(0, 0, 0).addScaledVector(q1, dv1).addScaledVector(q0, dv2); const k = 1 / Math.sqrt(Math.max(T.lengthSq(), B.lengthSq(), 1e-20)); T.multiplyScalar(k); B.multiplyScalar(k);
      solve(T, B, n, hn, tN); if (tN.z < .12) { tN.z = .12; } tN.normalize();
      if (tex.color) sample(tex.color, uu, vv, col); else col[0] = col[1] = col[2] = 150;
      const o = id * 3; S.color[o] = lin(col[0] / 255) * tex.factor[0]; S.color[o + 1] = lin(col[1] / 255) * tex.factor[1]; S.color[o + 2] = lin(col[2] / 255) * tex.factor[2]; S.normal[o] = tN.x; S.normal[o + 1] = tN.y; S.normal[o + 2] = tN.z; S.at[o] = p.x; S.at[o + 1] = p.y; S.at[o + 2] = p.z; S.up[o] = hn.x; S.up[o + 1] = hn.y; S.up[o + 2] = hn.z;
      if (tex.rough) { sample(tex.rough, uu, vv, col); S.rough[id] = col[1] / 255; S.metal[id] = col[2]; } else S.rough[id] = job.rough ?? .88;
      S.owner[id] = job.id; S.kind[id] = h.M[f]; if (job.copy) S.src[id] = clamp(Math.floor(vv * FINE), 0, FINE - 1) * FINE + clamp(Math.floor(uu * FINE), 0, FINE - 1);
      if (!job.copy && (!((x | y) & 1) || out > 0)) {                // crevices, one dot in four
        e1.copy(A[1]).sub(A[0]); g.copy(Math.abs(n.y) < .9 ? up : side).cross(n).normalize(); q1.copy(n).cross(g); let open = 0;
        for (const d of dirs) { ray.origin.copy(hit.point).addScaledVector(n, .004 * size); ray.direction.set(0, 0, 0).addScaledVector(g, d[0]).addScaledVector(q1, d[1]).addScaledVector(n, d[2]).normalize(); const q = bvh.raycastFirst(ray, THREE.DoubleSide, 0, wide); open += q ? (q.distance / wide) ** 2 * .6 : 1; }
        S.open[id] = open / RAYS;
      }
    }
  }
  if (!job.copy && lost > dots * .05) console.log('  ', job.name, (lost / dots * 100).toFixed(0) + ' % of the skin lies beyond reach of the scan');
}
const up = new V3(0, 1, 0), side = new V3(1, 0, 0), fa = new V3(), fb = new V3(), fc = new V3();
const faceNormal = (P, I, f, out) => { fa.fromArray(P, I[f * 3] * 3); fb.fromArray(P, I[f * 3 + 1] * 3).sub(fa); fc.fromArray(P, I[f * 3 + 2] * 3).sub(fa); return out.crossVectors(fb, fc).normalize(); };
// h = x * T + y * B + z * n, solved for x, y, z
function solve(T, B, n, h, out) { const c = fa.crossVectors(B, n), d = T.dot(c) || 1e-9, x = h.dot(c) / d, y = T.dot(fb.crossVectors(h, n)) / d, z = T.dot(fc.crossVectors(B, h)) / d; return out.set(x, y, z); }
const bounds = p => { const a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; for (let k = 0; k < p.length; k++) { const j = k % 3; if (p[k] < a[j]) a[j] = p[k]; if (p[k] > b[j]) b[j] = p[k]; } return { min: a, max: b, size: b.map((v, k) => v - a[k]) }; };

/* ---------------------------------------------------------------- the skin: colour, wear, files */
// look: { mean (brightness, linear), tone [r, g, b], keep (how much of its own colour stays), flat (how much of the
//   light the photographer had is taken out), contrast, ao, moss, damp, lichen, grit, wear(dot) }
// A part may add its own: job.look; job.erase: [{ box: [x0, y0, x1, y1], back }] where an inscription is worn away.
async function finish(name, S, jobs, look) {
  const n = FINE * FINE, L = new Float32Array(n), byPart = jobs.map(() => []); for (let k = 0; k < n; k++) if (S.cover[k]) byPart[S.owner[k]].push(k);
  const stone = await grain('stone');
  for (const j of jobs) {
    if (j.copy) {                                     // the mean of the dots round the one it came from
      for (const k of byPart[j.id]) { const q = S.src[k], c = [0, 0, 0]; let w = 0, r = 0; for (let e = 1; !w && e < 6; e++) for (let y = -e; y <= e; y++) for (let x = -e; x <= e; x++) { const i = q + y * FINE + x; if (i < 0 || i >= n || !S.cover[i] || S.owner[i] !== j.id - 1) continue; w++; r += S.rough[i]; for (let d = 0; d < 3; d++) c[d] += S.color[i * 3 + d]; } if (w) { S.rough[k] = r / w; for (let d = 0; d < 3; d++) S.color[k * 3 + d] = c[d] / w; } }
      continue;
    }
    const o = { mean: .15, tone: [1, .96, .86], keep: .4, flat: .5, contrast: 1, ao: .75, moss: .5, damp: .5, ...look, ...j.look }, dots = byPart[j.id], P = S.at, U = S.up, B = bounds(j.m.p), H = B.max[1];
    for (const e of j.erase || []) erase(S, dots, e, stone);
    for (const k of dots) L[k] = lum([S.color[k * 3], S.color[k * 3 + 1], S.color[k * 3 + 2]]);
    // the light of the day it was photographed: brightness averaged over a wide stretch of like-facing surface
    const cell = Math.max(...B.size) / 9, sums = new Map(), key = (x, y, z, ax) => x + ',' + y + ',' + z + ',' + ax, ax = k => { const a = Math.abs(U[k * 3]), b = Math.abs(U[k * 3 + 1]), c = Math.abs(U[k * 3 + 2]), i = a > b && a > c ? 0 : b > c ? 1 : 2; return i * 2 + (U[k * 3 + i] > 0 ? 1 : 0); };
    let mean = 0; for (const k of dots) { mean += L[k]; const q = key(Math.round(P[k * 3] / cell), Math.round(P[k * 3 + 1] / cell), Math.round(P[k * 3 + 2] / cell), ax(k)), s = sums.get(q) || [0, 0]; s[0] += L[k]; s[1]++; sums.set(q, s); } mean /= dots.length;
    const near = k => { const x = P[k * 3] / cell, y = P[k * 3 + 1] / cell, z = P[k * 3 + 2] / cell, a = ax(k); let s = mean * 30, w = 30; const x0 = Math.floor(x), y0 = Math.floor(y), z0 = Math.floor(z); for (let i = 0; i < 2; i++) for (let l = 0; l < 2; l++) for (let m = 0; m < 2; m++) { const v = sums.get(key(x0 + i, y0 + l, z0 + m, a)); if (!v) continue; const g = Math.max(0, 1 - Math.abs(x - x0 - i)) * Math.max(0, 1 - Math.abs(y - y0 - l)) * Math.max(0, 1 - Math.abs(z - z0 - m)); s += v[0] * g; w += v[1] * g; } return s / w; };
    const T = lum(o.tone); let total = 0;
    for (const k of dots) {
      const c = S.color, i = k * 3, x = P[i], y = P[i + 1], z = P[i + 2], ny = U[i + 1]; let l = L[k] || 1e-4; const even = (mean / near(k)) ** o.flat, rgb = [c[i] / l, c[i + 1] / l, c[i + 2] / l];
      l = mean * (l * even / mean) ** o.contrast; const ao = S.open[k] < 0 ? 1 : lerp(1, S.open[k], o.ao);
      let r = [0, 1, 2].map(q => l * lerp(o.tone[q] / T, rgb[q], o.keep)), rough = S.rough[k];
      // moss where rain rests, damp and soil at the foot: both follow the crevices and break up unevenly
      const f = fbm(x * 3.1, y * 3.1, z * 3.1, 11 + j.id, 4), g = fbm(x * 14, y * 14, z * 14, 23, 3), moss = o.moss * smooth(.1, .75, ny * .9 + f * .75 + g * .35 + (1 - ao) * .5 - .12);
      if (moss > 0) { const m = l * (.62 + g * .3); r = r.map((v, q) => lerp(v, m * [1.02, 1.08, .5][q], moss)); rough = lerp(rough, 1, moss); }
      const damp = o.damp * smooth(.34, -.02, y - f * .22 - g * .05 - (1 - ao) * .12 + (H < .8 ? .12 : 0)); if (damp > 0) r = r.map((v, q) => v * lerp(1, [.42, .38, .3][q], damp));
      if (o.lichen) {                                 // pale crusts in patches, speckled at their rims
        const p = o.lichen * smooth(-.05, .35, fbm(x * 1.7 + 9, y * 1.7, z * 1.7, 41, 3) + (U[i + 2] < 0 ? .06 : 0)) * smooth(.16, .3, fbm(x * 11, y * 11, z * 11, 51, 4) + noise(x * 70, y * 70, z * 70, 61) * .12) * smooth(-.45, .3, fbm(x * 38, y * 38, z * 38, 57, 3)); if (p > 0) { const m = mean * (1.75 + g * .5); r = r.map((v, q) => lerp(v, m * [1, 1.02, .86][q], p * .8)); rough = lerp(rough, 1, p); }
      }
      if (o.grit) r = r.map(v => v * (1 + o.grit * (noise(x * 110, y * 110, z * 110, 71) * .5 + noise(x * 45, y * 45, z * 45, 72) * .5)));
      if (o.wear) r = o.wear({ kind: S.kind[k], metal: S.metal[k], x, y, z, nx: U[i], ny, nz: U[i + 2], ao, f, g, l, rgb: r }) || r;
      r = r.map(v => v * ao); S.rough[k] = clamp(rough, .3, 1); c[i] = r[0]; c[i + 1] = r[1]; c[i + 2] = r[2]; total += lum(r);
    }
    const k = o.mean / (total / dots.length); for (const q of dots) for (let i = 0; i < 3; i++) S.color[q * 3 + i] = Math.min(.92, S.color[q * 3 + i] * k);
    j.mean = o.mean;
  }
  // down to the skin's own size, empty places filled from round about, so that no seam shows at a distance
  const color = new Float32Array(SIZE * SIZE * 3), nor = new Float32Array(SIZE * SIZE * 3), rough = new Float32Array(SIZE * SIZE), full = new Uint8Array(SIZE * SIZE), avg = [0, 0, 0]; let count = 0;
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { let w = 0; const o = y * SIZE + x; for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const k = (y * 2 + j) * FINE + x * 2 + i; if (!S.cover[k]) continue; w++; for (let q = 0; q < 3; q++) { color[o * 3 + q] += S.color[k * 3 + q]; nor[o * 3 + q] += S.normal[k * 3 + q]; } rough[o] += S.rough[k]; } if (w) { full[o] = 1; count++; rough[o] /= w; for (let q = 0; q < 3; q++) { color[o * 3 + q] /= w; nor[o * 3 + q] /= w; avg[q] += color[o * 3 + q]; } } }
  for (let q = 0; q < 3; q++) avg[q] /= count;
  spread([[color, 3], [nor, 3], [rough, 1]], full);
  const c8 = Buffer.alloc(SIZE * SIZE * 3), n8 = Buffer.alloc(SIZE * SIZE * 3);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const a = (y * SIZE + x) * 3, b = ((SIZE - 1 - y) * SIZE + x) * 3, l = Math.hypot(nor[a], nor[a + 1], nor[a + 2]) || 1; for (let q = 0; q < 3; q++) c8[b + q] = Math.round(srgb(clamp(color[a + q])) * 255); n8[b] = Math.round((nor[a] / l * .5 + .5) * 255); n8[b + 1] = Math.round((nor[a + 1] / l * .5 + .5) * 255); n8[b + 2] = Math.round(clamp(rough[a / 3]) * 255); }
  const dir = path.join(SKINS, name), raw = { raw: { width: SIZE, height: SIZE, channels: 3 } }; fs.mkdirSync(dir, { recursive: true }); const sizes = [];
  for (const s of [SIZE, SIZE / 2]) for (const [k, buf, q] of [['c', c8, { quality: 86, smartSubsample: true, effort: 6 }], ['n', n8, { quality: 92, effort: 6 }]]) { const f = path.join(dir, `${k}-${s}.webp`); await sharp(buf, raw).resize(s, s).webp(q).toFile(f); sizes.push(`${k}-${s} ${(fs.statSync(f).size / 1024).toFixed(0)} KB`); }
  console.log(name.padEnd(20), (count / SIZE / SIZE * 100).toFixed(0) + ' % used', 'mean', avg.map(v => v.toFixed(3)).join(' '), sizes.join(', '));
}
// Fills what is empty from its surroundings (ever coarser averages, then back).
function spread(maps, full) {
  const levels = [{ size: SIZE, w: Float32Array.from(full), d: maps.map(([m]) => m) }];
  while (levels.at(-1).size > 1) { const a = levels.at(-1), s = a.size / 2, w = new Float32Array(s * s), d = maps.map(([, k]) => new Float32Array(s * s * k)); for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const o = y * s + x; for (let j = 0; j < 4; j++) { const q = (y * 2 + (j >> 1)) * a.size + x * 2 + (j & 1); if (!a.w[q]) continue; w[o] += a.w[q]; maps.forEach(([, k], i) => { for (let c = 0; c < k; c++) d[i][o * k + c] += a.d[i][q * k + c] * a.w[q]; }); } if (w[o]) { maps.forEach(([, k], i) => { for (let c = 0; c < k; c++) d[i][o * k + c] /= w[o]; }); w[o] = Math.min(1, w[o]); } } levels.push({ size: s, w, d }); }
  for (let l = levels.length - 2; l >= 0; l--) { const a = levels[l], b = levels[l + 1]; for (let o = 0; o < a.w.length; o++) if (!a.w[o]) { const q = (Math.floor(o / a.size) >> 1) * b.size + (o % a.size >> 1); maps.forEach(([, k], i) => { for (let c = 0; c < k; c++) a.d[i][o * k + c] = b.d[i][q * k + c]; }); a.w[o] = 1; } }
}
// The fine grain of a tileable surface: brightness round 1 at a place in metres.
async function grain(name) { const f = path.join(SKINS, name, 'c-512.webp'); if (!fs.existsSync(f)) return () => 1; const { data } = await sharp(f).greyscale().raw().toBuffer({ resolveWithObject: true }); let m = 0; for (const v of data) m += v; m /= data.length; return (x, y) => data[(((y * 512 | 0) % 512 + 512) % 512) * 512 + ((x * 512 | 0) % 512 + 512) % 512] / m; }
// An inscription worn away: names nobody should read. Its rows stay as faint bands: smeared along the line, a little across.
function erase(S, dots, { box: [x0, y0, x1, y1], back = false, along = .09, across = .012, depth = 1, z = -1e9 }, stone) {
  const inside = dots.filter(k => { const i = k * 3; return S.at[i] > x0 - .02 && S.at[i] < x1 + .02 && S.at[i + 1] > y0 - .02 && S.at[i + 1] < y1 + .02 && (back ? -1 : 1) * S.up[i + 2] > .3 && (back ? -1 : 1) * S.at[i + 2] > z; });
  if (!inside.length) return; const g = .004, W = Math.ceil((x1 - x0 + .04) / g) + 1, H = Math.ceil((y1 - y0 + .04) / g) + 1, grid = new Float64Array(W * H * 7), cell = k => [Math.round((S.at[k * 3] - x0 + .02) / g), Math.round((S.at[k * 3 + 1] - y0 + .02) / g)];
  for (const k of inside) { const [a, b] = cell(k), o = (b * W + a) * 7; for (let q = 0; q < 3; q++) { grid[o + q] += S.color[k * 3 + q]; grid[o + 3 + q] += S.normal[k * 3 + q]; } grid[o + 6]++; }
  const blur = (src, r, dx, dy) => { const out = new Float64Array(src.length); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let d = -r; d <= r; d++) { const a = x + d * dx, b = y + d * dy; if (a < 0 || b < 0 || a >= W || b >= H) continue; const w = 1 - Math.abs(d) / (r + 1); for (let q = 0; q < 7; q++) out[(y * W + x) * 7 + q] += src[(b * W + a) * 7 + q] * w; } return out; };
  const soft = blur(blur(grid, Math.round(along / g), 1, 0), Math.round(across / g), 0, 1), wide = blur(blur(grid, Math.round(.05 / g), 1, 0), Math.round(.05 / g), 0, 1);
  for (const k of inside) {
    const [a, b] = cell(k), o = (b * W + a) * 7, i = k * 3, x = S.at[i], y = S.at[i + 1], e = .025, edge = Math.min(smooth(0, e, x - x0), smooth(0, e, x1 - x), smooth(0, e, y - y0), smooth(0, e, y1 - y)) * depth; if (!(edge > 0) || !soft[o + 6]) continue;
    const f = fbm(x * 22, y * 22, back ? 4 : 0, 5, 4), t = (stone(x * .9 + .13, y * .9) * .5 + .5) * (1 + f * .3 + noise(x * 120, y * 120, 3, 5) * .1 - smooth(.3, .5, fbm(x * 34, y * 34, 7, 8, 3)) * .35); for (let q = 0; q < 3; q++) { S.color[i + q] = lerp(S.color[i + q], lerp(soft[o + q] / soft[o + 6], wide[o + q] / wide[o + 6], .45) * t, edge); S.normal[i + q] = lerp(S.normal[i + q], wide[o + 3 + q] / wide[o + 6] * .8 + soft[o + 3 + q] / soft[o + 6] * .2 + (q < 2 ? noise(x * 90, y * 90, q * 7, 9) * .07 + noise(x * 30, y * 30, q * 7, 10) * .06 : 0), edge); }
  }
}

/* ---------------------------------------------------------------- the three levels of a part */
// Thinned this far a scan may tear or turn a face inside out. So several tries are held against the finest level from 26 sides
// and the one with the truest outline and depth and the fewest holes wins.
function distant(j) {
  const want = Math.ceil(j.tris[2] / (j.copies?.length || 1)), b = bounds(j.m.p), R = Math.hypot(...b.size) / 2, mid = new V3().fromArray(b.min).add(new V3().fromArray(b.max)).multiplyScalar(.5), views = [], ray = new THREE.Ray(), n = new V3(), G = 26;
  for (let k = 0; k < 26; k++) { const a = k * 2.399963, y = k % 3 === 2 ? .5 : .08, d = new V3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y)), r = new V3(0, 1, 0).cross(d).normalize(); views.push([d, r, d.clone().cross(r)]); }
  const look = m => { const t = tree(m.p, m.i), out = new Float32Array(views.length * G * G); views.forEach(([d, r, u], v) => { for (let k = 0; k < G * G; k++) { ray.origin.copy(mid).addScaledVector(d, R * 2).addScaledVector(r, ((k % G + .5) / G * 2 - 1) * R).addScaledVector(u, ((Math.floor(k / G) + .5) / G * 2 - 1) * R); if (ray.origin.y - d.y * R * 2 < b.min[1]) continue; ray.direction.copy(d).negate(); const hit = t.raycastFirst(ray, THREE.DoubleSide); if (hit) { faceNormal(m.p, m.i, hit.faceIndex, n); out[v * G * G + k] = n.dot(d) > 0 ? hit.distance : -hit.distance; } } }); return out; };
  const flat = m => ({ P: Float32Array.from(m.p), I: m.i, same: weldMap(Float32Array.from(m.p), m.i, 1e-4) }), goal = look(j.m); let best, least = Infinity;
  for (const h of [j.h, flat(j.m)]) for (const c of [1, 1.12, .9, 1.25]) for (const keep of [.02, .06, .2]) for (const first of [4, 10]) { const m = reduce(h, Math.round(want * c), { hard: 70, keep, first }); if (m.i.length / 3 > want * 1.4 || m.i.length < 24) continue; const seen = look(m); let bad = m.i.length / 3 / want * 40; for (let k = 0; k < goal.length; k++) if (seen[k] < 0 && goal[k] >= 0) bad += 4; else if (!seen[k] !== !goal[k]) bad++; else bad += Math.min(1, Math.abs(Math.abs(seen[k]) - Math.abs(goal[k])) / R * 4); if (bad < least) { least = bad; best = m; } }
  return best;
}
// Gives a mesh's corners the colours of dots near them ([x, y, z, r, g, b, weight]): each dot goes to the corners of the
// triangle it lies nearest to. Returns four numbers a corner, as Shape wants them.
function dye(m, dots) {
  const n = m.p.length / 3, sums = new Float64Array(n * 4), all = [0, 0, 0, 0], t = tree(m.p, m.i), hit = {}, pt = new V3(), bc = new V3(), A = new V3(), B = new V3(), C = new V3(), out = new Array(n * 4).fill(0);
  for (const d of dots) { t.closestPointToPoint(pt.set(d[0], d[1], d[2]), hit); const f = hit.faceIndex * 3, v = [m.i[f], m.i[f + 1], m.i[f + 2]]; THREE.Triangle.getBarycoord(hit.point, A.fromArray(m.p, v[0] * 3), B.fromArray(m.p, v[1] * 3), C.fromArray(m.p, v[2] * 3), bc) || bc.set(1, 0, 0); [bc.x, bc.y, bc.z].forEach((w, e) => { w = Math.max(0, w) * d[6]; for (let i = 0; i < 3; i++) { sums[v[e] * 4 + i] += d[3 + i] * w; all[i] += d[3 + i] * w; } sums[v[e] * 4 + 3] += w; all[3] += w; }); }
  // corners in one place share what they got (their normals differ, their colour must not)
  const at = new Map(), key = k => Math.round(m.p[k * 3] * 1e3) + ',' + Math.round(m.p[k * 3 + 1] * 1e3) + ',' + Math.round(m.p[k * 3 + 2] * 1e3); for (let k = 0; k < n; k++) { const q = at.get(key(k)) || [0, 0, 0, 0]; for (let i = 0; i < 4; i++) q[i] += sums[k * 4 + i]; at.set(key(k), q); }
  for (let k = 0; k < n; k++) { const q = at.get(key(k)); for (let i = 0; i < 3; i++) out[k * 4 + i] = clamp(q[3] > 1e-9 ? q[i] / q[3] : all[i] / all[3], 0, 2); } return out;
}
const several = (m, copies) => copies ? copies.map(c => put(m, c)) : [m];
const joined = list => { const o = { p: [], n: [], uv: [], i: [], c: list[0].c ? [] : undefined }; for (const m of list) { const b = o.p.length / 3; for (const k of ['p', 'n', 'uv', 'c']) if (o[k]) for (const v of m[k]) o[k].push(v); for (const v of m.i) o.i.push(v + b); } return o; };
function levels(j, name) {
  const m = joined(several(j.m, j.copies)), reach = j.shade || Math.max(.5, bounds(m.p).max[1] * .7), near = new Shape().add(m, name, {}).shade({ reach, dark: j.dark ?? .34 }), tint = near.groups.get(name).c;
  // second level: fewer triangles, the same skin
  // (its corners joined again where only their normals differ: a sharp edge would hold up the thinning)
  const one = { p: [], n: [], uv: [], c: [], i: [] }, met = new Map(); for (const k of m.i) { const q = [m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2], m.uv[k * 2], m.uv[k * 2 + 1]].map(v => Math.round(v * 1e5)).join(); let o = met.get(q); if (o === undefined) { o = one.p.length / 3; met.set(q, o); one.p.push(m.p[k * 3], m.p[k * 3 + 1], m.p[k * 3 + 2]); one.uv.push(m.uv[k * 2], m.uv[k * 2 + 1]); one.c.push(...tint.slice(k * 4, k * 4 + 4)); } one.i.push(o); } one.n = soften(one);
  const N = m.i.length / 3, V = one.p.length / 3, want = Math.min(j.tris[1], N), at = new Float32Array(V * 6); for (let k = 0; k < V; k++) at.set([one.n[k * 3], one.n[k * 3 + 1], one.n[k * 3 + 2], one.uv[k * 2] * 3, one.uv[k * 2 + 1] * 3, one.c[k * 4]], k * 6);
  let idx; for (const e of [.03, .08, .2, .4]) { [idx] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(one.i), Float32Array.from(one.p), 3, at, 6, [.15, .15, .15, .4, .4, .1], null, want * 3, e, ['Prune']); if (idx.length / 3 < want * 1.15) break; }
  const mid = new Shape().add(normals(compact({ ...one, i: Array.from(idx) }), j.hard ?? 50), name, {});
  // third level: a shape of its own; the wide soft shade is handed on from the finest
  const far = joined(several(j.third, j.copies)), dots = [];
  for (let t = 0; t < m.i.length; t += 3) {
    const v = [m.i[t], m.i[t + 1], m.i[t + 2]], e = k => new V3().fromArray(m.p, k * 3), A = e(v[1]).sub(e(v[0])).cross(e(v[2]).sub(e(v[0]))).length(), mix = (l, n, i) => (l[v[0] * n + i] + l[v[1] * n + i] + l[v[2] * n + i]) / 3, s = mix(tint, 4, 0);
    dots.push([mix(m.p, 3, 0), mix(m.p, 3, 1), mix(m.p, 3, 2), s, s, s, A]);
  }
  return [near, mid, new Shape().add({ p: far.p, n: far.n, uv: far.uv, i: far.i, c: dye(far, dots) }, name, {})];
}
function tiled(c, h, layer) {
  const m = m0 => { const g = boxUV(m0); if (c.fine) g.uv = g.uv.map(v => v * c.fine); return g; }, dots = [], col = [], own = c.own ?? .8; let mean = 0, area = 0; const a = new V3(), b = new V3(), d = new V3();
  for (let t = 0; t < h.M.length; t++) { const [x, y, z] = [h.I[t * 3], h.I[t * 3 + 1], h.I[t * 3 + 2]], tex = h.tex[h.M[t]]; a.fromArray(h.P, x * 3); b.fromArray(h.P, y * 3); d.fromArray(h.P, z * 3); const w = b.clone().sub(a).cross(d.clone().sub(a)).length(); sample(tex.color, (h.U[x * 2] + h.U[y * 2] + h.U[z * 2]) / 3, (h.U[x * 2 + 1] + h.U[y * 2 + 1] + h.U[z * 2 + 1]) / 3, col); const l = [lin(col[0] / 255), lin(col[1] / 255), lin(col[2] / 255)]; mean += lum(l) * w; area += w; dots.push([(a.x + b.x + d.x) / 3, (a.y + b.y + d.y) / 3, (a.z + b.z + d.z) / 3, ...l, w]); }
  mean /= area; const L = c.look || {}, tone = L.tone || [1, 1, 1];
  for (const q of dots) { const l = lum([q[3], q[4], q[5]]) || 1e-4, k = (l / mean) ** own; for (let i = 0; i < 3; i++) q[3 + i] = k * lerp(1, q[3 + i] / l, L.keep ?? .25) * tone[i]; }
  let first; return c.tris.map((n, lod) => {
    const g = m(lod === 2 ? distant({ tris: c.tris, m: first, h }) : reduce(h, n, { hard: c.hard ?? 45, keep: .06 })), s = new Shape(), ink = dye(g, dots); if (!lod) first = { p: g.p, n: g.n, uv: g.uv, i: g.i }; g.c = ink;
    s.add(g, layer, { tint: (x, y, z, nx, ny, nz) => { const f = fbm(x * 1.3, y * 1.3, z * 1.3, 7, 3), e = fbm(x * 5, y * 5, z * 5, 8, 3), moss = (L.moss ?? .7) * smooth(.3, 1, ny + f * .7 + e * .25), damp = (L.damp ?? .45) * smooth(.5, -.05, y + f * .3), k = lerp(1, .5, damp); return [lerp(1, .74, moss) * k, lerp(1, .84, moss) * k, lerp(1, .5, moss) * k]; } });
    return s.shade({ reach: c.shade || Math.max(.6, bounds(g.p).max[1] * .8), dark: .5 });
  });
}

/* ---------------------------------------------------------------- the parts */
const slab = (nx, ny, nz) => ny < -.7 ? .15 : nz > .5 ? 1 : nz < -.5 ? .62 : .6;      // fronts are looked at, backs passed by
const round = (nx, ny) => ny < -.75 ? .35 : 1;
const only = (h, ok) => { const I = [], M = []; h.M.forEach((m, t) => { const v = h.I.slice(t * 3, t * 3 + 3); if (v.every(k => ok(h.P[k * 3], h.P[k * 3 + 1], h.P[k * 3 + 2]))) { I.push(...v); M.push(m); } }); return { ...h, I, M }; };
// Plain bodies for things built of many loose boards: the boards themselves are painted on.
const barrel = h => {
  const r = y => { let m = 0; for (const k of h.I) if (Math.abs(h.P[k * 3 + 1] - y) < .012) m = Math.max(m, Math.hypot(h.P[k * 3], h.P[k * 3 + 2])); return m * .995; }, ys = [0, .05, .17, .31, .45, .59, .73, .85, .9], top = r(.89);
  return lathe([[0, .02], [r(.012) - .03, .02], ...ys.map(y => [r(clamp(y, .012, .888)), y]), [top - .035, .9], [top - .04, .858], [0, .858]], 18, { hard: 30 });
};
const keg = () => lathe([[0, 0], [.258, 0], [.313, .3], [.313, .6], [.262, .9], [0, .87]], 6, { hard: 50 });
const chest = h => { const ends = only(h, x => Math.abs(x) > .396); return joined([box(.8, .353, .434, .006), put(box(.82, .049, .451, .012), { at: [0, .351, 0] }), reduce(ends, 190, { hard: 45, keep: .02 })].map(m => ({ p: m.p, n: m.n, uv: m.uv, i: m.i }))); };
// The clod under a root mound: out of sight while it stands, the torn earth when a colleague tips it up behind a fallen tree.
const clod = (s, lod) => s.add(warp(lathe([[0, -.5], [.7, -.42], [1.15, -.24], [1.32, -.05]], [16, 10, 6][lod], { squash: .84 }), (x, y, z) => { const f = noise(x * 1.7, y * 2, z * 1.7, 3) * .12; return [x * (1 + f), y + f * .5, z * (1 + f)]; }, 60), 'earth', { tint: (x, y, z) => { const f = .8 + fbm(x * 3, y * 3, z * 3, 9, 3) * .4; return [f, f * .97, f * .92]; } });
const WEAR = { lichen: .6, grit: .16 };
// skin -> { look, parts: { name: { from, keep (nodes), place, tris: [three levels], hard, density, look, erase, copies ... } } }
const SKINS_OF = {
  skin_tombs: {
    look: { mean: .19, tone: [1, .97, .88], keep: .16, flat: .6, moss: .6, damp: .6, ...WEAR },
    parts: {
      tomb_a: { from: objaverse('000-018', '145f6300e1184cad805e5ece2b09dffc'), place: { turn: [0, 80, 0], square: { above: 3.5, below: 9 }, box: [[-2.7, .45, -1.1], [2.7, 11, 1.1]], height: 1.6 }, tris: [900, 330, 60], density: slab, erase: [{ box: [-.205, .47, .205, 1.5] }, { box: [-.36, .3, .1, .86], back: true }] },
      tomb_b: { from: objaverse('000-102', 'f22a585f7113406d8fb514f1f541274a'), place: { turn: [0, 0, 0], square: { above: 1.5, below: 7 }, box: [[-2.4, .82, -.6], [2.8, 11, 1.2]], height: 1.62 }, tris: [1450, 400, 72], density: slab, erase: [{ box: [-.23, .3, .23, .98] }, { box: [-.38, .87, -.23, 1.03] }, { box: [.19, .87, .36, 1.03] }] },
      tomb_c: { from: objaverse('000-077', '4afb6a4d8844424b9cc466d45c051189'), place: { turn: [0, 70, 0], square: { above: 5 }, box: [[-3.4, 3.6, -1.6], [2.98, 13, 1.1]], height: 1.42 }, tris: [1000, 340, 60], density: slab, erase: [{ box: [-.4, .0, .4, .3] }, { box: [-.4, .55, .4, 1.12] }] }
    }
  },
  skin_slabs: {
    look: { mean: .18, tone: [.98, .98, .89], keep: .38, flat: .5, moss: .55, damp: .6, ...WEAR },
    parts: {
      head_a: { from: objaverse('000-094', '2360392eb7a846b48cf6b1b589c80957'), place: { turn: [0, -25, 0], square: { above: 3, below: 8, roll: -2 }, box: [[-2.2, 2.95, -.8], [2.2, 10.2, -.05]], height: 1.06 }, tris: [420, 160, 36], density: slab, erase: [{ box: [-.36, -.1, .36, .95], back: true }] },
      slab_a: { from: objaverse('000-125', 'af5256bcf12e42ce8c718d8331c77936'), place: { turn: [0, -25, 0], square: { above: 1.4 }, box: [[.9, 1.62, -2.2], [5, 7, -1.35]], height: 1.1 }, tris: [420, 160, 36], density: slab, erase: [{ box: [-.5, -.1, .5, 1.04] }] },
      slab_b: { from: objaverse('000-071', 'd4d5c554cf4b47cfb194b5ae92368720'), place: { turn: [0, -115, 0], square: { above: 2.5 }, box: [[-1.6, 1.25, -.35], [1.6, 4.5, .35]], height: 1.12 }, tris: [900, 320, 44], density: (nx, ny, nz) => ny < -.7 ? .15 : Math.abs(nz) > .5 ? 1 : .55, erase: [{ box: [-.62, -.1, .62, .56] }, { box: [-.2, .93, .2, 1.07] }, { box: [-.52, .58, .52, 1.12], back: true }, { box: [-.12, .4, .13, .7], back: true }] }
    }
  },
  skin_marble: {
    look: { mean: .2, tone: [.99, .98, .9], keep: .2, flat: .6, moss: .5, damp: .6, ...WEAR },
    parts: {
      marble: { from: objaverse('000-005', '40524358a8c84360a748723596fef12f'), place: { turn: [0, -45, 0], square: { above: 2, below: 6.5 }, box: [[-2, .7, -.6], [2, 9, .6]], height: 1.86 }, tris: [1500, 450, 80], density: slab, erase: [{ box: [-.3, .22, .31, 1.2] }, { box: [-.02, 1.2, .24, 1.38] }, { box: [-.03, 1.38, .09, 1.5] }] },
      gargoyle: { from: kept('gargoyle.glb'), place: { height: 1.7, sink: .04 }, tris: [2000, 640, 140], hard: 60, look: { mean: .15, tone: [.95, 1, .9], keep: .25, flat: .3, contrast: .9 } }
    }
  },
  skin_angel: {
    look: { mean: .22, tone: [1, .97, .87], keep: .4, flat: .1, contrast: 1.25, moss: .55, damp: .6, lichen: .4, grit: .1 },
    parts: { angel: { from: repo('eclipse/angel.glb'), place: { height: 4.2, sink: .05, off: [-.12, -.33] }, tris: [2500, 800, 140], hard: 65 } }
  },
  skin_mourning: {
    look: { mean: .19, tone: [1, .97, .87], keep: .5, flat: .1, contrast: 1.2, moss: .45, damp: .6, lichen: .4, grit: .1 },
    parts: { mourning_angel: { from: kept('angels.glb'), place: { height: 3.4, sink: .05 }, tris: [2500, 800, 140], hard: 65 } }
  },
  skin_wood: {
    look: { mean: .1, tone: [1, .93, .8], keep: .5, flat: .45, moss: .35, damp: .5, lichen: 0, grit: .12 },
    parts: {
      stump: { from: polyhaven('tree_stump_01'), place: { turn: [0, 0, 0], keep: (x, y, z) => Math.hypot(x, z) < .62, scale: [1.35, 1.6, 1.35], sink: .12 }, tris: [900, 300, 60], hard: 70, density: () => 1.35 },
      log: { from: polyhaven('dead_tree_trunk'), place: { turn: [0, 90, 0], scale: [2.1, 2.5, 1.64], sink: .03, settle: 1 }, whole: true, tris: [700, 240, 40], hard: 70 },   // straight: others stack it and lay it across posts
      roots: { from: polyhaven('root_cluster_01'), place: { scale: [.76, 1.12, .8], sink: .16, mound: .42 }, tris: [1000, 330, 60], hard: 75, look: { keep: .18, tone: [1, .95, .84] }, density: () => .75, also: clod, copies: [{ at: [0, 0, .42] }, { at: [.1, 0, -.42], rot: [0, 3.05, 0], scale: [1, .92, 1] }] }
    }
  },
  skin_props: {
    look: { mean: .105, tone: [1, .96, .86], keep: .14, flat: .1, moss: .15, damp: .5, lichen: 0, grit: .1 },
    parts: {
      barrel: { from: polyhaven('wine_barrel_01'), place: { scale: [.863, 1.033, .863], sink: 0, parts: 0 }, whole: true, tris: [700, 220, 60], low: barrel, far: keg, hard: 30, reach: .05, outer: true, look: { wear: d => d.metal > 90 ? [.036, .032, .028].map((v, q) => v * (1 + d.f * .6 + d.g * .5) + [.022, .01, .003][q] * smooth(-.05, .35, d.g + d.f * .5)) : Math.hypot(d.x, d.y - .41) < .055 && d.z > 0 && d.l > .2 ? [.05, .04, .03] : null } },
      crate: { from: polyhaven('wooden_crate_01'), place: { scale: 1.15, sink: 0, parts: 0 }, whole: true, tris: [330, 330, 36], low: chest, far: () => box(.82, .4, .447), hard: 35, reach: .05, outer: true, copies: [{ at: [0, 0, .25] }, { at: [.02, 0, -.25], rot: [0, 3.2, 0] }, { at: [.03, .4, .02], rot: [0, .5, 0] }] }
    }
  },
  skin_car: {
    look: { mean: .15, tone: [1, .95, .82], keep: .3, flat: .1, contrast: 1.1, moss: .3, damp: .7, lichen: 0, grit: .14 },
    parts: { car: { from: polyhaven('covered_car'), place: { scale: [1.03, 1.06, 1], sink: .2, parts: 0 }, tris: [2400, 800, 130], spare: 2.6, hard: 60, look: { wear: d => d.kind === 0 ? d.rgb.map((v, q) => (d.l * .12 + .03) * [1.1, .8, .55][q]) : null } } }
  }
};
// Rocks wear the tileable `rock`: part -> { from, place, tris, look }
const ROCKS = {
  boulder_a: { from: polyhaven('namaqualand_boulder_03', '1k'), place: { turn: [0, 90, 0], scale: [1.05, 1.58, 1.12], sink: .24 }, tris: [1800, 480, 90] },
  boulder_b: { from: polyhaven('boulder_01', '1k'), place: { turn: [22, 90, 0], scale: [1.32, 1.72, 1.7], sink: .32 }, tris: [1600, 440, 80] },
  boulder_c: { from: polyhaven('namaqualand_boulder_04', '1k'), place: { turn: [0, 0, 0], scale: [1.82, 1.8, 1.55], sink: .3 }, tris: [2200, 560, 100] },
  rock_a: { from: polyhaven('namaqualand_boulder_06', '1k'), place: { turn: [0, 90, 0], scale: [1, 1.15, 1.35], sink: .12 }, tris: [420, 150, 36], fine: 2.2 },
  rock_b: { from: polyhaven('namaqualand_boulder_05', '1k'), place: { turn: [0, 0, 0], scale: [.68, 1, 1.15], sink: .1 }, tris: [320, 120, 30], fine: 2.2 }
};
// Small stones lying about, half sunk: seven scanned pebbles turned and scaled anew each time.
async function scree() {
  const R = rng(77), kinds = []; for (const k of [1, 2, 3, 4, 5, 6]) { const h = place(await read(polyhaven('moon_rock_0' + k, '1k'), null, 256), { height: 1, sink: 0 }); kinds.push([44, 20, 8].map(n => reduce(h, n, { hard: 40, keep: .02 }))); }
  const out = [0, 1, 2].map(() => new Shape()); let n = 0;
  for (let k = 0; k < 26; k++) {
    const a = k * 2.4 + R() * .9, r = 1.2 * Math.sqrt((k * 7 % 26 + R()) / 26), s = k < 4 ? R.range(.26, .36) : k < 12 ? R.range(.14, .24) : R.range(.07, .13), kind = kinds[k % 6], w = [s, s * R.range(.7, 1), s], t = R.range(.75, 1.25), o = { at: [Math.cos(a) * r, -s * .3, Math.sin(a) * r * .95], rot: [R.range(-.4, .4), R() * 6.283, R.range(-.4, .4)], scale: w }, base = bounds(kind[0].p).size, grow = 1 / Math.max(base[0], base[2]) * 1.5; o.scale = w.map(v => v * grow * (.8 + base[1] * .2));
    out.forEach((S, lod) => { if (lod === 2 && k >= 14) return; const g = boxUV(put(kind[lod], o)); g.uv = g.uv.map(v => v * 3); S.add(g, 'rock', { tint: (x, y, z, nx, ny) => { const m = .5 * smooth(.4, .95, ny + fbm(x * 4, y * 4, z * 4, 3, 2) * .6), d = .5 * smooth(.12, -.02, y); return [t * lerp(1.1, .8, m) * (1 - d), t * lerp(1.08, .9, m) * (1 - d), t * lerp(1, .55, m) * (1 - d)]; } }); });
  }
  return out.map(S => S.shade({ reach: .4, dark: .4 }));
}

/* ---------------------------------------------------------------- the crypt */
// The scan-like crypt in models/eclipse wears a cross in its windows and on its gable, and one skin for a whole house is a
// blur at arm's length. So its form is built anew over the same plan, without either, in the tileable surfaces.
const block = box;
// `d` is the level: 0 everything, 1 without bevels, shafts and fittings, 2 walls, roof, piers and a dark door.
function crypt(d = 0) {
  const near = d === 0, far = d === 2, s = new Shape(), R = rng(9), box = (w, h, e, bevel = 0) => block(w, h, e, near ? bevel : 0), pointed = (w, foot, spring, n = 5) => {          // a pointed arch: foot to foot over its top
    n = near ? n : far ? 1 : 3;
    const l = [[w / 2, foot], [w / 2, spring]], r = w * 1.05, a1 = Math.acos((r - w / 2) / r); for (let k = 1; k <= n; k++) { const a = a1 * k / n; l.push([w / 2 - r + r * Math.cos(a), spring + r * Math.sin(a)]); } return [...l, ...l.slice(0, -1).reverse().map(p => [-p[0], p[1]])];
  };
  // weather: soot under ledges, rain streaks, moss where water stands, damp at the foot
  const stone = (base = 1, warm = 0) => (x, y, z, nx, ny, nz) => {
    const f = fbm(x * .9, y * .9, z * .9, 31, 4), g = fbm(x * 4, y * 4, z * 4, 32, 3), run = fbm(x * 5 + z * 5, y * .55, z * .7, 33, 3) * (1 - Math.abs(ny)), moss = .75 * smooth(.2, .85, ny * .8 + f * .6 + g * .3), foot = .55 * smooth(1.1, -.1, y + f * .8 + g * .2), dark = .38 * smooth(.0, .55, run + f * .2);
    const k = base * (.6 + f * .2 + g * .08) * (1 - foot) * (1 - dark); return [k * lerp(1 + warm, .62, moss), k * lerp(1, .7, moss), k * lerp(.95 - warm, .38, moss)];
  };
  const worn = (m, amp = .012, max = 1.1) => far ? m : !near ? split(m, 1.8) : warp(split(m, max), (x, y, z) => [x + noise(x * 1.7, y * 1.7, z * 1.7, 5) * amp, y + noise(x * 1.9, y * 1.3, z * 1.9, 6) * amp * .8, z + noise(x * 1.7, y * 1.7, z * 1.7, 7) * amp], 35);
  const add = (m, o = {}, t = stone(), layer = 'stone') => s.add(m, layer, { ...o, tint: t });
  // steps of the plinth
  add(worn(box(4.3, .5, 4.9, .05), .02), { at: [0, -.14, -.05] }); add(worn(box(3.95, .3, 4.5, .05), .014), { at: [0, .28, -.08] });
  add(worn(box(1.9, .3, .62, .04), .015), { at: [.03, -.12, 2.55], rot: [0, .02, .012] }); add(worn(box(1.6, .24, .4, .04), .012), { at: [0, .12, 2.32] });
  // side walls: three blind arches each, cut from a slab before a darker wall
  const L = 3.5, H = 2.35, y0 = .56; add(split(box(2.96, H, 3.4), 1.3), { at: [0, y0, -.2] }, stone(.62));
  const bay = L / 3, wall = extrude([[-L / 2, 0], [L / 2, 0], [L / 2, H], [-L / 2, H]], .2, { holes: far ? [] : [-1, 0, 1].map(k => pointed(.78, .34, 1.25, 4).map(p => [p[0] + k * bay, p[1]]).reverse()) });
  for (const q of [-1, 1]) {
    add(split(wall, near ? 1.2 : 1.9), { at: [q * 1.5, y0, -.1], rot: [0, q * Math.PI / 2, 0] });
    if (near) for (const k of [-.5, .5]) add(cylinder(.055, 1.5, 6, { caps: false }), { at: [q * 1.62, y0 + .3, -.1 + k * bay] }, stone(.9));                             // little shafts between them
    add(worn(box(.26, .16, 3.8, .05)), { at: [q * 1.62, y0 + H - .06, -.1] });                                                        // cornice
  }
  // back: a plain gable; front: a gable with coping, a deep pointed door
  const gable = (w, h, rise) => [[-w / 2, 0], [w / 2, 0], [w / 2, h], [0, h + rise], [-w / 2, h]];
  add(worn(extrude(gable(3.3, H, 1.45), .24), .008, 1.1), { at: [0, y0, -1.96] });
  add(worn(extrude(gable(3.42, H + .05, 1.62), .34, { holes: [pointed(1.36, -.001, 1.12, 6).map(p => [p[0], Math.max(p[1], .002)]).reverse()] }), .008, .9), { at: [0, y0, 1.78] });
  const ring = (w, d, t, z, spring = 1.12) => { const o = pointed(w + t * 2, 0, spring, 6), i = pointed(w, 0, spring, 6); return put(extrude([...o, ...i.reverse()], d), { at: [0, y0, z] }); };
  if (!far) add(ring(1.4, .12, .13, 2.0)); if (near) { add(ring(1.1, .16, .13, 1.8), {}, stone(.85)); add(ring(1.72, .07, .06, 1.98), {}, stone(1.05)); }
  add(put(extrude(pointed(1.12, 0, 1.12, 6), .07), { at: [0, y0, 1.68] }), {}, (x, y) => { const f = fbm(x * 3, y * .8, 0, 4, 3), k = (.5 + f * .3) * lerp(.55, 1, smooth(.5, 1.4, y)); return [k, k * .96, k * .86].map(v => v * (near ? 1 : .6)); }, 'planks');
  if (near) for (const h of [.42, 1.12]) add(box(1.0, .075, .03, .008), { at: [0, y0 + h, 1.725] }, [.55, .5, .46], 'iron');
  if (near) s.add(put(lathe([[.062, -.012], [.085, 0], [.062, .012], [.045, 0], [.062, -.012]], 8), { rot: [Math.PI / 2, 0, 0] }), 'iron', { at: [.3, y0 + .78, 1.745], tint: [.5, .46, .42] });
  // an eye over the door: a blind ring, its glass long gone
  const eye = (r, t) => put(lathe([[r, -.06], [r + t, -.06], [r + t, .06], [r, .06], [r, -.06]], 12), { rot: [Math.PI / 2, 0, 0] }); if (near) add(eye(.17, .07), { at: [0, y0 + 3.02, 1.97] }); if (!far) add(put(cylinder(.18, .02, near ? 12 : 6), { rot: [Math.PI / 2, 0, 0] }), { at: [0, y0 + 3.02, 1.945] }, [.1, .1, .1]);
  // coping on both gables: slabs laid up the slope, one slipped
  for (const [z, w, rise] of [[1.78, 3.42, 1.62], [-1.96, 3.3, 1.45]]) for (const q of [-1, 1]) { const a = Math.atan2(rise, w / 2), len = Math.hypot(rise, w / 2) - .1; const N = far ? 1 : 3; for (let k = 0; k < N; k++) { const t = .06 + (k + .5) / N * .94, gone = z < 0 && q > 0 && k === 2; if (gone) continue; add(worn(box(len / N - .012, .13, .4, .03), .012, 1), { at: [q * w / 2 * (1 - t) + q * .06, y0 + H + .05 + rise * t - .03 + R.range(-.012, .012), z], rot: [0, R.range(-.025, .025), -q * a] }); } }
  // roof: slates in sagging rows, thin at the eaves, a few slipped away
  const roof = (q, z0, z1) => sheet((u, v) => { const z = lerp(z0, z1, u), sag = -.11 * Math.sin(u * Math.PI) * (1 - v * .3) - .07 * Math.sin(v * Math.PI); return [q * lerp(1.86, 0, v), y0 + H - .02 + v * 1.5 + sag + noise(u * 9, v * 5, q, 3) * .02, z]; }, near ? 6 : far ? 1 : 3, near ? 4 : far ? 1 : 2, { width: Math.abs(z1 - z0), height: 2.4, double: false });
  const slate = (x, y, z) => { const f = fbm(x * 1.6, y * 1.6, z * 1.6, 12, 3), g = fbm(x * 6, y * 6, z * 6, 13, 2), m = smooth(-.05, .5, f + g * .3 + (3.6 - y) * .12); return [lerp(1.7, 1.25, m) + g * .3, lerp(1.68, 1.4, m) + g * .3, lerp(1.64, .85, m) + g * .25]; };
  s.add(roof(1, 1.62, -1.86), 'slate', { tint: slate }); s.add(roof(-1, -1.86, 1.62), 'slate', { tint: slate });
  if (near) for (const q of [-1, 1]) s.add(box(.07, .06, 3.46), 'slate', { at: [q * 1.86, y0 + H - .09, -.12], tint: [.5, .5, .46] });
  if (!far) for (let k = 0; k < 5; k++) add(worn(box(.24, .15, .66, .05), .012, 1), { at: [R.range(-.02, .02), y0 + H + 1.4 - .1 * Math.sin((k + .5) / 5 * Math.PI), 1.28 - k * .69], rot: [R.range(-.03, .03), R.range(-.04, .04), R.range(-.05, .05)] });
  // piers at the corners with their pinnacles; one has lost its point
  for (const [x, z, k] of [[-1.66, 1.74, 0], [1.66, 1.74, 1], [-1.62, -1.94, 2], [1.62, -1.94, 3]]) {
    const h = k === 1 ? .34 : 1.25; add(worn(box(.62, .9, .62, .04), .014), { at: [x, .5, z] }); add(worn(box(.52, 2.0, .52, .035), .012), { at: [x, 1.38, z] }); add(worn(box(.64, .13, .64, .04)), { at: [x, 3.3, z] });
    if (!far) for (let g = 0; g < 4; g++) add(extrude([[-.26, 0], [.26, 0], [0, .42]], .06), { at: [x + Math.sin(g * Math.PI / 2) * .27, 3.42, z + Math.cos(g * Math.PI / 2) * .27], rot: [0, g * Math.PI / 2, 0] });
    add(put(warp(split(lathe([[.33, 0], [lerp(.33, .035, h / 1.25), h], [0, h + (k === 1 ? .06 : .03)]], 4, { hard: 10 }), near ? .7 : 9), (a, b, c) => [a + (k === 1 && b > .2 ? noise(a * 9, b, c * 9, 4) * .08 : 0), b + (k === 1 && b > .2 ? noise(a * 7, 2, c * 7, 8) * .14 : 0), c], 20), { rot: [0, Math.PI / 4, 0] }), { at: [x, 3.42, z] });
    if (near && k !== 1) add(lathe([[0, -.085], [.07, -.045], [.085, 0], [.07, .045], [0, .085]], 6), { at: [x, 3.42 + h + .05, z] });
  }
  // on the gable's point: an urn, half of it gone
  add(warp(lathe([[.2, 0], [.2, .1], [.09, .16], [.075, .24], [.17, .38], [.2, .52], [.17, .6], [0, .56]], near ? 8 : far ? 3 : 5, { hard: 50 }), (x, y, z) => [x, y - (x > .02 && y > .4 ? .13 : 0), z], 45), { at: [0, y0 + H + 1.7, 1.78], rot: [.03, .4, -.04] }); add(box(.36, .26, .44, .03), { at: [0, y0 + H + 1.46, 1.78] });
  return unseen(s.shade({ reach: 1.8, dark: far ? .5 : .26 }), near ? .003 : .012);
}
// Drops what no eye reaches from a finished Shape (backs of blocks, ends inside walls), then the points a flat face can spare.
function unseen(s, error) {
  const o = new Shape(), all = [...s.groups];
  for (const [layer, g] of all) {
    const rest = { p: [], i: [] }; for (const [l, q] of all) if (l !== layer) { const b = rest.p.length / 3; for (const v of q.p) rest.p.push(v); for (const v of q.i) rest.i.push(v + b); }
    let m = seen(g, .02, rest); const V = m.p.length / 3, at = new Float32Array(V * 6); for (let k = 0; k < V; k++) at.set([m.n[k * 3], m.n[k * 3 + 1], m.n[k * 3 + 2], m.c[k * 4], m.c[k * 4 + 1], m.c[k * 4 + 2]], k * 6);
    const [i] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(m.i), Float32Array.from(m.p), 3, at, 6, [.5, .5, .5, .1, .1, .1], null, 12, error, []); m = compact({ ...m, i: Array.from(i) });
    const k = TILE[layer] || 1; o.add({ ...m, uv: m.uv.map(v => v * k) }, layer);
  }
  return o;
}
export async function make(name) {
  const { look, parts } = SKINS_OF[name], jobs = [], t0 = Date.now();
  for (const [part, c] of Object.entries(parts)) {
    const h = c.scan ? await c.scan() : place(await read(c.from, c.keep, c.max || 2048), c.place), m0 = c.low ? c.low(h) : reduce(h, c.tris[0] * (c.spare || 1), c), m = c.whole ? m0 : seen(m0), w = await unwrap(m, c.unwrap);
    const j = { ...c, name: part, id: jobs.length, h, m: w.m, charts: w.charts }, third = await unwrap(c.far ? c.far() : distant(j), { cost: 24 }), fine = c.density || (() => 1), share = c.third || .36; j.third = third.m;
    // (its own painting, coarse, copied from the finished one of the first level: that knows no hidden insides, a scan does)
    const from = { P: Float32Array.from(w.m.p), N: Float32Array.from(w.m.n), U: w.m.uv, I: w.m.i, M: new Array(w.m.i.length / 3).fill(0), tex: [{ factor: [1, 1, 1, 1] }] };
    jobs.push(j, { name: part + ' far', id: jobs.length + 1, copy: true, h: from, m: third.m, charts: third.charts, density: (...v) => fine(...v) * share, reach: .12 }); console.log('  ', part.padEnd(16), h.M.length, '->', m.i.length / 3, 'triangles,', w.charts.length, 'pieces', Date.now() - t0, 'ms');
  }
  const fine = pack(jobs), n = FINE * FINE, S = { cover: new Float32Array(n), color: new Float32Array(n * 3), normal: new Float32Array(n * 3), at: new Float32Array(n * 3), up: new Float32Array(n * 3), rough: new Float32Array(n), src: new Int32Array(n), open: new Float32Array(n).fill(-1), owner: new Uint8Array(n), kind: new Uint8Array(n), metal: new Uint8Array(n) };
  console.log('  ', fine.toFixed(0), 'dots a metre', Date.now() - t0, 'ms'); for (const j of jobs) bake(j, S);
  // (crevice shade was taken for one dot in four: the others borrow it)
  for (let y = 0; y < FINE; y++) for (let x = 0; x < FINE; x++) { const k = y * FINE + x, q = (y & ~1) * FINE + (x & ~1); if (S.cover[k] && S.open[k] < 0) S.open[k] = S.open[q] >= 0 ? S.open[q] : 1; }
  await finish(name, S, jobs, look);
  for (const j of jobs) { if (!j.third) continue; const out = levels(j, name); if (j.also) out.forEach((s, lod) => j.also(s, lod)); await write(j.name, out); }
  console.log('  ', Date.now() - t0, 'ms');
}
if (process.argv[1] && path.resolve(process.argv[1]) === new URL(import.meta.url).pathname) {
  const want = process.argv.slice(2), all = Object.keys(SKINS_OF);
  for (const [n, c] of Object.entries(ROCKS)) if (!want.length || want.includes(n) || want.includes('rocks')) await write(n, tiled(c, place(await read(c.from, null, 1024), c.place), 'rock'));
  if (!want.length || want.includes('scree') || want.includes('rocks')) await write('scree', await scree());
  if (!want.length || want.includes('crypt')) await write('crypt', [crypt(0), crypt(1), crypt(2)]);
  for (const s of all) if (!want.length || want.includes(s) || Object.keys(SKINS_OF[s].parts).some(p => want.includes(p))) await make(s);
}
export { read, place, objaverse, polyhaven, repo, reduce, tree, bounds, SKINS_OF };
