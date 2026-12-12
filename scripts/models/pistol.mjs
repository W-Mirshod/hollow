// Poly Haven "Service Pistol" (CC0) -> models/guns/pistol.glb: variant A only, magazine seated, muzzle toward -Z,
// scaled and placed in the game's pistol frame (slide top ~0.075, grip at the procedural grip), parts: body, slide, magazine.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, getBounds, join, dedup, prune, weld, textureCompress, meshopt, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import { mat4, quat } from 'gl-matrix';
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(process.argv[2]);
const root = doc.getRoot(), scene = root.listScenes()[0];
const S = 1.75, keep = { service_pistol_pistol_a: 'body', service_pistol_hammer_a: 'body', service_pistol_trigger_a: 'body', service_pistol_slide_a: 'slide', service_pistol_magazine_loaded: 'magazine' };
const parts = {};
for (const n of root.listNodes()) {
  const role = keep[n.getName()];
  if (!role) { n.dispose(); continue; }
  if (role === 'magazine') n.setTranslation([0, 0, 0]);
}
const q = quat.create(); quat.fromEuler(q, 0, 90, 0);
const M = mat4.create(); mat4.fromRotationTranslationScale(M, q, [0, -0.065, 0.056], [S, S, S]);
const top = doc.createNode('wrap').setMatrix(Array.from(M));
for (const n of [...scene.listChildren()]) { scene.removeChild(n); top.addChild(n); }
scene.addChild(top);
for (const n of [...top.listChildren()]) {
  const world = n.getWorldMatrix(); top.removeChild(n); scene.addChild(n); n.setMatrix(world); n.setMesh(n.getMesh().clone()); clearNodeTransform(n);
  const role = keep[n.getName()];
  if (role === 'body') { n.setName(''); n.getMesh().setName(''); } else { n.setName(role); n.getMesh().setName(role); }
}
top.dispose();
for (const n of scene.listChildren()) { const b = getBounds(n); console.log(n.getName() || 'body', b.min.map(v => +v.toFixed(3)), b.max.map(v => +v.toFixed(3))); }
await doc.transform(dedup(), join({ keepNamed: true }), weld(), prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [1024, 1024], quality: 82 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [1024, 1024], quality: 85 }),
  unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(process.argv[3], doc);
