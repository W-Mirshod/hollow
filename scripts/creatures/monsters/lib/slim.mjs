// node slim.mjs in.glb out.glb : before ~/pack/pack.mjs. Sizes the pictures itself, so that the full file stays under 1 MB: far roughness 256, normals 1024 without grain finer than a texel.
import { createRequire } from 'node:module'; import { pathToFileURL } from 'node:url'; import os from 'node:os';
const R = createRequire(os.homedir() + '/pack/package.json'), get = async n => { const m = await import(pathToFileURL(R.resolve(n))); return m.default && !m.NodeIO && !m.ALL_EXTENSIONS ? m.default : m; };
const { NodeIO } = await get('@gltf-transform/core'), { ALL_EXTENSIONS } = await get('@gltf-transform/extensions'), sharp = await get('sharp');
const [, , a, b, soft = '.55'] = process.argv, io = new NodeIO().registerExtensions(ALL_EXTENSIONS), doc = await io.read(a);
for (const t of doc.getRoot().listTextures()) {
  const n = t.getName(); let s = null;
  if (/lod.*rough/.test(n)) s = sharp(t.getImage()).resize(256, 256); else if (/nrm/.test(n) && !/lod/.test(n)) s = sharp(t.getImage()).resize(1024, 1024).blur(+soft); else if (/rough/.test(n) && !/lod/.test(n)) s = sharp(t.getImage()).resize(512, 512).blur(.5);
  if (s) { t.setImage(new Uint8Array(await s.png().toBuffer())).setMimeType('image/png'); console.log('slim', n); }
}
for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('COLOR_0', null);   // left over from painting; the game would multiply it over the texture
await io.write(b, doc);
