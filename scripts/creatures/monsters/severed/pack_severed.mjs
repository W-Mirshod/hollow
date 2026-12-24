// pack.mjs of the creature kit with two more options: nq (quality of the normal maps, 90 there) and lodTex (size of the
// far mesh's textures, matched by _lod in their names).
// Packs a creature GLB for the game (offline; the game never runs this):
// drops spare UV sets and channels that never move, simplifies to a triangle budget, keeps or drops the far-away
// mesh, re-encodes textures as WebP and compresses everything with meshopt.
//   node pack.mjs <in.glb> <out.glb> '<json>'
// json: { tex: 1024, normal: 1024, orm: 512, tris: 20000 (simplify meshes above it), keep: "regex of mesh names to keep",
//         drop: "regex of mesh names to drop", hideLod: true, anims: "regex of animation names to keep" }
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, simplify, textureCompress, meshopt, resample } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const [, , input, output, cfgJson = '{}'] = process.argv;
const cfg = JSON.parse(cfgJson);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const doc = await io.read(input);
const root = doc.getRoot();

// Only the meshes this file is for (the phone file keeps the far-away mesh alone).
const keep = cfg.keep ? new RegExp(cfg.keep) : null, drop = cfg.drop ? new RegExp(cfg.drop) : null;
for (const n of root.listNodes()) {
  const m = n.getMesh(); if (!m) continue;
  const name = m.getName() || n.getName();
  if ((keep && !keep.test(name)) || (drop && drop.test(name))) { n.setMesh(null); n.setSkin(null); }
}
// Only the animations the game plays.
if (cfg.anims) { const want = new RegExp(cfg.anims); for (const a of root.listAnimations()) if (!want.test(a.getName())) a.dispose(); }
// One UV set is all the materials read; the second-to-fourth were left by the modelling tools.
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives())
  for (const sem of prim.listSemantics()) if (/^TEXCOORD_[1-9]/.test(sem)) prim.setAttribute(sem, null);
// No specular tint, sheen or clearcoat: flesh under one PBR model.
for (const ext of root.listExtensionsUsed()) if (/specular|sheen|clearcoat|ior|transmission|volume/.test(ext.extensionName)) ext.dispose();

// Animation: channels whose value never leaves the bone's rest are dropped (scale almost always).
const same = (a, b, eps) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < eps);
let dropped = 0;
for (const anim of root.listAnimations()) {
  for (const ch of anim.listChannels()) {
    const node = ch.getTargetNode(), path = ch.getTargetPath(), out = ch.getSampler()?.getOutput();
    if (!node || !out) continue;
    const rest = path === 'rotation' ? node.getRotation() : path === 'translation' ? node.getTranslation() : path === 'scale' ? node.getScale() : null;
    if (!rest) continue;
    const size = out.getElementSize(), v = [], eps = path === 'translation' ? 1e-4 : 1e-5;
    let constant = true;
    for (let i = 0; i < out.getCount() && constant; i++) {
      out.getElement(i, v);
      const r = path === 'rotation' && v[3] * rest[3] + v[0] * rest[0] + v[1] * rest[1] + v[2] * rest[2] < 0 ? v.map(x => -x) : v;
      if (!same(r, rest, eps)) constant = false;
    }
    if (constant) { ch.getSampler().dispose(); ch.dispose(); dropped++; }
  }
}
console.log('dropped', dropped, 'still channels');
// rotOnly: only rotations move, but for the root's travel (bones' own offsets and scales stay at rest).
if (cfg.rotOnly) for (const anim of root.listAnimations()) for (const ch of anim.listChannels())
  if (ch.getTargetPath() !== 'rotation' && !(ch.getTargetPath() === 'translation' && new RegExp(cfg.rotOnly, 'i').test(ch.getTargetNode()?.getName() || ''))) { ch.getSampler().dispose(); ch.dispose(); }

await doc.transform(dedup(), weld(), resample({ tolerance: cfg.tolerance || 1e-4 }), prune({ keepLeaves: true, keepAttributes: false }));
if (cfg.tris) {
  let total = 0;
  for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) total += (prim.getIndices()?.getCount() || 0) / 3;
  if (total > cfg.tris) {
    await doc.transform(simplify({ simplifier: MeshoptSimplifier, ratio: cfg.tris / total, error: cfg.error || .01, lockBorder: false }));
    let after = 0;
    for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) after += (prim.getIndices()?.getCount() || 0) / 3;
    console.log('simplified', Math.round(total), '->', Math.round(after));
  }
}
const tex = cfg.tex || 1024;
if (cfg.lodTex) await doc.transform(textureCompress({ encoder: sharp, targetFormat: 'png', pattern: /_lod/, resize: [cfg.lodTex, cfg.lodTex] }));
await doc.transform(
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^baseColor/, resize: [tex, tex], quality: 82 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^normal/, resize: [cfg.normal || tex, cfg.normal || tex], quality: cfg.nq || 90 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor|normal)/, resize: [cfg.orm || 512, cfg.orm || 512], quality: 80 }),
  prune({ keepLeaves: true }),
  meshopt({ encoder: MeshoptEncoder, level: cfg.level || 'medium' })
);
await io.write(output, doc);
let tris = 0;
for (const mesh of root.listMeshes()) for (const prim of mesh.listPrimitives()) tris += (prim.getIndices()?.getCount() || 0) / 3;
console.log('wrote', output, Math.round(tris), 'triangles');
