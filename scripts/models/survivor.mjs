// Turns a downloaded rigged character (a Sketchfab export with a Mixamo skeleton) into the co-op survivor's body:
// - the static props it was posed with (its rifle, loose patches) go; static gear it wears (cfg.bind) is skinned
//   rigidly to a bone so it moves with the body;
// - the skeleton is baked into its bind pose (the T-pose the mesh was skinned in), in metres, y up, the mesh in the
//   same space, every wrapper node gone, bones renamed to plain Mixamo names (Hips, Spine, LeftArm, ...);
// - every material goes into one texture atlas (base colour with its factors baked in, normal, metal-roughness), each
//   texture cropped to the part of it the mesh uses, so the whole body is one draw call;
// - everything joins into one primitive, simplified to cfg.ratio, textures WebP, geometry meshopt-compressed.
// Usage: node survivor.mjs <in.glb> <out.glb> '<json cfg>'
//   cfg: { drop: regex of node names to delete (with their children), bind: [[regex, bone]], ratio, error,
//          atlas: base colour atlas size, normal: normal atlas size, mr: metal-roughness atlas size, big: [material names given a double cell],
//          skip: [material names left out], tint: { material: [r,g,b] } (linear multipliers on top of the factor) }
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, weld, simplify, meshopt, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { Matrix4, Matrix3, Vector3, Quaternion } from 'three';

const [, , input, output, cfgJson] = process.argv;
const cfg = Object.assign({ drop: '^$', bind: [], ratio: 0.4, error: 0.004, atlas: 2048, normal: 1024, mr: 1024, big: ['uniform'], skip: [], tint: {} }, JSON.parse(cfgJson || '{}'));
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const root = doc.getRoot();
const scene = root.getDefaultScene() || root.listScenes()[0];
// The source's own animation goes, with its channels and samplers (they hold its keyframe accessors).
for (const a of root.listAnimations()) { for (const c of a.listChannels()) c.dispose(); for (const s of a.listSamplers()) s.dispose(); a.dispose(); }
for (const s of root.listScenes()) if (s !== scene) s.dispose();

const skin = root.listSkins()[0];
if (!skin) throw new Error('no skin');
const joints = skin.listJoints();
const jointSet = new Set(joints);
const M = a => new Matrix4().fromArray(a);
const world = n => M(n.getWorldMatrix());
const ibmArr = skin.getInverseBindMatrices().getArray();
const ibm = joints.map((_, i) => new Matrix4().fromArray(ibmArr, i * 16));
const skinned = root.listNodes().filter(n => n.getSkin() === skin && n.getMesh());

// Bind pose of every joint in world space (as three.js reads a skin, the skinned mesh node's own transform is
// ignored: its vertices are already where the bind pose puts them), scale taken out (the export carries the
// armature's 0.01).
const bindWorld = joints.map((j, i) => {
  const w = ibm[i].clone().invert(), t = new Vector3(), q = new Quaternion(), s = new Vector3();
  w.decompose(t, q, s); return new Matrix4().compose(t, q.normalize(), new Vector3(1, 1, 1));
});

const dropRe = new RegExp(cfg.drop), bindRe = cfg.bind.map(([re, bone]) => [new RegExp(re), bone]);
const under = (n, test) => { for (let p = n; p; p = p.getParentNode()) if (test(p)) return p; return null; };
const plain = name => name.replace(/^mixamorig:?/, '').replace(/_\d+$/, '');
const jointByPlain = new Map(joints.map((j, i) => [plain(j.getName()), i]));

// Static parts: kept and skinned to a bone when cfg.bind names them, otherwise gone.
const statics = root.listNodes().filter(n => n.getMesh() && !n.getSkin());
const keepStatic = [];
for (const n of statics) {
  if (under(n, p => dropRe.test(p.getName()))) continue;
  const hit = bindRe.find(([re]) => under(n, p => re.test(p.getName())));
  if (hit) keepStatic.push([n, jointByPlain.get(hit[1])]);
}
const keepStaticSet = new Set(keepStatic.map(([n]) => n));

