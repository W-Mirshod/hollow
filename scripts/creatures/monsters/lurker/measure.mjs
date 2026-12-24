// node measure.mjs a.glb b.glb : triangles, bones, textures, clips, weights and sizes of the packed files
import fs from 'fs'; import { NodeIO } from '/root/pack/node_modules/@gltf-transform/core/dist/index.js';
import { ALL_EXTENSIONS } from '/root/pack/node_modules/@gltf-transform/extensions/dist/index.js'; import { MeshoptDecoder } from '/root/pack/node_modules/meshoptimizer/index.js';
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
for (const f of process.argv.slice(2)) { const d = await io.read(f), r = d.getRoot(); console.log(f, fs.statSync(f).size, 'bytes');
  for (const m of r.listMeshes()) for (const p of m.listPrimitives()) { const w = p.getAttribute('WEIGHTS_0'); console.log('  mesh', m.getName(), p.getIndices().getCount() / 3, 'tris', p.getAttribute('POSITION').getCount(), 'verts', p.listSemantics().join(' '), p.getMaterial().getAlphaMode()); }
  console.log('  bones', r.listSkins().map(s => s.listJoints().length).join(','), 'materials', r.listMaterials().length); for (const t of r.listTextures()) console.log('  tex', t.getName(), t.getMimeType(), (t.getSize() || []).join('x'), t.getImage().byteLength);
  console.log('  clips', r.listAnimations().map(a => a.getName() + ' ' + Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0])).toFixed(2)).join(', ')); for (const n of r.listNodes()) if (n.getExtras().hollow) console.log('  hollow', n.getExtras().hollow); }
