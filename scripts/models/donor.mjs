// A gun that has no first-person animation of its own, held by the arms of a donor rig from the same animated series:
//   node scripts/models/donor.mjs <raw folder> <kind | all>      -> <raw folder>/<kind>_donor.glb
// The result is a raw rig like the donor's own (one "allanims" timeline, the arms skinned), with the donor's gun meshes
// removed and the static gun riding the donor's animated gun body, scaled to life and placed so the gun hand sits on its
// pistol grip; parts named in `parts` ride another donor node instead (a drum carried by the magazine's node, so it
// comes out and goes back in with the reload). It then goes through viewmodel.mjs like any rig, with its RIGS entry
// (public/gunrig.js, src: '<kind>_donor'):
//   node scripts/models/viewmodel.mjs <raw>/<kind>_donor.glb public/models/guns/fp/<kind>.glb <kind>
// DONORS[kind]: donor / gun: raw file names (Objaverse uid in the comment); hide: regex of the donor's own gun nodes
// (their meshes are dropped); to: the donor node that carries the gun; t, r (degrees, XYZ), s: the gun's placement in
// the rig's world at rest; drop: regex of the gun file's nodes to leave out; parts: [{ re, to }]; materials: factor
// overrides by material name ({ color: [r, g, b], metal, rough }), for untextured guns that read as plastic; rename:
// { regex: name } for gun nodes the game looks up (the RPG's rocket), every other gun node is renamed gun_*; edits:
// [{ re, t, s, about }] moves or rescales gun nodes in the gun file's own frame (before parts are re-hung); merge:
// join the static gun meshes by material (fewer draw calls); unify: { target: [material names] } paints near-identical
// untextured materials as one (so join has fewer to keep apart); simplify: { ratio, error } for dense gun meshes.
// Needs the same tools as viewmodel.mjs (README.md); gl-matrix for the placement.
import fs from 'fs';
import path from 'path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { join, mergeDocuments, prune, simplifyPrimitive, unpartition, weldPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptSimplifier } from 'meshoptimizer';
import { mat4, quat } from 'gl-matrix';

export const DONORS = {
  // AA-12 Redesign (Naudaff3D, c68a127798084ca7b302d6066bc23a25) in the arms of "fps AK animated" (b0b1bae4...).
  auto: {
    donor: 'ak_anim', gun: 'aa12_naudaff',
    hide: '^(base|bolt|release|trigger|mag|bullet)_ak74_0$', to: 'base',
    t: [0, -6.3, 17.65], r: [0, -90, 0], s: 7.0,
    parts: [{ re: '^Cylinder_2$', to: 'mag' }], merge: true, simplify: { ratio: 0.25, error: 0.003 },
    // Sixteen near-black and steel materials as four: matte black, satin black, dark steel, bright steel.
    unify: {
      Body: ['Body_Second_Color', 'Foregrip', 'Magazine'], Fourt_Color: ['Third_Color', 'Rail', 'Scope_Color_2', 'Red_Dot_Sight'],
      Barrel: ['Default_Sight', 'Muzzle_Brake'], Metallic_2: ['Metallic']
    },
    materials: {
      Metallic: { color: [0.32, 0.32, 0.32], rough: 0.38 }, Metallic_2: { color: [0.22, 0.22, 0.22], rough: 0.32 },
      Fourt_Color: { color: [0.05, 0.05, 0.052], metal: 0.75, rough: 0.48 }, Magazine: { color: [0.02, 0.02, 0.021], metal: 0.6, rough: 0.55 },
      Barrel: { color: [0.12, 0.12, 0.12], rough: 0.36 }
    }
  },
  // Flare Gun (soidev, ca3695b7ecaf4e35a8b3f2e1ffb84c2c), the long-barrel pistol alone, levelled, in the hand of
  // "pistol animated" (cbe1e14b...).
  flare: {
    donor: 'pistol_anim_c', gun: 'flare_soidev',
    hide: '^(base|clip|bullet|trigger|bolt)_pistol1_0$', to: 'base', drop: '^(FlareGun_Long|Flare_Short|FlareGunShort)',
    t: [0, -9.32, 2.07], r: [-27.5, 0, 0], s: 0.92
  },
  // RPG-7 (Tactical_Beard, 01c0fa7bb9e0439cac27264b3119a3fd) in the arms of "fps AK animated": the gun hand on the rear
  // grip, the support hand round the tube behind the front sight; the rocket stays in the muzzle.
  rpg: {
    donor: 'ak_anim', gun: 'rpg7_tactical',
    hide: '^(base|bolt|release|trigger|mag|bullet)_ak74_0$', to: 'base',
    t: [0, 6.25, -5.47], r: [0, -90, 0], s: 95, rename: { '^Cylinder\\.000$': 'rocket' }
  },
  // CrossBow ZHNETS (Andrewbezg, df1cdde9889348c590c701303496b6d1) in the arms of "grenadelauncher animated"
  // (8599cf01...): pistol grip and vertical fore-grip, as on the launcher; the display bolt laid on the rail.
  crossbow: {
    donor: 'glauncher_anim_b', gun: 'crossbow_zhnets',
    hide: '_grenadelauncher_0$', to: 'base',
    t: [0, 4.95, 17.5], r: [0, 180, 0], s: 125,
    rename: { '^38_low$': 'arrow', '^36_low$': 'arrow_head', '^37_low$': 'arrow_fletch' },
    edits: [{ re: '^arrow', t: [0, -0.092, 0.03] }], merge: true, simplify: { ratio: 0.5, error: 0.002 }
  },
  // Silent Nail Gun (kutejnikov, 92469b95a180407e87d2eb7dbc12c6f1) in the arms of "fps AK animated": the support hand
  // round a fattened suppressor shroud; the nail magazine hung under the shroud's root where the AK's magazine sits
  // (instead of on top, where it blocked the view), riding the magazine's node through the reload.
  nailgun: {
    donor: 'ak_anim', gun: 'nailgun_kutej',
    hide: '^(base|bolt|release|trigger|mag|bullet)_ak74_0$', to: 'base',
    t: [0, 15.12, -9.92], r: [0, 90, 0], s: 1.3,
    edits: [
      { re: '^silencer_2$', s: [1, 1.85, 1.85], about: [0, -1.96, 0] },
      { re: '^(magazine|cartridge|bullet)_low', s: [1, -1, -1], about: [-0.6, 0.4, 0], t: [-19.3, -5.7, 0] }
    ],
    parts: [{ re: '^(magazine|cartridge|bullet)_low', to: 'mag' }]
  }
};