// Vertex data into world space (positions with the full matrix, normals with the normal matrix).
function bakePrimitive(prim, m) {
  const nm = new Matrix3().getNormalMatrix(m), v = new Vector3();
  const pos = prim.getAttribute('POSITION'), nor = prim.getAttribute('NORMAL');
  const pa = pos.getArray().slice();
  for (let i = 0; i < pa.length; i += 3) { v.set(pa[i], pa[i + 1], pa[i + 2]).applyMatrix4(m); pa[i] = v.x; pa[i + 1] = v.y; pa[i + 2] = v.z; }
  pos.setArray(pa);
  if (nor) { const na = nor.getArray().slice(); for (let i = 0; i < na.length; i += 3) { v.set(na[i], na[i + 1], na[i + 2]).applyMatrix3(nm).normalize(); na[i] = v.x; na[i + 1] = v.y; na[i + 2] = v.z; } nor.setArray(na); }
  for (const sem of prim.listSemantics()) if (!['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0'].includes(sem)) prim.setAttribute(sem, null);
}

const body = doc.createNode('Survivor');
scene.addChild(body);
const buffer = root.listBuffers()[0];

// Skinned meshes: already in the bind pose's space, hung under the body.
for (const n of skinned) {
  const m = new Matrix4(), mesh = n.getMesh().clone();
  for (const p of mesh.listPrimitives()) bakePrimitive(p, m);
  n.setMesh(mesh);
}
// Static gear: baked, then skinned with full weight on its bone.
for (const [n, ji] of keepStatic) {
  if (ji === undefined) throw new Error('bind bone missing for ' + n.getName());
  const m = world(n), mesh = n.getMesh().clone();
  for (const p of mesh.listPrimitives()) {
    bakePrimitive(p, m);
    const count = p.getAttribute('POSITION').getCount(), J = new Uint16Array(count * 4), Wt = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) { J[i * 4] = ji; Wt[i * 4] = 1; }
    p.setAttribute('JOINTS_0', doc.createAccessor().setType('VEC4').setArray(J).setBuffer(buffer));
    p.setAttribute('WEIGHTS_0', doc.createAccessor().setType('VEC4').setArray(Wt).setBuffer(buffer));
  }
  n.setMesh(mesh); n.setSkin(skin);
}

// The skeleton: locals from the scale-free bind pose, the top joint under the body.
const parentJoint = j => { const p = j.getParentNode(); return p && jointSet.has(p) ? p : null; };
joints.forEach((j, i) => {
  const p = parentJoint(j), local = p ? bindWorld[joints.indexOf(p)].clone().invert().multiply(bindWorld[i]) : bindWorld[i].clone();
  const t = new Vector3(), q = new Quaternion(), s = new Vector3(); local.decompose(t, q, s);
  j.setTranslation(t.toArray()); j.setRotation(q.normalize().toArray()); j.setScale([1, 1, 1]);
});
const tops = joints.filter(j => !parentJoint(j));
for (const t of tops) { const p = t.getParentNode(); if (p) p.removeChild(t); body.addChild(t); }
for (const n of [...skinned, ...keepStatic.map(([n]) => n)]) {
  const p = n.getParentNode(); if (p) p.removeChild(n); else scene.removeChild(n);
  n.setTranslation([0, 0, 0]); n.setRotation([0, 0, 0, 1]); n.setScale([1, 1, 1]); body.addChild(n);
}
const ibmNew = new Float32Array(joints.length * 16);
bindWorld.forEach((w, i) => ibmNew.set(w.clone().invert().toArray(), i * 16));
skin.getInverseBindMatrices().setArray(ibmNew);
skin.setSkeleton(tops[0]);
// Everything else that hung in the scene (the wrappers, the rifle, the patches) goes.
for (const c of scene.listChildren()) if (c !== body) { scene.removeChild(c); disposeTree(c); }
function disposeTree(n) { for (const c of n.listChildren()) disposeTree(c); if (!jointSet.has(n) && !keepStaticSet.has(n) && !skinned.includes(n)) n.dispose(); }
for (const j of joints) j.setName(plain(j.getName()));

