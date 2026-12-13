// Turns a downloaded prop (Poly Haven glTF, Objaverse GLB) into a small game-ready GLB for a level's set dressing:
// transforms baked, parts dropped by name, rotated, scaled to a height (or by a factor), standing on y=0 and centred
// on x/z, joined by material, welded, simplified, textures re-encoded as WebP (colour `tex`, other maps `texOther`)
// and the geometry meshopt-compressed.
//   node scripts/models/prop.mjs <in.gltf|glb> <out.glb> '<json>'
//   json: { height | scale, rot: [x, y, z] degrees, drop: "<regex on node/mesh/material names>",
//           ratio, error (simplify), tex (default 1024), texOther (default 512), lift (m, raises the result) }
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, getBounds, join, dedup, prune, weld, simplify, textureCompress, meshopt, metalRough, unpartition, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mat4, quat } from 'gl-matrix';

const [, , input, output, cfgJson = '{}'] = process.argv;
const cfg = JSON.parse(cfgJson);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const root = doc.getRoot();
const scene = root.getDefaultScene() || root.listScenes()[0];
for (const s of root.listScenes()) if (s !== scene) s.dispose();
for (const a of root.listAnimations()) a.dispose();
for (const n of root.listNodes()) { if (n.getCamera()) n.setCamera(null); if (n.getSkin()) n.setSkin(null); }
await doc.transform(metalRough());

function flattenAll() {
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue;
    const world = n.getWorldMatrix();
    n.setMesh(n.getMesh().clone());
    for (const c of n.listChildren()) n.removeChild(c);
    if (n.getParentNode()) n.getParentNode().removeChild(n);
    scene.addChild(n);
    n.setMatrix(world);
    clearNodeTransform(n);
  }
  for (const n of root.listNodes()) if (!n.getMesh()) n.dispose();
}
flattenAll();
const drop = cfg.drop ? new RegExp(cfg.drop, 'i') : null;
if (drop) for (const n of scene.listChildren()) {
  const mesh = n.getMesh();
  if (drop.test(n.getName()) || (mesh && drop.test(mesh.getName()))) { n.dispose(); continue; }
  if (mesh) for (const p of mesh.listPrimitives()) if (p.getMaterial() && drop.test(p.getMaterial().getName())) { mesh.removePrimitive(p); p.dispose(); }
}
const wrap = m => { const top = doc.createNode('wrap').setMatrix(Array.from(m)); for (const n of scene.listChildren()) { scene.removeChild(n); top.addChild(n); } scene.addChild(top); flattenAll(); };
const R = mat4.create(), q = quat.create(); quat.fromEuler(q, ...(cfg.rot || [0, 0, 0])); mat4.fromQuat(R, q); wrap(R);
let b = getBounds(scene);
// keep: [x0, y0, z0, x1, y1, z1] as fractions of the bounds; triangles with a corner outside are cut away (a bell's rope).
if (cfg.keep) {
  const k = cfg.keep, lo = [0, 1, 2].map(i => b.min[i] + (b.max[i] - b.min[i]) * k[i]), hi = [0, 1, 2].map(i => b.min[i] + (b.max[i] - b.min[i]) * k[i + 3]);
  const e = [0, 0, 0], inside = (a, i) => { a.getElement(i, e); return e.every((v, j) => v >= lo[j] && v <= hi[j]); };
  for (const n of scene.listChildren()) for (const p of n.getMesh() ? n.getMesh().listPrimitives() : []) {
    const a = p.getAttribute('POSITION'), idx = p.getIndices(), ia = idx ? Array.from(idx.getArray()) : Array.from({ length: a.getCount() }, (_, i) => i), out = [];
    for (let t = 0; t < ia.length; t += 3) if (inside(a, ia[t]) && inside(a, ia[t + 1]) && inside(a, ia[t + 2])) out.push(ia[t], ia[t + 1], ia[t + 2]);
    p.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(out)).setBuffer(root.listBuffers()[0]));
    compactPrimitive(p);
  }
  b = getBounds(scene);
}
const s = cfg.height ? cfg.height / (b.max[1] - b.min[1]) : cfg.scale || 1;
const T = mat4.create();
mat4.translate(T, T, [0, cfg.lift || 0, 0]);
mat4.scale(T, T, [s, s, s]);
mat4.translate(T, T, [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2]);
wrap(T);
b = getBounds(scene);
console.log('bounds', b.min.map(v => +v.toFixed(2)), b.max.map(v => +v.toFixed(2)));

await doc.transform(
  dedup(),
  join({ keepNamed: false, keepMeshes: false }),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio ?? 0.5, error: cfg.error ?? 0.001, lockBorder: false }),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [cfg.texOther || 512, cfg.texOther || 512], quality: 82 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex || 1024, cfg.tex || 1024], quality: 82 }),
  unpartition(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' })
);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
await io.write(output, doc);
const { size } = await import('node:fs').then(fs => fs.statSync(output));
console.log(output.split('/').pop(), 'triangles', Math.round(tris), 'materials', root.listMaterials().length, 'draws', root.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0), (size / 1024).toFixed(0) + ' KB');
