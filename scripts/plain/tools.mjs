// The offline tools the plain's scripts need. They are not game dependencies, so they live outside the repository:
//   mkdir -p ~/plain-tools && cd ~/plain-tools && npm init -y && npm i three@0.187 three-mesh-bvh meshoptimizer sharp \
//     gl-matrix @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4
// PLAIN_TOOLS names another place.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

export const TOOLS = process.env.PLAIN_TOOLS || '/home/user/plain-tools';
// (bare imports only resolve from beside node_modules, so a one-line module there re-exports what is needed)
const hub = path.join(TOOLS, 'hub.mjs');
if (!fs.existsSync(hub)) fs.writeFileSync(hub, `export * as THREE from 'three';
export * as BVH from 'three-mesh-bvh';
export { MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder } from 'meshoptimizer';
export { default as sharp } from 'sharp';
export * as core from '@gltf-transform/core';
export { ALL_EXTENSIONS } from '@gltf-transform/extensions';
export * as functions from '@gltf-transform/functions';
`);
export const { THREE, BVH, MeshoptEncoder, MeshoptSimplifier, MeshoptDecoder, sharp, core, ALL_EXTENSIONS, functions } = await import(pathToFileURL(hub).href);
await MeshoptEncoder.ready; await MeshoptSimplifier.ready; await MeshoptDecoder.ready;
export const io = () => new core.NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
// Where built parts are kept between the builders and pack.mjs (one GLB a part), and where downloads are cached.
export const PARTS_DIR = process.env.PLAIN_PARTS || path.join(os.homedir() === '/root' ? '/home/user' : os.homedir(), 'plain-parts');
export const RAW_DIR = process.env.PLAIN_RAW || path.join(os.homedir() === '/root' ? '/home/user' : os.homedir(), 'plain-raw');
export const REPO = path.resolve(new URL('../..', import.meta.url).pathname);