/* ---------- one material: the atlas ---------- */
const prims = [];
for (const n of body.listChildren()) if (n.getMesh()) for (const p of n.getMesh().listPrimitives()) if (!cfg.skip.includes(p.getMaterial()?.getName())) prims.push(p); else p.dispose();
const mats = [...new Set(prims.map(p => p.getMaterial()))];
// UV extent each material really uses (its texture is cropped to it, a little margin round it).
const ext = new Map();
for (const p of prims) {
  const uv = p.getAttribute('TEXCOORD_0').getArray(), e = ext.get(p.getMaterial()) || [1e9, 1e9, -1e9, -1e9];
  for (let i = 0; i < uv.length; i += 2) { e[0] = Math.min(e[0], uv[i]); e[1] = Math.min(e[1], uv[i + 1]); e[2] = Math.max(e[2], uv[i]); e[3] = Math.max(e[3], uv[i + 1]); }
  ext.set(p.getMaterial(), e);
}
for (const [m, e] of ext) { const mx = (e[2] - e[0]) * .01 + .002, my = (e[3] - e[1]) * .01 + .002; ext.set(m, [Math.max(0, e[0] - mx), Math.max(0, e[1] - my), Math.min(1, e[2] + mx), Math.min(1, e[3] + my)]); }
for (const [m, e] of ext) if (e[0] < -0.001 || e[1] < -0.001 || e[2] > 1.001 || e[3] > 1.001) throw new Error('UVs outside 0..1 on ' + m.getName());

// Cells on a 4x4 grid: the big materials take 2x2.
const G = 4, cells = [], taken = Array.from({ length: G }, () => new Array(G).fill(false));
const order = [...mats].sort((a, b) => (cfg.big.includes(b.getName()) ? 1 : 0) - (cfg.big.includes(a.getName()) ? 1 : 0));
for (const m of order) {
  const span = cfg.big.includes(m.getName()) ? 2 : 1;
  let placed = false;
  for (let y = 0; y <= G - span && !placed; y++) for (let x = 0; x <= G - span && !placed; x++) {
    let free = true; for (let dy = 0; dy < span; dy++) for (let dx = 0; dx < span; dx++) free = free && !taken[y + dy][x + dx];
    if (!free) continue;
    for (let dy = 0; dy < span; dy++) for (let dx = 0; dx < span; dx++) taken[y + dy][x + dx] = true;
    cells.push({ m, x, y, span }); placed = true;
  }
  if (!placed) throw new Error('atlas full at ' + m.getName());
}

