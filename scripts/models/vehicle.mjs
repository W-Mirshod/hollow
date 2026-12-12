// Turns a downloaded vehicle model into a game-ready GLB:
// baked transforms, front toward -Z, ground at y=0, length scaled to the game's, moving parts carved into named,
// pivoted nodes (wheel_FL/FR/RL/RR, rotor, tail), everything else joined by material, simplified,
// WebP textures (max 1024) and meshopt-compressed geometry.
import { NodeIO, Primitive } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { flatten, clearNodeTransform, getBounds, join, dedup, prune, weld, simplify, textureCompress, meshopt, metalRough, compactPrimitive, resample, unpartition } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { mat4, quat } from 'gl-matrix';

const [, , input, output, cfgJson] = process.argv;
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

// Drop meshes the config asks to (lamp cones, ground planes, ...).
const drop = cfg.drop ? new RegExp(cfg.drop) : null;
const bake = () => {
  flattenAll();
};
function flattenAll() {
  // Every mesh node directly under the scene with its world transform baked into its own copy of the mesh.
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
if (drop) for (const n of scene.listChildren()) if (drop.test(n.getName())) n.dispose();

// Orient: cfg.rot = [x, y, z] degrees, applied before normalising.
const R = mat4.create();
const q = quat.create(); quat.fromEuler(q, ...(cfg.rot || [0, 0, 0]));
mat4.fromQuat(R, q);
const wrap = (m) => { const top = doc.createNode('wrap').setMatrix(Array.from(m)); for (const n of scene.listChildren()) { scene.removeChild(n); top.addChild(n); } scene.addChild(top); flattenAll(); };
wrap(R);
let b = getBounds(scene);
const len = b.max[2] - b.min[2];
const s = cfg.length / len;
const T = mat4.create();
mat4.scale(T, T, [s, s, s]);
mat4.translate(T, T, [-(b.min[0] + b.max[0]) / 2, -b.min[1], -(b.min[2] + b.max[2]) / 2]);
wrap(T);
b = getBounds(scene);
console.log('normalised', b.min.map(v => +v.toFixed(2)), b.max.map(v => +v.toFixed(2)));

if (cfg.dump) { const re = new RegExp(cfg.dump, 'i'); for (const n of scene.listChildren()) if (re.test(n.getName())) { const nb = getBounds(n); console.log(n.getName().slice(0, 40).padEnd(40), nb.min.map(v => +v.toFixed(2)), nb.max.map(v => +v.toFixed(2))); } process.exit(0); }
// Carve parts.
const parts = cfg.parts || {};
const partNodes = {};
const inBox = (p, box) => p[0] >= box[0] && p[0] <= box[3] && p[1] >= box[1] && p[1] <= box[4] && p[2] >= box[2] && p[2] <= box[5];
for (const node of [...scene.listChildren()]) {
  const mesh = node.getMesh(); if (!mesh) continue;
  for (const prim of [...mesh.listPrimitives()]) {
    if (prim.getMode() !== Primitive.Mode.TRIANGLES) continue;
    const pos = prim.getAttribute('POSITION');
    let idx = prim.getIndices();
    const count = idx ? idx.getCount() : pos.getCount();
    const ia = idx ? Array.from(idx.getArray()) : Array.from({ length: count }, (_, i) => i);
    const taken = {}; const keep = [];
    const p = [0, 0, 0];
    for (let t = 0; t < ia.length; t += 3) {
      let owner = null;
      for (const [name, spec] of Object.entries(parts)) {
        if (spec.node && !new RegExp(spec.node).test(node.getName())) continue;
        let all = true;
        for (let k = 0; k < 3 && all; k++) {
          pos.getElement(ia[t + k], p);
          if (spec.box && !inBox(p, spec.box)) all = false;
          if (spec.cone) { const [cx, cz, y0, slope, rMax, zMax] = spec.cone, r = Math.hypot(p[0] - cx, p[2] - cz); if (r > rMax || p[1] < y0 - slope * r || p[2] > zMax) all = false; }
          if (spec.cyl) { const [cx, cz, rMin, yMin, yMax, zMax] = spec.cyl; if (Math.hypot(p[0] - cx, p[2] - cz) < rMin || p[1] < yMin || p[1] > yMax || p[2] > zMax) all = false; }
        }
        if (all) { owner = name; break; }
      }
      if (owner) (taken[owner] = taken[owner] || []).push(ia[t], ia[t + 1], ia[t + 2]); else keep.push(ia[t], ia[t + 1], ia[t + 2]);
    }
    if (!Object.keys(taken).length) continue;
    for (const [name, tris] of Object.entries(taken)) {
      let pn = partNodes[name];
      if (!pn) { pn = partNodes[name] = doc.createNode(name).setMesh(doc.createMesh(name)); scene.addChild(pn); }
      const c = prim.clone();
      c.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(tris)).setBuffer(root.listBuffers()[0]));
      compactPrimitive(c);
      pn.getMesh().addPrimitive(c);
    }
    if (keep.length) { prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint32Array(keep)).setBuffer(root.listBuffers()[0])); compactPrimitive(prim); }
    else { mesh.removePrimitive(prim); prim.dispose(); }
  }
}
// Pivot each part on the centre of its bounds (cfg.parts[name].pivot overrides any axis given).
for (const [name, pn] of Object.entries(partNodes)) {
  const pb = getBounds(pn);
  const c = [0, 1, 2].map(i => (pb.min[i] + pb.max[i]) / 2);
  const pv = parts[name].pivot || [];
  for (let i = 0; i < 3; i++) if (pv[i] != null) c[i] = pv[i];
  const seen = new Set();
  for (const prim of pn.getMesh().listPrimitives()) {
    const a = prim.getAttribute('POSITION'); if (seen.has(a)) continue; seen.add(a);
    const e = [0, 0, 0];
    for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); a.setElement(i, [e[0] - c[0], e[1] - c[1], e[2] - c[2]]); }
  }
  pn.setTranslation(c);
  console.log('part', name, c.map(v => +v.toFixed(2)), 'size', [0, 1, 2].map(i => +(pb.max[i] - pb.min[i]).toFixed(2)));
}
for (const [name] of Object.entries(parts)) if (!partNodes[name]) console.log('MISSING part', name);
// Everything else becomes one body.
const body = doc.createNode('body'); scene.addChild(body);
for (const n of [...scene.listChildren()]) if (n !== body && !Object.values(partNodes).includes(n) && n.getMesh()) { scene.removeChild(n); body.addChild(n); n.setName(''); n.getMesh().setName(''); }
for (const pn of Object.values(partNodes)) for (const m of [pn.getMesh()]) m.setName(pn.getName());

await doc.transform(
  dedup(),
  join({ keepNamed: true, keepMeshes: false }),
  weld(),
  simplify({ simplifier: MeshoptSimplifier, ratio: cfg.ratio ?? 0.6, error: cfg.error ?? 0.0008, lockBorder: true }),
  prune(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor)/, resize: [512, 512], quality: 80 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [cfg.tex || 1024, cfg.tex || 1024], quality: 80 }),
  unpartition(),
  meshopt({ encoder: MeshoptEncoder, level: 'medium' })
);
let tris = 0; for (const m of root.listMeshes()) for (const p of m.listPrimitives()) tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3;
console.log('triangles', Math.round(tris), 'materials', root.listMaterials().length, 'textures', root.listTextures().length, 'draws', root.listMeshes().reduce((a, m) => a + m.listPrimitives().length, 0));
await io.write(output, doc);
