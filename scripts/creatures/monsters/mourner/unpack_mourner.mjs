// node unpack_mourner.mjs in.glb out.glb : the packed game file with plain buffers and png textures at their own size, for Blender
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';
const [, , input, output] = process.argv; await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }); const doc = await io.read(input);
for (const t of doc.getRoot().listTextures()) console.log(t.getName(), t.getMimeType(), t.getSize()?.join('x'), t.getImage().byteLength);
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) console.log(m.getName(), p.getIndices().getCount() / 3, 'tris', p.getAttribute('POSITION').getCount(), 'verts', p.listSemantics().join(' '), 'mat', p.getMaterial().getName());
console.log('joints', doc.getRoot().listSkins().map(s => s.listJoints().length).join(), 'clips', doc.getRoot().listAnimations().map(a => a.getName() + ' ' + Math.max(...a.listSamplers().map(s => s.getInput().getMax([])[0])).toFixed(3)).join(', '));
await doc.transform(dequantize(), textureCompress({ encoder: sharp, targetFormat: 'png' }));
for (const ext of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization|webp/i.test(ext.extensionName)) ext.dispose();
await io.write(output, doc);
