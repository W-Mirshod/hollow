// An animated first-person rig (Sketchfab "allanims" export via Objaverse) -> public/models/guns/fp/<kind>.glb.
//   node scripts/models/viewmodel.mjs <raw.glb> <out.glb> <kind>
//   node scripts/models/viewmodel.mjs <raw.glb> <out arms.glb> --arms     (the shared glove/sleeve material alone)
// public/gunrig.js (RIGS) holds everything about a rig: the eye point and units (baked into a 'vm' node that puts the
// camera at the origin looking down -Z, metres), and the clip ranges cut from the one timeline into named clips. The
// arms' textures are shared by most rigs: their material is renamed 'arms' and emptied; the game dresses it from
// arms.glb. Then: textures to WebP (base colour and normal 1024, the rest 512), redundant keys dropped, meshopt.
import { createRequire } from 'module';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, resample, textureCompress, meshopt, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
const require = createRequire(import.meta.url);
const { RIGS, viewMatrix } = require('../../public/gunrig.js');
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
const [input, output, kind] = process.argv.slice(2);
const doc = await io.read(input);
const root = doc.getRoot(), scene = root.listScenes()[0];
const skinnedMaterial = () => {
  for (const n of root.listNodes()) if (n.getSkin() && n.getMesh()) for (const p of n.getMesh().listPrimitives()) if (p.getMaterial()) return p.getMaterial();
  return null;
};

if (kind === '--arms') {
  // Keep only the arms material, on one triangle.
  const mat = skinnedMaterial(); mat.setName('arms');
  for (const n of root.listNodes()) n.dispose();
  for (const m of root.listMeshes()) m.dispose();
  for (const a of root.listAnimations()) a.dispose();
  for (const s of root.listSkins()) s.dispose();
  const buffer = root.listBuffers()[0] || doc.createBuffer();
  const pos = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 0, 0.001, 0, 0, 0, 0.001, 0])).setBuffer(buffer);
  const nor = doc.createAccessor().setType('VEC3').setArray(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1])).setBuffer(buffer);
  const uv = doc.createAccessor().setType('VEC2').setArray(new Float32Array([0, 0, 1, 0, 0, 1])).setBuffer(buffer);
  const prim = doc.createPrimitive().setAttribute('POSITION', pos).setAttribute('NORMAL', nor).setAttribute('TEXCOORD_0', uv).setMaterial(mat);
  scene.addChild(doc.createNode('arms').setMesh(doc.createMesh('arms').addPrimitive(prim)));
} else {
  const spec = RIGS[kind];
  if (!spec) throw new Error('unknown kind ' + kind);
  // 1. The camera at the origin, metres.
  const vm = doc.createNode('vm').setMatrix(viewMatrix(kind));
  for (const n of [...scene.listChildren()]) { scene.removeChild(n); vm.addChild(n); }
  scene.addChild(vm);
  // 2. Named clips cut from the single timeline (all channels are LINEAR translation/rotation).
  const src = root.listAnimations()[0];
  const buffer = root.listBuffers()[0];
  const lerp = (out, a, b, t, n, quat) => {
    if (quat) {
      let d = 0; for (let i = 0; i < 4; i++) d += a[i] * b[i];
      const s = d < 0 ? -1 : 1; let l = 0;
      for (let i = 0; i < 4; i++) { out[i] = a[i] * (1 - t) + b[i] * s * t; l += out[i] * out[i]; }
      l = Math.sqrt(l) || 1; for (let i = 0; i < 4; i++) out[i] /= l;
    } else for (let i = 0; i < n; i++) out[i] = a[i] * (1 - t) + b[i] * t;
    return out;
  };
  for (const [name, [t0, t1]] of Object.entries(spec.clips)) {
    const anim = doc.createAnimation(name);
    for (const ch of src.listChannels()) {
      const s = ch.getSampler(), inp = s.getInput().getArray(), outArr = s.getOutput().getArray(), n = s.getOutput().getElementSize();
      const quat = ch.getTargetPath() === 'rotation';
      const at = t => {
        if (t <= inp[0]) return Array.from(outArr.slice(0, n));
        const last = inp.length - 1;
        if (t >= inp[last]) return Array.from(outArr.slice(last * n, last * n + n));
        let lo = 0, hi = last; while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (inp[mid] <= t) lo = mid; else hi = mid; }
        const k = (t - inp[lo]) / (inp[hi] - inp[lo] || 1);
        return lerp(new Array(n), outArr.slice(lo * n, lo * n + n), outArr.slice(hi * n, hi * n + n), k, n, quat);
      };
      const times = [0], values = [...at(t0)];
      for (let i = 0; i < inp.length; i++) if (inp[i] > t0 + 1e-4 && inp[i] < t1 - 1e-4) { times.push(inp[i] - t0); values.push(...outArr.slice(i * n, i * n + n)); }
      times.push(t1 - t0); values.push(...at(t1));
      const input2 = doc.createAccessor().setType('SCALAR').setArray(new Float32Array(times)).setBuffer(buffer);
      const output2 = doc.createAccessor().setType(n === 4 ? 'VEC4' : 'VEC3').setArray(new Float32Array(values)).setBuffer(buffer);
      const sampler = doc.createAnimationSampler().setInput(input2).setOutput(output2).setInterpolation('LINEAR');
      anim.addSampler(sampler).addChannel(doc.createAnimationChannel().setTargetNode(ch.getTargetNode()).setTargetPath(ch.getTargetPath()).setSampler(sampler));
    }
  }
  src.dispose();
  // 3. Shared arms: an empty, dark material named 'arms' (the game swaps in arms.glb's).
  const arms = skinnedMaterial();
  if (arms) {
    arms.setName('arms');
    if (spec.arms !== 'own') {
      arms.setBaseColorTexture(null).setNormalTexture(null).setMetallicRoughnessTexture(null).setOcclusionTexture(null).setEmissiveTexture(null);
      arms.setBaseColorFactor([0.09, 0.1, 0.09, 1]).setMetallicFactor(0).setRoughnessFactor(0.9);
    }
  }
}
await doc.transform(
  dedup(), prune({ keepLeaves: false, keepAttributes: true }), resample({ tolerance: 1e-4 }), weld(),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(baseColor|normal)/, resize: [1024, 1024], quality: 82 }),
  textureCompress({ encoder: sharp, targetFormat: 'webp', slots: /^(?!baseColor|normal)/, resize: [512, 512], quality: 82 }),
  unpartition(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
await io.write(output, doc);
const r = doc.getRoot();
console.log(output, 'anims', r.listAnimations().map(a => a.getName()).join(','), 'textures', r.listTextures().length, 'materials', r.listMaterials().map(m => m.getName()).join(','));
