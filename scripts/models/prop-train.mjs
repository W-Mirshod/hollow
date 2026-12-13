// Turns a downloaded prop (Poly Haven glTF or Objaverse GLB) into a small game-ready GLB for the train's dressing:
// transforms baked, turned by cfg.rot (degrees), scaled so cfg.axis ('x' | 'y' | 'z' | 'max') measures cfg.size metres,
// its origin at the middle of its base (y = 0), meshes joined by material, simplified, textures re-encoded as WebP
// (base colour cfg.tex px, default 512; other maps half that) and meshopt-compressed geometry.
// usage: node scripts/models/prop.mjs <in.glb|gltf> <out.glb> '{"size":0.7,"axis":"x","ratio":0.5,"keep":"regex","drop":"regex"}'
// Needs the packages listed in scripts/models/README.md.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, getBounds, join, dedup, prune, weld, simplify, textureCompress, meshopt, metalRough, unpartition, flatten } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mat4, quat } from 'gl-matrix';

const [, , input, output, cfgJson = '{}'] = process.argv;
const cfg = JSON.parse(cfgJson);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(input);
const root = doc.getRoot();
const scene = root.getDefaultScene() || root.listScenes()[0];
for (const s of root.listScenes()) if (s !== scene) s.dispose();
for (const a of root.listAnimations()) a.dispose();
for (const n of root.listNodes()) { if (n.getCamera()) n.setCamera(null); if (n.getSkin()) n.setSkin(null); }
await doc.transform(metalRough(), flatten());

const keep = cfg.keep ? new RegExp(cfg.keep, 'i') : null, drop = cfg.drop ? new RegExp(cfg.drop, 'i') : null;
const name = n => (n.getName() || '') + ' ' + (n.getMesh() ? n.getMesh().getName() : '');
function bake() {
  for (const n of root.listNodes()) {
    if (!n.getMesh()) continue;
    const world = n.getWorldMatrix();
    n.setMesh(n.getMesh().clone());
    for (const c of n.listChildren()) n.removeChild(c);
    if (n.getParentNode()) n.getParentNode().removeChild(n);
    scene.addChild(n); n.setMatrix(world); clearNodeTransform(n);
  }
  for (const n of root.listNodes()) if (!n.getMesh()) n.dispose();
}
bake();
for (const n of scene.listChildren()) if ((keep && !keep.test(name(n))) || (drop && drop.test(name(n)))) n.dispose();
const wrap = m => { const top = doc.createNode('wrap').setMatrix(Array.from(m)); for (const n of scene.listChildren()) { scene.removeChild(n); top.addChild(n); } scene.addChild(top); bake(); };
const R = mat4.create(), q = quat.create(); quat.fromEuler(q, ...(cfg.rot || [0, 0, 0])); mat4.fromQuat(R, q); wrap(R);
let b = getBounds(scene);
const ext = [0, 1, 2].map(i => b.max[i] - b.min[i]);
const along = cfg.axis === 'x' ? ext[0] : cfg.axis === 'z' ? ext[2] : cfg.axis === 'y' ? ext[1] : Math.max(...ext);
const s = (cfg.size || along) / along;
const T = mat4.create(); mat4.scale(T, T, [s, s, s]); mat4.translate(T, T, [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2]);
wrap(T);
b = getBounds(scene);
await doc.transform(
  dedup(),
  join({ keepNamed: false, keepMeshes: false }),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio ?? 0.5, error: cfg.error ?? 0.002, lockBorder: false }),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [(cfg.tex || 512) / 2, (cfg.tex || 512) / 2], quality: 78 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex || 512, cfg.tex || 512], quality: 80 }),
  unpartition(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' })
);
for (const m of root.listMaterials()) { if (m.getEmissiveTexture() && cfg.noEmissive) { m.setEmissiveTexture(null); m.setEmissiveFactor([0, 0, 0]); } }
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
console.log(output.split('/').pop().padEnd(16), 'size', b.max.map((v, i) => +(v - b.min[i]).toFixed(3)), 'tris', Math.round(tris), 'materials', root.listMaterials().length, 'textures', root.listTextures().length,
  'draws', root.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0));
await io.write(output, doc);
