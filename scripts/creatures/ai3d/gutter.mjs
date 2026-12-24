// node gutter.mjs <in.glb> <out.glb>: colours the empty texels round the patches of a far mesh's textures from the patch
// beside them (an older bake left them black: thin dark lines along every seam). Only the pictures change; the mesh is
// copied byte for byte. Run it, like pack.mjs, from a folder with @gltf-transform, meshoptimizer and sharp.
import fs from 'node:fs';
import sharp from 'sharp';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';

const [, , from, to] = process.argv, FINE = 4;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const prim = (await io.read(from)).getRoot().listMeshes().find(m => /_lod$/.test(m.getName())).listPrimitives()[0];
const uv = prim.getAttribute('TEXCOORD_0'), index = prim.getIndices().getArray();

// How much of each texel the mesh uses, 0 to 1, for a picture of size s.
function cover(s) {
  const n = s * FINE, hit = new Uint8Array(n * n), p = [[], [], []], out = new Float32Array(s * s);
  for (let i = 0; i < index.length; i += 3) {
    for (let k = 0; k < 3; k++) { uv.getElement(index[i + k], p[k]); p[k][0] *= n; p[k][1] *= n; }
    const [a, b, c] = p, area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (!area) continue;
    const side = (u, v, x, y) => ((v[0] - u[0]) * (y - u[1]) - (v[1] - u[1]) * (x - u[0])) / area >= 0;
    const lo = k => Math.max(0, Math.floor(Math.min(a[k], b[k], c[k]))), hi = k => Math.min(n - 1, Math.ceil(Math.max(a[k], b[k], c[k])));
    for (let y = lo(1); y <= hi(1); y++) for (let x = lo(0); x <= hi(0); x++) {
      const X = x + .5, Y = y + .5;
      if (side(a, b, X, Y) && side(b, c, X, Y) && side(c, a, X, Y)) hit[y * n + x] = 1;
    }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) out[(y / FINE | 0) * s + (x / FINE | 0)] += hit[y * n + x] / (FINE * FINE);
  return out;
}
const raw = async bytes => { const { data, info } = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true }); return { px: Float32Array.from(data), s: info.width }; };
const material = prim.getMaterial(), colour = await raw(material.getBaseColorTexture().getImage()); colour.bytes = Buffer.from(material.getBaseColorTexture().getImage());
async function fill(bytes, quality) {
  const { px, s } = await raw(bytes), used = cover(s), ok = new Uint8Array(s * s), step = colour.s / s;
  // Texels well inside a patch are sure. Those at its edge were blended with the black beside it when the picture was made
  // smaller: they count only in a patch too thin to have an inside, and only where a colour was baked at all.
  const inside = (i, r) => { const x = i % s, y = i / s | 0; let all = true; for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= s || Y >= s || used[Y * s + X] <= .99) all = false; } return all; };
  const core = Uint8Array.from(ok, (_, i) => used[i] > .99 && inside(i, 1) ? 1 : 0);
  for (let i = 0; i < ok.length; i++) {
    const x = i % s, y = i / s | 0, j = (y * step | 0) * colour.s + (x * step | 0), light = Math.max(colour.px[j * 3], colour.px[j * 3 + 1], colour.px[j * 3 + 2]);
    let near = core[i]; for (let dy = -2; dy <= 2 && !near; dy++) for (let dx = -2; dx <= 2; dx++) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < s && Y < s && core[Y * s + X]) { near = 1; break; } }
    ok[i] = core[i] || !near && used[i] > .3 && light >= 14 ? 1 : 0;
  }
  const was = px.slice(), first = ok.slice();
  let edge = []; for (let i = 0; i < ok.length; i++) if (!ok[i]) edge.push(i);
  while (edge.length) {
    const left = [], done = [];
    for (const i of edge) {
      const x = i % s, y = i / s | 0; let n = 0, r = 0, g = 0, b = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const X = x + dx, Y = y + dy, j = Y * s + X;
        if (X < 0 || Y < 0 || X >= s || Y >= s || !ok[j]) continue;
        n++; r += px[j * 3]; g += px[j * 3 + 1]; b += px[j * 3 + 2];
      }
      if (n) { px[i * 3] = r / n; px[i * 3 + 1] = g / n; px[i * 3 + 2] = b / n; done.push(i); } else left.push(i);
    }
    if (!done.length) break;
    for (const i of done) ok[i] = 1;
    edge = left;
  }
  // A baked texel by the edge that did not go dark keeps its own colour (teeth, nails: patches a few texels wide).
  if (bytes === colour.bytes) for (let i = 0; i < ok.length; i++) if (!first[i] && used[i] > .99) {
    const l = a => a[i * 3] + a[i * 3 + 1] + a[i * 3 + 2]; if (l(was) > .8 * l(px)) for (let k = 0; k < 3; k++) px[i * 3 + k] = was[i * 3 + k];
  }
  return sharp(Buffer.from(Uint8Array.from(px, Math.round)), { raw: { width: s, height: s, channels: 3 } }).webp({ quality, effort: 6 }).toBuffer();
}
const file = fs.readFileSync(from), jsonLength = file.readUInt32LE(12), json = JSON.parse(file.toString('utf8', 20, 20 + jsonLength)), bin = file.subarray(28 + jsonLength);
const swap = new Map();
for (const [texture, quality] of [[material.getBaseColorTexture(), 84], [material.getNormalTexture(), 90], [material.getMetallicRoughnessTexture(), 80]]) {
  if (!texture) continue;
  const old = texture === material.getBaseColorTexture() ? colour.bytes : Buffer.from(texture.getImage()), image = json.images.find(m => { const v = json.bufferViews[m.bufferView]; return old.equals(bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength)); });
  swap.set(image.bufferView, await fill(old, quality));
}
// The binary chunk again, view by view, each at a multiple of 4 (meshopt views keep their compressed bytes in an extension).
const parts = [], pad = n => (4 - n % 4) % 4; let at = 0;
const place = (view, bytes) => { view.byteOffset = at; view.byteLength = bytes.length; parts.push(bytes, Buffer.alloc(pad(bytes.length))); at += bytes.length + pad(bytes.length); };
json.bufferViews.forEach((view, i) => {
  const packed = view.extensions && (view.extensions.EXT_meshopt_compression || view.extensions.KHR_meshopt_compression), v = packed || view;
  if (!packed && view.buffer) return;
  place(v, swap.get(i) || bin.subarray(v.byteOffset || 0, (v.byteOffset || 0) + v.byteLength));
});
json.buffers[0].byteLength = at;
let text = Buffer.from(JSON.stringify(json)); text = Buffer.concat([text, Buffer.alloc(pad(text.length), 32)]);
const head = Buffer.alloc(20), tail = Buffer.alloc(8);
head.write('glTF', 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write('JSON', 16); tail.writeUInt32LE(at, 0); tail.write('BIN\0', 4);
fs.writeFileSync(to, Buffer.concat([head, text, tail, ...parts]));
console.log(to, file.length, '->', 28 + text.length + at);
