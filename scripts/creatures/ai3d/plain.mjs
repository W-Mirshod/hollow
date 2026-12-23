// Unpacks a creature the game ships so that Blender can read it (it knows no meshopt): plain buffers, tiny textures.
// Only its skeleton and clips are wanted. Run from the folder pack.mjs runs in.
//   node plain.mjs <in.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dequantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptDecoder } from 'meshoptimizer';
import sharp from 'sharp';

const [, , input, output] = process.argv;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(input);
await doc.transform(dequantize(), textureCompress({ encoder: sharp, targetFormat: 'png', resize: [64, 64] }));
for (const ext of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization|webp/i.test(ext.extensionName)) ext.dispose();
await io.write(output, doc);
console.log(output, doc.getRoot().listAnimations().map(a => a.getName()).join(' '));