const srgbToLin = c => c <= .04045 ? c / 12.92 : Math.pow((c + .055) / 1.055, 2.4);
const linToSrgb = c => c <= .0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - .055;
const LUT = new Float32Array(256).map((_, i) => srgbToLin(i / 255));
async function decode(tex, w, h, crop) {
  const img = sharp(Buffer.from(tex.getImage())), meta = await img.metadata();
  const left = Math.floor(crop[0] * meta.width), top = Math.floor(crop[1] * meta.height);
  const width = Math.max(1, Math.ceil(crop[2] * meta.width) - left), height = Math.max(1, Math.ceil(crop[3] * meta.height) - top);
  return (await img.extract({ left, top, width: Math.min(width, meta.width - left), height: Math.min(height, meta.height - top) })
    .resize(w, h, { fit: 'fill' }).removeAlpha().raw().toBuffer());
}
// Builds one atlas: per cell, fill(cell, innerW, innerH) returns RGB bytes; the pad round it repeats the edge.
async function atlas(size, fill) {
  const out = Buffer.alloc(size * size * 3), cellPx = size / G, pad = Math.max(2, Math.round(cellPx / 64));
  for (const c of cells) {
    const span = c.span * cellPx, inner = span - 2 * pad, x0 = c.x * cellPx, y0 = c.y * cellPx;
    const px = await fill(c, inner, inner);
    for (let y = 0; y < span; y++) for (let x = 0; x < span; x++) {
      const sx = Math.min(inner - 1, Math.max(0, x - pad)), sy = Math.min(inner - 1, Math.max(0, y - pad));
      const s = (sy * inner + sx) * 3, d = ((y0 + y) * size + x0 + x) * 3;
      out[d] = px[s]; out[d + 1] = px[s + 1]; out[d + 2] = px[s + 2];
    }
    c.pad = pad / size; c.u0 = x0 / size; c.v0 = y0 / size; c.extent = span / size;
  }
  return out;
}
const solid = (w, h, rgb) => { const b = Buffer.alloc(w * h * 3); for (let i = 0; i < w * h; i++) { b[i * 3] = rgb[0]; b[i * 3 + 1] = rgb[1]; b[i * 3 + 2] = rgb[2]; } return b; };
const baseAtlas = await atlas(cfg.atlas, async (c, w, h) => {
  const m = c.m, f = m.getBaseColorFactor(), tint = cfg.tint[m.getName()] || [1, 1, 1], tex = m.getBaseColorTexture();
  const px = tex ? await decode(tex, w, h, ext.get(m)) : solid(w, h, [255, 255, 255]);
  for (let i = 0; i < px.length; i += 3) for (let k = 0; k < 3; k++) px[i + k] = Math.round(255 * linToSrgb(Math.min(1, LUT[px[i + k]] * f[k] * tint[k])));
  return px;
});
const normalAtlas = await atlas(cfg.normal, async (c, w, h) => { const t = c.m.getNormalTexture(); return t ? decode(t, w, h, ext.get(c.m)) : solid(w, h, [128, 128, 255]); });
const mrAtlas = await atlas(cfg.mr, async (c, w, h) => {
  const m = c.m, t = m.getMetallicRoughnessTexture(), r = m.getRoughnessFactor(), mt = m.getMetallicFactor();
  const px = t ? await decode(t, w, h, ext.get(m)) : solid(w, h, [255, 255, 255]);
  for (let i = 0; i < px.length; i += 3) { px[i] = 255; px[i + 1] = Math.round(px[i + 1] * r); px[i + 2] = Math.round(px[i + 2] * mt); }
  return px;
});
// UVs into the cells (the normal and mr atlases have the same layout at their own sizes, so the same UVs serve them).
const cellOf = new Map(cells.map(c => [c.m, c]));
for (const p of prims) {
  const c = cellOf.get(p.getMaterial()), e = ext.get(p.getMaterial()), uv = p.getAttribute('TEXCOORD_0'), a = uv.getArray().slice();
  const inner = c.extent - 2 * c.pad;
  for (let i = 0; i < a.length; i += 2) {
    a[i] = c.u0 + c.pad + (a[i] - e[0]) / Math.max(1e-6, e[2] - e[0]) * inner;
    a[i + 1] = c.v0 + c.pad + (a[i + 1] - e[1]) / Math.max(1e-6, e[3] - e[1]) * inner;
  }
  uv.setArray(a);
}
const png = async (raw, size) => sharp(raw, { raw: { width: size, height: size, channels: 3 } }).png().toBuffer();
const mat = doc.createMaterial('survivor').setDoubleSided(true).setMetallicFactor(1).setRoughnessFactor(1)
  .setBaseColorTexture(doc.createTexture('survivor_base').setMimeType('image/png').setImage(await png(baseAtlas, cfg.atlas)))
  .setNormalTexture(doc.createTexture('survivor_normal').setMimeType('image/png').setImage(await png(normalAtlas, cfg.normal)))
  .setMetallicRoughnessTexture(doc.createTexture('survivor_mr').setMimeType('image/png').setImage(await png(mrAtlas, cfg.mr)));

