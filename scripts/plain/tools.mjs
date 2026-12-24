// The offline tools the plain's scripts need. They are not game dependencies, so they live outside the repository:
//   mkdir -p ~/plain-tools && cd ~/plain-tools && npm init -y && npm i three@0.187 three-mesh-bvh meshoptimizer sharp \
//     gl-matrix @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4
// PLAIN_TOOLS names another place.
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import { createRequire } from 'node:module';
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
export const REPO = path.resolve(new URL('../..', import.meta.url).pathname);
// The world worked on: PLAIN_REALM=helion for the one of public/helion, scripts/helion, models/helion and textures/helion.
export const REALM = process.env.PLAIN_REALM || 'plain';
// Where built parts are kept between the builders and pack.mjs (one GLB a part), and where downloads are cached.
const HOME = os.homedir() === '/root' ? '/home/user' : os.homedir();
export const PARTS_DIR = process.env.PLAIN_PARTS || path.join(HOME, REALM + '-parts');
export const RAW_DIR = process.env.PLAIN_RAW || path.join(HOME, 'plain-raw');
// The files that say what the world is, in the order they run: the shared rules, map.js (the realm), its parts, then the
// rest by name. dir: another copy of its folder.
const SHARED = ['world.js', 'light.js', 'nav.js', 'horizon.js', 'floor.js', 'stream.js'], LAST = ['ground.js', 'sky.js', 'life.js'];
// (A world that names its files in all.js, as the game's server joins them, is loaded in that order.)
export function files(dir = path.join(REPO, 'public', REALM)) {
  const plain = path.join(REPO, 'public/plain'), has = d => fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith('.js') && f !== 'all.js').sort() : [], joined = path.join(dir, 'all.js');
  const shared = SHARED.filter(f => has(plain).includes(f)).map(f => 'plain/' + f);
  if (fs.existsSync(joined)) return { shared, own: [...fs.readFileSync(joined, 'utf8').matchAll(/^\/\/= (.+)$/gm)].flatMap(m => m[1].trim().split(/\s+/)).map(f => REALM + '/' + f) };
  const own = has(dir).filter(f => !SHARED.includes(f)), first = own.filter(f => f === 'map.js' || /^parts/.test(f)).sort((a, b) => a === 'map.js' ? -1 : b === 'map.js' ? 1 : 0);
  return { shared, own: [...first, ...own.filter(f => !first.includes(f) && !LAST.includes(f)), ...own.filter(f => LAST.includes(f))].map(f => REALM + '/' + f) };
}
// The world with its parts, in node: what pack.mjs holds the shapes against. (Another realm's files are all loaded: each may bring parts.)
export function country() {
  const require = createRequire(import.meta.url), at = f => path.join(REPO, 'public', f), { shared, own } = files();
  const plain = require(at(shared[0])); for (const f of own) if (REALM !== 'plain' || f === 'plain/parts.js') require(at(f));
  const P = plain.realms.get(REALM); if (!P) throw new Error(`public/${REALM}/map.js makes no realm named ${REALM}`); return P;
}
