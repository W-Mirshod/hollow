// Turns the downloaded props of The Hollow Heart (L5) into game-ready GLBs in public/models/heart/:
// baked transforms, turned (`rot`, degrees), scaled so one dimension (`fit`: 'x' | 'y' | 'z' | 'max') measures `size`
// metres, centred on x/z and stood on y=0 (`hang`: hung from y=0 instead), parts dropped by mesh/material name (`drop`),
// joined by material, welded, simplified (`ratio`), WebP textures (`tex`, max 1024) and meshopt-compressed geometry.
// `bare`: drop every texture and material (the game gives the prop its own surface: bells, chains).
//
//   RAW=<folder of Objaverse GLBs, one <uid>/model.glb each> node scripts/models/heart.mjs [name ...]
// Sources and licences: public/models/heart/CREDITS.html.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { clearNodeTransform, getBounds, join, dedup, prune, weld, simplify, textureCompress, meshopt, metalRough, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mat4, quat } from 'gl-matrix';
import { statSync } from 'node:fs';

const RAW = process.env.RAW || '/tmp/l5-dl';
const OUT = new URL('../../public/models/heart/', import.meta.url).pathname;
const MODELS = {
  bell:       { uid: '7a294aaf6f8c4123a29d37fc18a3273d', fit: 'y', size: 1, hang: true, bare: true, ratio: 1 },
  candle:     { uid: '847d5c24a19847f385468c163a367050', fit: 'max', size: .24, tex: 256, ratio: .35, error: .01 },
  candles:    { uid: '92bb9f59fd9046b1beb9dca6b21489e2', fit: 'y', size: .42, tex: 512, ratio: .02, error: .03, drop: 'Fire' },
  skulls:     { uid: '11d46d32494c44218a55192adc067e57', fit: 'x', size: 1, tex: 512, ratio: .3, error: .03 },
  chandelier: { uid: 'dd8b8bd637b5420badb323d5ec82a948', fit: 'x', size: 2.2, hang: true, tex: 512, ratio: .07, error: .035, drop: 'fire' },
  brazier:    { uid: 'cff29e533e3a4298a5d112cf7bb2558c', fit: 'y', size: 1.05, tex: 512, ratio: 1 },
  statue:     { uid: 'a27538e0656e47b8a5b2e81dc18374f1', fit: 'y', size: 2.4, tex: 1024, ratio: 1 },
  sarcophagus: { uid: '72e6ec7290f24ceaa034f4bb79a0bf90', fit: 'z', size: 2.3, tex: 512, ratio: 1 },
  pillar:     { uid: 'fa6b7acf284041428b8a0fbe9fd5e762', fit: 'y', size: 1.6, tex: 512, ratio: .07, error: .01 },
  chains:     { uid: '97bc5d1699c94b619d0666f6eab79ea0', fit: 'y', size: 3, hang: true, bare: true, ratio: 1 }
};

await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const only = process.argv.slice(2);

for (const [name, cfg] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const doc = await io.read(`${RAW}/${cfg.uid}/model.glb`);
  const root = doc.getRoot();
  const scene = root.getDefaultScene() || root.listScenes()[0];
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  for (const a of root.listAnimations()) a.dispose();
  for (const n of root.listNodes()) { if (n.getCamera()) n.setCamera(null); if (n.getSkin()) n.setSkin(null); }
  await doc.transform(metalRough());

  // Every mesh straight under the scene, its world transform baked into its own copy of the mesh.
  const flattenAll = () => {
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
  };
  const wrap = m => { const top = doc.createNode('wrap').setMatrix(Array.from(m)); for (const n of scene.listChildren()) { scene.removeChild(n); top.addChild(n); } scene.addChild(top); flattenAll(); };
  flattenAll();
  if (cfg.drop) {
    const re = new RegExp(cfg.drop, 'i');
    for (const n of scene.listChildren()) {
      const mesh = n.getMesh();
      for (const p of mesh.listPrimitives()) { const mat = p.getMaterial(); if (re.test(n.getName()) || re.test(mesh.getName()) || mat && re.test(mat.getName())) p.dispose(); }
      if (!mesh.listPrimitives().length) n.dispose();
    }
  }
  if (cfg.bare) { for (const m of root.listMaterials()) m.dispose(); for (const t of root.listTextures()) t.dispose(); }

  const q = quat.create(); quat.fromEuler(q, ...(cfg.rot || [0, 0, 0]));
  wrap(mat4.fromQuat(mat4.create(), q));
  let b = getBounds(scene);
  const dims = b.max.map((v, i) => v - b.min[i]);
  const s = cfg.size / (cfg.fit === 'max' ? Math.max(...dims) : dims['xyz'.indexOf(cfg.fit)]);
  const T = mat4.create();
  mat4.scale(T, T, [s, s, s]);
  mat4.translate(T, T, [-(b.min[0] + b.max[0]) / 2, cfg.hang ? -b.max[1] : -b.min[1], -(b.min[2] + b.max[2]) / 2]);
  wrap(T);
  b = getBounds(scene);

  await doc.transform(
    dedup(),
    join({ keepNamed: false, keepMeshes: false }),
    weld(),
    ...(cfg.ratio < 1 ? [simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio, error: cfg.error ?? .001, lockBorder: false })] : []),
    prune(),
    textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [Math.min(512, cfg.tex || 512), Math.min(512, cfg.tex || 512)], quality: 80 }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex || 1024, cfg.tex || 1024], quality: 82 }),
    unpartition(),
    meshopt({ encoder: MeshoptEncoder, level: 'medium' })
  );
  let tris = 0;
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const i = p.getIndices(); tris += (i ? i.getCount() : p.getAttribute('POSITION').getCount()) / 3; }
  const file = OUT + name + '.glb';
  await io.write(file, doc);
  const kb = statSync(file).size / 1024;
  console.log(name.padEnd(12), 'size', b.max.map((v, i) => +(v - b.min[i]).toFixed(2)).join(' x '), '| tris', Math.round(tris), '| mats', root.listMaterials().length, '|', kb.toFixed(0), 'KB', kb > 1000 ? 'TOO BIG' : '');
}
