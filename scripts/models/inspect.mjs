// Lists a model's nodes with their mesh, materials, triangle count and world bounds (to pick parts for prop.mjs).
//   node scripts/models/inspect.mjs <file>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { getBounds } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(process.argv[2]);
const root = doc.getRoot();
for (const n of root.listNodes()) {
  const m = n.getMesh(); if (!m) continue;
  let tris = 0; const mats = new Set();
  for (const p of m.listPrimitives()) { tris += (p.getIndices() ? p.getIndices().getCount() : p.getAttribute('POSITION').getCount()) / 3; if (p.getMaterial()) mats.add(p.getMaterial().getName()); }
  const b = getBounds(n);
  console.log((n.getName() || '-').slice(0, 30).padEnd(30), (m.getName() || '-').slice(0, 24).padEnd(24), String(Math.round(tris)).padStart(7), [...mats].join(',').slice(0, 40).padEnd(40), b.min.map(v => +v.toFixed(2)).join(' '), '|', b.max.map(v => +v.toFixed(2)).join(' '));
}
console.log('textures', root.listTextures().map(t => t.getName() + ':' + (t.getSize() || []).join('x')).join(' '));