/* ---------- one primitive ---------- */
const all = { POSITION: [], NORMAL: [], TEXCOORD_0: [], JOINTS_0: [], WEIGHTS_0: [] }, idx = [];
let base = 0;
for (const p of prims) {
  const count = p.getAttribute('POSITION').getCount();
  for (const k of Object.keys(all)) {
    const a = p.getAttribute(k); if (!a) throw new Error('missing ' + k + ' on ' + p.getMaterial()?.getName());
    const el = a.getElementSize(), arr = a.getArray();
    // Normalised integer weights back to floats.
    if (k === 'WEIGHTS_0' && !(arr instanceof Float32Array)) { const scale = arr instanceof Uint8Array ? 255 : 65535; for (let i = 0; i < arr.length; i++) all[k].push(arr[i] / scale); }
    else for (let i = 0; i < count * el; i++) all[k].push(arr[i]);
  }
  const ind = p.getIndices();
  if (ind) { const a = ind.getArray(); for (let i = 0; i < a.length; i++) idx.push(a[i] + base); } else for (let i = 0; i < count; i++) idx.push(base + i);
  base += count;
}
const prim = doc.createPrimitive().setMaterial(mat)
  .setIndices(doc.createAccessor().setType('SCALAR').setArray(base > 65535 ? new Uint32Array(idx) : new Uint16Array(idx)).setBuffer(buffer));
const types = { POSITION: ['VEC3', Float32Array], NORMAL: ['VEC3', Float32Array], TEXCOORD_0: ['VEC2', Float32Array], JOINTS_0: ['VEC4', Uint16Array], WEIGHTS_0: ['VEC4', Float32Array] };
for (const [k, [type, T]] of Object.entries(types)) prim.setAttribute(k, doc.createAccessor().setType(type).setArray(new T(all[k])).setBuffer(buffer));
// Weights summing to 1 (some exports drift).
{ const w = prim.getAttribute('WEIGHTS_0').getArray(); for (let i = 0; i < w.length; i += 4) { const s = w[i] + w[i + 1] + w[i + 2] + w[i + 3] || 1; for (let k = 0; k < 4; k++) w[i + k] /= s; } }
const mesh = doc.createMesh('survivor').addPrimitive(prim);
const holder = doc.createNode('survivor_mesh').setMesh(mesh).setSkin(skin);
for (const n of body.listChildren()) if (n.getMesh()) { body.removeChild(n); n.dispose(); }
body.addChild(holder);
// The source materials go with their extension properties (transmission, ...), which still hold textures.
for (const m of mats) { for (const e of m.listExtensions()) e.dispose(); m.dispose(); }
for (const e of root.listExtensionsUsed()) if (/^KHR_materials_/.test(e.extensionName)) e.dispose();

await doc.transform(prune(), dedup(), weld());
const before = prim.getIndices().getCount() / 3;
await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio, error: cfg.error, lockBorder: false }));
const after = root.listMeshes()[0].listPrimitives()[0].getIndices().getCount() / 3;
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /baseColor/, quality: 86 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /normal/, quality: 90 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /metallicRoughness/, quality: 86 }),
  prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
// Textures nothing uses any more (prune keeps some leaves).
for (const t of root.listTextures()) if (!doc.getGraph().listParentEdges(t).some(e => e.getParent() !== root)) t.dispose();
await io.write(output, doc);
const bb = new Vector3();
console.log(JSON.stringify({ output, joints: joints.length, tops: tops.map(t => t.getName()), materials: mats.length, cells: cells.map(c => [c.m.getName ? c.m.getName() : '', c.x, c.y, c.span]),
  trianglesBefore: before, trianglesAfter: after, statics: keepStatic.map(([n]) => n.getName()) }));
