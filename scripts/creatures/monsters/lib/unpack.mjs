// node unpack.mjs packed.glb plain.glb : like ~/pack/plain.mjs, but with the shipped textures at full size, to look at what the game really gets.
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import os from 'node:os';
const R = createRequire(os.homedir() + '/pack/package.json'), get = n => import(pathToFileURL(R.resolve(n)));
const { NodeIO } = await get('@gltf-transform/core'), { ALL_EXTENSIONS } = await get('@gltf-transform/extensions'), { dequantize, textureCompress } = await get('@gltf-transform/functions'), { MeshoptDecoder } = await get('meshoptimizer'), sharp = (await get('sharp')).default;
await MeshoptDecoder.ready; const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder }), doc = await io.read(process.argv[2]);
await doc.transform(dequantize(), textureCompress({ encoder: sharp, targetFormat: 'png' })); for (const e of doc.getRoot().listExtensionsUsed()) if (/meshopt|quantization|webp/i.test(e.extensionName)) e.dispose();
await io.write(process.argv[3], doc);
