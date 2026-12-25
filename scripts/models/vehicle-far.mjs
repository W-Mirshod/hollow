// Gives a vehicle's GLB (made by vehicle.mjs) one more node, 'far': the whole thing as one mesh of three to five
// thousand triangles and one small picture made of all its own, for vehicles.js to draw from FAR metres on: one draw instead of twelve and more.
//   node scripts/models/vehicle-far.mjs pickup=.05 scout=.06 gunship=.06      (kind=metres it may stray)
// Needs @gltf-transform, meshoptimizer and sharp, as vehicle.mjs does.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { quantize, prune } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mat4, vec3 } from 'gl-matrix';

await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]); MeshoptSimplifier.useExperimentalFeatures = true;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const DIR = process.env.VEHICLES || 'public/models/vehicles', linear = v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4, smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// what nobody makes out from there: dials and sticks. And the glass, which vehicles.js goes on drawing: it is see-through.
const INSIDE = /^(gyroscope|compteur|miles|joystic|ecran_pilote|engrenage|pulsateur|UCB_GLASS_CLEAN|vitre|cabine)$/;
// The pickup's old paint as vehicles.js mixes it for each pixel (age()), here for each corner; before the .6 all others get.
function paint(p, n) {
  const wave = (a, b, c) => Math.sin(p[0] * a + Math.sin(p[1] * b) * 1.7 + Math.sin(p[2] * c) * 2.1), k = (wave(3.1, 5.3, 2.3) + wave(8.7, 11.9, 6.1) * .55 + wave(23, 31, 19) * .3) * .54;
  const rust = smooth(.42, .62, k), mud = 1 - smooth(.42, 1.02, p[1] + k * .16), ash = smooth(.55, .95, n[1]) * (k * .25 + .5), mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  return mix(mix(mix([.058, .083, .068].map(v => v * (k * .16 + 1)), [.115, .046, .02], rust), [.13, .095, .057], mud * .8), [.17, .152, .118], ash).map(v => v / .6);
}
// Which triangles are seen from anywhere outside, from the sides and from above: the whole thing is drawn flat from 40 sides,
// 300 dots high and wide, and each dot remembers the nearest triangle.
function seenOnes(P) {
  const T = P.length / 9, hit = new Uint8Array(T), S = 300, near = new Float32Array(S * S), who = new Int32Array(S * S); let far = 0; for (const v of P) far = Math.max(far, Math.abs(v)); const k = S / 2 / (far * 1.75);
  for (let turn = 0; turn < 40; turn++) {
    const yaw = turn * 2.39996, up = [.02, .15, .4, .9][turn & 3], c = Math.cos(yaw), s = Math.sin(yaw), cu = Math.cos(up), su = Math.sin(up); near.fill(-1e9); who.fill(-1);
    for (let t = 0; t < T; t++) {
      const x = [], y = [], z = []; for (let e = 0; e < 3; e++) { const a = P[t * 9 + e * 3], b = P[t * 9 + e * 3 + 1], d = P[t * 9 + e * 3 + 2], r = a * s + d * c; x.push((a * c - d * s) * k + S / 2); y.push((b * cu - r * su) * k + S / 2); z.push(r * cu + b * su); }
      const area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0]); if (Math.abs(area) < 1e-9) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(...y) - .5)); j <= Math.min(S - 1, Math.max(...y)); j++) for (let i = Math.max(0, Math.ceil(Math.min(...x) - .5)); i <= Math.min(S - 1, Math.max(...x)); i++) {
        const u = ((i - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (j - y[0])) / area, v = ((x[1] - x[0]) * (j - y[0]) - (i - x[0]) * (y[1] - y[0])) / area; if (u < 0 || v < 0 || u + v > 1) continue;
        const d = z[0] + (z[1] - z[0]) * u + (z[2] - z[0]) * v, o = j * S + i; if (d > near[o]) { near[o] = d; who[o] = t; }
      }
    }
    for (const t of who) if (t >= 0) hit[t] = 1;
  }
  return hit;
}
for (const arg of process.argv.slice(2)) {
  const [kind, stray] = arg.split('='), file = `${DIR}/${kind}.glb`, doc = await io.read(file), root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
  for (const n of root.listNodes()) if (n.getName() === 'far') { n.getMesh()?.dispose(); n.dispose(); } for (const x of [...root.listMaterials(), ...root.listTextures()]) if (x.getName() === 'far') x.dispose();
  const P = [], N = [], C = [], U = [], G = [], cells = new Map(), W = 512; let shelfX = 0, shelfY = 0, shelfH = 0;
  // Every picture at a quarter of its size, side by side in one, the biggest first; a white corner for what has none.
  const skins = new Set(); for (const m of root.listMaterials()) if (m.getBaseColorTexture() && !INSIDE.test(m.getName())) skins.add(m.getBaseColorTexture());
  for (const t of [...skins, null].sort((a, b) => (b ? b.getSize()[1] : 8) - (a ? a.getSize()[1] : 8))) {
    const [w, h] = t ? t.getSize().map(v => Math.max(32, v >> 2)) : [8, 8], pad = 4; if (shelfX + w + pad * 2 > W) { shelfX = 0; shelfY += shelfH; shelfH = 0; }
    const body = t ? sharp(Buffer.from(t.getImage())).removeAlpha().resize(w, h, { fit: 'fill' }) : sharp({ create: { width: w, height: h, channels: 3, background: '#ffffff' } });
    cells.set(t, { x: shelfX + pad, y: shelfY + pad, w, h, input: await sharp(await body.png().toBuffer()).extend({ top: pad, bottom: pad, left: pad, right: pad, extendWith: 'copy' }).png().toBuffer(), left: shelfX, top: shelfY }); shelfX += w + pad * 2; shelfH = Math.max(shelfH, h + pad * 2);
  }
  const H = shelfY + shelfH, atlas = await sharp({ create: { width: W, height: H, channels: 3, background: '#404040' } }).composite([...cells.values()].map(c => ({ input: c.input, left: c.left, top: c.top }))).webp({ quality: 82 }).toBuffer();
  for (const node of root.listNodes()) {
    const mesh = node.getMesh(); if (!mesh) continue; const M = node.getWorldMatrix(), R = mat4.transpose(mat4.create(), mat4.invert(mat4.create(), M));
    for (const prim of mesh.listPrimitives()) {
      const m = prim.getMaterial(); if (INSIDE.test(m.getName())) continue; const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL'), uv = prim.getAttribute('TEXCOORD_0'), index = prim.getIndices().getArray();
      const own = kind === 'pickup' && m.getName() === 'body', t = !own && m.getBaseColorTexture() || null, cell = cells.get(t), f = m.getBaseColorFactor(); let ou = 0, ov = 0;
      for (const [at, i] of index.entries()) {
        if (t && at % 3 === 0) { const q = [0, 1, 2].map(k => uv.getElement(index[at + k], [])); ou = Math.floor(Math.min(...q.map(v => v[0])) + 1e-4); ov = Math.floor(Math.min(...q.map(v => v[1])) + 1e-4); }
        const p = vec3.transformMat4([], pos.getElement(i, []), M), n = nor.getElement(i, []), w = [R[0] * n[0] + R[4] * n[1] + R[8] * n[2], R[1] * n[0] + R[5] * n[1] + R[9] * n[2], R[2] * n[0] + R[6] * n[1] + R[10] * n[2]]; vec3.normalize(w, w);
        const c = own ? paint(p, w) : [f[0], f[1], f[2]];
        const q = t ? uv.getElement(i, []).map((v, k) => Math.min(1, Math.max(0, v - [ou, ov][k]))) : [.5, .5]; U.push((cell.x + q[0] * cell.w) / W, (cell.y + q[1] * cell.h) / H);
        P.push(...p); N.push(...w); C.push(...c); G.push(own ? 0 : 1 + [...cells.keys()].indexOf(t));
      }
    }
  }
  // one corner for all that are alike, and only what is seen
  const hit = seenOnes(P), seen = new Map(), all = new Uint32Array(P.length / 3), p = [], a = [], g = [];
  for (let i = 0; i < all.length; i++) {
    if (!hit[i / 3 | 0]) continue;
    const key = G[i] + '|' + [0, 1, 2].map(k => Math.round(P[i * 3 + k] * 500)).join() + '|' + [0, 1, 2].map(k => Math.round(N[i * 3 + k] * 8)).join() + '|' + [0, 1, 2].map(k => Math.round(Math.sqrt(C[i * 3 + k]) * 12)).join() + '|' + [0, 1].map(k => Math.round(U[i * 2 + k] * 256)).join(); let j = seen.get(key);
    if (j === undefined) { j = p.length / 3; seen.set(key, j); for (let k = 0; k < 3; k++) p.push(P[i * 3 + k]); for (let k = 0; k < 3; k++) a.push(N[i * 3 + k]); for (let k = 0; k < 3; k++) a.push(C[i * 3 + k]); a.push(U[i * 2], U[i * 2 + 1]); g.push(G[i]); } all[i] = j;
  }
  const ids = all.filter((j, i) => hit[i / 3 | 0]);
  const pos = new Float32Array(p), at = new Float32Array(a), size = MeshoptSimplifier.getScale(pos, 3), lock = new Uint8Array(p.length / 3);
  const thin = (list, error, flags) => MeshoptSimplifier.simplifyWithAttributes(list, pos, 3, at, 8, [.02, .02, .02, .3, .3, .3, 1.2, 1.2].map(v => v / size), lock, 0, error / size, flags)[0];
  // (each picture's own triangles by themselves: thinned together, a corner moves from one picture to the next and what lies between
  // shows a stretch of all that is in between, a pale smear)
  const thinned = []; for (const k of new Set(g)) for (const v of thin(ids.filter((v, i) => g[ids[i - i % 3]] === k), +stray, ['Prune', 'Regularize'])) thinned.push(v);
  let left = Uint32Array.from(thinned);
  // Bars and rails are thinner than that and would be gone, and a pale grille is what one knows a car by: every piece that lost
  // a third of its surface and is long enough to be missed is thinned by itself, much less.
  const spot = new Map(), up = [], root2 = v => { while (up[v] !== v) v = up[v] = up[up[v]]; return v; }, of = Uint32Array.from({ length: p.length / 3 }, (_, v) => { const key = [0, 1, 2].map(k => Math.round(pos[v * 3 + k] * 500)).join(); if (!spot.has(key)) { spot.set(key, up.length); up.push(up.length); } return spot.get(key); });
  for (let t = 0; t < ids.length; t += 3) { const x = root2(of[ids[t]]); up[root2(of[ids[t + 1]])] = x; up[root2(of[ids[t + 2]])] = x; }
  const pieces = new Map(), area = (l, t) => { const [i, j, k] = [l[t] * 3, l[t + 1] * 3, l[t + 2] * 3], q = [0, 1, 2].map(e => pos[j + e] - pos[i + e]), r = [0, 1, 2].map(e => pos[k + e] - pos[i + e]); return Math.hypot(q[1] * r[2] - q[2] * r[1], q[2] * r[0] - q[0] * r[2], q[0] * r[1] - q[1] * r[0]); };
  for (let t = 0; t < ids.length; t += 3) { const id = root2(of[ids[t]]); let q = pieces.get(id); if (!q) pieces.set(id, q = { was: 0, is: 0, list: [], lo: [9e9, 9e9, 9e9], hi: [-9e9, -9e9, -9e9] }); q.was += area(ids, t); for (let e = 0; e < 3; e++) { const v = ids[t + e]; q.list.push(v); for (let k = 0; k < 3; k++) { q.lo[k] = Math.min(q.lo[k], pos[v * 3 + k]); q.hi[k] = Math.max(q.hi[k], pos[v * 3 + k]); } } }
  for (let t = 0; t < left.length; t += 3) pieces.get(root2(of[left[t]])).is += area(left, t);
  const lost = new Set([...pieces].filter(([, q]) => q.is < q.was * .67 && Math.max(...q.hi.map((v, k) => v - q.lo[k])) > .45).map(([id]) => id)), out = [];
  for (let t = 0; t < left.length; t += 3) if (!lost.has(root2(of[left[t]]))) out.push(left[t], left[t + 1], left[t + 2]);
  for (const id of lost) for (const v of thin(Uint32Array.from(pieces.get(id).list), +stray / 4, ['Regularize'])) out.push(v);
  left = Uint32Array.from(out);
  // A corner that stood for a rounded edge may now stand for a whole door, and look the wrong way: the sun would light it as if
  // it were the bonnet. One that looks far past its own triangle takes the triangle's way.
  const turned = new Map(), more = Array.from(at), where = Array.from(pos);
  for (let t = 0; t < left.length; t += 3) {
    const v = [left[t], left[t + 1], left[t + 2]], e = [1, 2].map(k => [0, 1, 2].map(c => pos[v[k] * 3 + c] - pos[v[0] * 3 + c])), f = vec3.normalize([], vec3.cross([], e[0], e[1])), look = v.map(i => at.slice(i * 8, i * 8 + 3));
    if (look[0][0] * f[0] + look[0][1] * f[1] + look[0][2] * f[2] + vec3.dot(look[1], f) + vec3.dot(look[2], f) < 0) vec3.negate(f, f);
    for (let k = 0; k < 3; k++) if (vec3.dot(look[k], f) < .75) { const key = v[k] + '|' + f.map(n => Math.round(n * 6)).join(); let j = turned.get(key); if (j === undefined) { j = where.length / 3; turned.set(key, j); where.push(...pos.subarray(v[k] * 3, v[k] * 3 + 3)); more.push(...f, ...at.subarray(v[k] * 8 + 3, v[k] * 8 + 8)); } left[t + k] = j; }
  }
  const [remap, count] = MeshoptEncoder.reorderMesh(left, true, true), one = (w, get) => { const o = new Float32Array(count * w); for (let v = 0; v < remap.length; v++) if (remap[v] !== 0xffffffff) for (let k = 0; k < w; k++) o[remap[v] * w + k] = get(v, k); return o; };
  const buffer = root.listBuffers()[0], make = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer);
  const col = one(3, (v, k) => more[v * 8 + 3 + k]), c16 = Uint16Array.from(col, v => Math.round(Math.min(1, v) * 65535));
  const nrm = one(3, (v, k) => more[v * 8 + k]), n8 = Int8Array.from(nrm, v => Math.round(Math.max(-1, Math.min(1, v)) * 127));
  const prim = doc.createPrimitive().setAttribute('POSITION', make('VEC3', one(3, (v, k) => where[v * 3 + k]))).setAttribute('NORMAL', make('VEC3', n8).setNormalized(true)).setAttribute('COLOR_0', make('VEC3', c16).setNormalized(true)).setAttribute('TEXCOORD_0', make('VEC2', Uint16Array.from(one(2, (v, k) => more[v * 8 + 6 + k]), v => Math.round(v * 65535))).setNormalized(true)).setMaterial(doc.createMaterial('far').setBaseColorTexture(doc.createTexture('far').setImage(new Uint8Array(atlas)).setMimeType('image/webp'))).setIndices(make('SCALAR', Uint16Array.from(left)));
  scene.addChild(doc.createNode('far').setMesh(doc.createMesh('far').addPrimitive(prim)));
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  await io.write(process.env.OUT ? `${process.env.OUT}/${kind}.glb` : file, doc); console.log(kind, all.length / 3, 'seen', ids.length / 3, '->', left.length / 3, 'triangles,', lost.size, 'rails', count, 'corners, picture', W, H, atlas.length >> 10, 'KB');
}