async function build(rawDir, kind) {
  const D = DONORS[kind]; if (!D) throw new Error('unknown kind ' + kind);
  await MeshoptDecoder.ready;
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
  const doc = await io.read(path.join(rawDir, D.donor + '.glb'));
  const gunDoc = await io.read(path.join(rawDir, D.gun + '.glb'));
  const root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0];
  const donorAnims = new Set(root.listAnimations());
  // The gun file: props dropped, every node renamed gun_* (so nothing in it answers to the rig's own names: base, mag, lens).
  const gunRoot = gunDoc.getRoot();
  if (D.drop) { const re = new RegExp(D.drop, 'i'); for (const n of gunRoot.listNodes()) if (re.test(n.getName())) n.dispose(); }
  const renames = Object.entries(D.rename || {}).map(([re, name]) => [new RegExp(re), name]);
  for (const n of gunRoot.listNodes()) {
    const hit = renames.find(([re]) => re.test(n.getName()));
    n.setName(hit ? hit[1] : 'gun_' + n.getName());
  }
  for (const m of gunRoot.listMaterials()) {
    const o = D.materials && D.materials[m.getName()]; if (!o) continue;
    if (o.color) m.setBaseColorFactor([...o.color, m.getBaseColorFactor()[3]]);
    if (o.metal !== undefined) m.setMetallicFactor(o.metal);
    if (o.rough !== undefined) m.setRoughnessFactor(o.rough);
  }
  const gunScene = gunRoot.getDefaultScene() || gunRoot.listScenes()[0];
  const map = mergeDocuments(doc, gunDoc);
  const merged = map.get(gunScene);
  for (const a of root.listAnimations()) if (!donorAnims.has(a)) a.dispose();
  const byName = name => root.listNodes().find(n => n.getName() === name);
  // The donor's own gun goes.
  const hide = new RegExp(D.hide, 'i');
  for (const n of root.listNodes()) if (hide.test(n.getName())) n.setMesh(null);
  // The new gun: one node under the donor's gun body, placed at rest where (t, r, s) say in the rig's world.
  const host = byName(D.to); if (!host) throw new Error('no donor node ' + D.to);
  const gun = doc.createNode('gun');
  for (const n of [...merged.listChildren()]) { merged.removeChild(n); gun.addChild(n); }
  merged.dispose();
  host.addChild(gun);
  // Euler XYZ in degrees, as three.js reads it: q = qx * qy * qz.
  const axis = (a, d) => quat.setAxisAngle(quat.create(), a, d * Math.PI / 180);
  const q = quat.multiply(quat.create(), quat.multiply(quat.create(), axis([1, 0, 0], D.r[0]), axis([0, 1, 0], D.r[1])), axis([0, 0, 1], D.r[2]));
  const world = mat4.fromRotationTranslationScale(mat4.create(), q, D.t, [D.s, D.s, D.s]);
  const inv = mat4.invert(mat4.create(), host.getWorldMatrix());
  gun.setMatrix(mat4.multiply(mat4.create(), inv, world));
  // Edits in the gun file's own frame: a node moved (t) or rescaled about a point (s, about), e.g. a prop arrow laid
  // on the rail. W' = G * T(t) * T(about) * S * T(-about) * G^-1 * W, G the gun file's frame in the rig's world.
  const G = gun.getWorldMatrix(), Ginv = mat4.invert(mat4.create(), G);
  for (const e of D.edits || []) {
    const re = new RegExp(e.re, 'i'), about = e.about || [0, 0, 0], sc = Array.isArray(e.s) ? e.s : [e.s || 1, e.s || 1, e.s || 1];
    const M = mat4.fromTranslation(mat4.create(), (e.t || [0, 0, 0]).map((v, i) => v + about[i]));
    mat4.scale(M, M, sc); mat4.translate(M, M, about.map(v => -v));
    const nodes = []; gun.traverse(n => { if (n !== gun && re.test(n.getName().replace(/^gun_/, ''))) nodes.push(n); });
    for (const n of nodes) {
      const w = mat4.multiply(mat4.create(), G, mat4.multiply(mat4.create(), M, mat4.multiply(mat4.create(), Ginv, n.getWorldMatrix())));
      const parent = n.getParentNode();
      n.setMatrix(parent ? mat4.multiply(mat4.create(), mat4.invert(mat4.create(), parent.getWorldMatrix()), w) : w);
    }
  }
  // simplify: { ratio, error } thins dense gun meshes (meshoptimizer), parts included.
  if (D.simplify) {
    await MeshoptSimplifier.ready;
    const done = new Set();
    gun.traverse(n => {
      if (n === gun || !n.getMesh() || n.getSkin()) return;
      for (const prim of n.getMesh().listPrimitives()) {
        if (done.has(prim)) continue; done.add(prim);
        weldPrimitive(prim);
        simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: D.simplify.ratio, error: D.simplify.error });
      }
    });
  }
  // Parts carried by other donor nodes, where they sit at rest.
  for (const p of D.parts || []) {
    const re = new RegExp(p.re, 'i'), to = byName(p.to); if (!to) throw new Error('no donor node ' + p.to);
    const nodes = []; gun.traverse(n => { if (n !== gun && re.test(n.getName().replace(/^gun_/, ''))) nodes.push(n); });
    for (const n of nodes) {
      const w = n.getWorldMatrix(), parent = n.getParentNode();
      if (parent) parent.removeChild(n);
      to.addChild(n);
      n.setMatrix(mat4.multiply(mat4.create(), mat4.invert(mat4.create(), to.getWorldMatrix()), w));
    }
  }
  // merge: the gun's static meshes (not the parts, nor the renamed hooks) hung straight under 'gun' and joined by
  // material, one draw call each.
  const hooked = n => { for (let a = n; a && a !== gun; a = a.getParentNode()) if (!/^gun_/.test(a.getName())) return true; return false; };
  const gunMeshes = () => { const list = []; gun.traverse(n => { if (n !== gun && n.getMesh() && !n.getSkin()) list.push(n); }); return list; };
  if (D.merge) {
    const Gi = mat4.invert(mat4.create(), gun.getWorldMatrix());
    for (const n of gunMeshes()) {
      if (hooked(n)) continue;
      const w = n.getWorldMatrix(); n.getParentNode().removeChild(n); gun.addChild(n);
      n.setMatrix(mat4.multiply(mat4.create(), Gi, w));
    }
  }
  if (D.unify) {
    const byMat = name => root.listMaterials().find(m => m.getName() === name);
    for (const [target, names] of Object.entries(D.unify)) {
      const to = byMat(target); if (!to) throw new Error('no material ' + target);
      for (const n of gunMeshes()) for (const prim of n.getMesh().listPrimitives()) {
        const m = prim.getMaterial(); if (m && names.includes(m.getName())) prim.setMaterial(to);
      }
    }
  }
  root.setDefaultScene(scene);
  for (const s of root.listScenes()) if (s !== scene) s.dispose();
  const steps = [];
  if (D.merge) steps.push(join({ keepNamed: false, cleanup: false, filter: n => n.getParentNode() === gun && !hooked(n) }));
  await doc.transform(...steps, prune({ keepLeaves: true, keepAttributes: true }), unpartition());
  const out = path.join(rawDir, kind + '_donor.glb');
  await io.write(out, doc);
  console.log(out, (fs.statSync(out).size / 1e6).toFixed(2) + ' MB', 'nodes', root.listNodes().length, 'anims', root.listAnimations().map(a => a.getName()).join(','));
}

if (import.meta.url === 'file://' + process.argv[1] || process.argv[1] && import.meta.url.endsWith(path.basename(process.argv[1]))) {
  const [rawDir, which] = process.argv.slice(2);
  if (!rawDir || !which) { console.error('usage: donor.mjs <raw folder> <kind|all>'); process.exit(1); }
  for (const kind of which === 'all' ? Object.keys(DONORS) : [which]) await build(rawDir, kind);
}
