// The survivor's moves: clips from Quaternius's Universal Animation Library 1 and 2 (CC0) retargeted onto the
// survivor's skeleton (survivor.mjs output: plain Mixamo bone names, bind pose in metres, y up, facing +z).
// Retargeting is by world rotation: both skeletons are first brought into the same reference pose (the library's
// T-pose; the survivor's A-pose bind is turned into a T-pose by aiming each bone along the library's), then every
// frame each bone takes the library bone's world rotation change from that reference. The hips also carry the
// library's hip motion, scaled by hip height. Written as a skeleton-only GLB the game's mixer binds by bone name.
// Usage: node survivor-moves.mjs <survivor.glb> <ual1.glb> <ual2.glb> <out.glb>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { resample, prune, dedup } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { Matrix4, Vector3, Quaternion } from 'three';

const [, , targetPath, ual1Path, ual2Path, outPath] = process.argv;
await MeshoptDecoder.ready; await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
const FPS = 30;

// Library bone -> survivor bone. UAL1 (Godot export) uses Rigify DEF- names, UAL2 the Unreal mannequin's.
const SIDES = [['L', 'l', 'Left'], ['R', 'r', 'Right']];
const MAP1 = { 'DEF-hips': 'Hips', 'DEF-spine.001': 'Spine', 'DEF-spine.002': 'Spine1', 'DEF-spine.003': 'Spine2', 'DEF-neck': 'Neck', 'DEF-head': 'Head' };
const MAP2 = { pelvis: 'Hips', spine_01: 'Spine', spine_02: 'Spine1', spine_03: 'Spine2', neck_01: 'Neck', Head: 'Head' };
for (const [r, u, m] of SIDES) {
  Object.assign(MAP1, { [`DEF-shoulder.${r}`]: `${m}Shoulder`, [`DEF-upper_arm.${r}`]: `${m}Arm`, [`DEF-forearm.${r}`]: `${m}ForeArm`, [`DEF-hand.${r}`]: `${m}Hand`,
    [`DEF-thigh.${r}`]: `${m}UpLeg`, [`DEF-shin.${r}`]: `${m}Leg`, [`DEF-foot.${r}`]: `${m}Foot`, [`DEF-toe.${r}`]: `${m}ToeBase` });
  Object.assign(MAP2, { [`clavicle_${u}`]: `${m}Shoulder`, [`upperarm_${u}`]: `${m}Arm`, [`lowerarm_${u}`]: `${m}ForeArm`, [`hand_${u}`]: `${m}Hand`,
    [`thigh_${u}`]: `${m}UpLeg`, [`calf_${u}`]: `${m}Leg`, [`foot_${u}`]: `${m}Foot`, [`ball_${u}`]: `${m}ToeBase` });
  for (const [f1, f2, fm] of [['thumb', 'thumb', 'Thumb'], ['f_index', 'index', 'Index'], ['f_middle', 'middle', 'Middle'], ['f_ring', 'ring', 'Ring'], ['f_pinky', 'pinky', 'Pinky']])
    for (const k of [1, 2, 3]) { MAP1[`DEF-${f1}.0${k}.${r}`] = `${m}Hand${fm}${k}`; MAP2[`${f2}_0${k}_${u}`] = `${m}Hand${fm}${k}`; }
}
// The bone each survivor bone points at, for the reference pose (the T-pose is matched bone direction by bone direction).
const AIM = { Spine: 'Spine1', Spine1: 'Spine2', Spine2: 'Neck', Neck: 'Head' };
for (const [, , m] of SIDES) {
  Object.assign(AIM, { [`${m}Shoulder`]: `${m}Arm`, [`${m}Arm`]: `${m}ForeArm`, [`${m}ForeArm`]: `${m}Hand`, [`${m}Hand`]: `${m}HandMiddle1`,
    [`${m}UpLeg`]: `${m}Leg`, [`${m}Leg`]: `${m}Foot`, [`${m}Foot`]: `${m}ToeBase` });
  for (const f of ['Thumb', 'Index', 'Middle', 'Ring', 'Pinky']) { AIM[`${m}Hand${f}1`] = `${m}Hand${f}2`; AIM[`${m}Hand${f}2`] = `${m}Hand${f}3`; }
}
// name in the game <- [library, clip name, options]. loop: the last frame is made the first again; hold: a single pose.
const CLIPS = {
  idle: [1, 'Idle_Loop', { loop: true }], walk: [1, 'Walk_Loop', { loop: true }], jog: [1, 'Jog_Fwd_Loop', { loop: true }],
  sprint: [1, 'Sprint_Loop', { loop: true }], crouchIdle: [1, 'Crouch_Idle_Loop', { loop: true }], crouchWalk: [1, 'Crouch_Fwd_Loop', { loop: true }],
  death: [1, 'Death01', {}], drive: [1, 'Driving_Loop', { loop: true }], kneel: [1, 'Fixing_Kneeling', { loop: true }],
  hitChest: [1, 'Hit_Chest', {}], hitHead: [1, 'Hit_Head', {}], sit: [1, 'Sitting_Idle_Loop', { loop: true }],
  interact: [1, 'Interact', {}], jumpStart: [1, 'Jump_Start', {}], jumpLoop: [1, 'Jump_Loop', { loop: true }], jumpLand: [1, 'Jump_Land', {}],
  pistolIdle: [1, 'Pistol_Idle_Loop', { loop: true }], swim: [1, 'Swim_Fwd_Loop', { loop: true }], roll: [1, 'Roll', {}],
  knockback: [2, 'Hit_Knockback', {}], getUp: [2, 'LayToIdle', {}], carry: [2, 'Walk_Carry_Loop', { loop: true }],
  throw: [2, 'OverhandThrow', {}], consume: [2, 'Consume', {}], slide: [2, 'Slide_Loop', { loop: true }],
  // Single poses: lying hurt (the first frame of getting up), a body thrown over a shoulder starts from Death01's end.
  downed: [2, 'LayToIdle', { hold: 0 }], dead: [1, 'Death01', { hold: -1 }]
};

/* ---------- skeletons ---------- */
function skeleton(doc) {
  const root = doc.getRoot(), scene = root.getDefaultScene() || root.listScenes()[0], nodes = [];
  const walk = (n, parent) => { const i = nodes.length; nodes.push({ node: n, name: n.getName(), parent, t: new Vector3().fromArray(n.getTranslation()), r: new Quaternion().fromArray(n.getRotation()), s: new Vector3().fromArray(n.getScale()) }); for (const c of n.listChildren()) walk(c, i); };
  for (const n of scene.listChildren()) walk(n, -1);
  const byName = new Map(nodes.map((n, i) => [n.name, i])), byNode = new Map(nodes.map((n, i) => [n.node, i]));
  return { nodes, byName, byNode };
}
// World matrices of every node for a pose (locals: arrays of t, r, s per node index).
function fk(sk, T, R, S) {
  const W = sk.nodes.map(() => new Matrix4());
  sk.nodes.forEach((n, i) => { const l = new Matrix4().compose(T[i], R[i], S[i]); W[i] = n.parent < 0 ? l : W[n.parent].clone().multiply(l); });
  return W;
}
const restPose = sk => [sk.nodes.map(n => n.t.clone()), sk.nodes.map(n => n.r.clone()), sk.nodes.map(n => n.s.clone())];
// A clip sampled at time t into locals (rest where a node has no channel).
function sampler(sk, anim) {
  const ch = [];
  for (const c of anim.listChannels()) {
    const i = sk.byNode.get(c.getTargetNode()); if (i === undefined) continue;
    const s = c.getSampler(); ch.push({ i, path: c.getTargetPath(), times: s.getInput().getArray(), values: s.getOutput().getArray(), interp: s.getInterpolation() });
  }
  let duration = 0; for (const c of ch) duration = Math.max(duration, c.times[c.times.length - 1]);
  const at = t => {
    const [T, R, S] = restPose(sk);
    for (const c of ch) {
      const n = c.times.length, size = c.path === 'rotation' ? 4 : 3, cubic = c.interp === 'CUBICSPLINE', stride = cubic ? size * 3 : size, off = cubic ? size : 0;
      let k = 0; while (k < n - 2 && c.times[k + 1] <= t) k++;
      const t0 = c.times[k], t1 = c.times[Math.min(n - 1, k + 1)], u = c.interp === 'STEP' || t1 <= t0 ? 0 : Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
      const a = k * stride + off, b = Math.min(n - 1, k + 1) * stride + off, v = c.values;
      if (c.path === 'rotation') R[c.i] = new Quaternion(v[a], v[a + 1], v[a + 2], v[a + 3]).normalize().slerp(new Quaternion(v[b], v[b + 1], v[b + 2], v[b + 3]).normalize(), u);
      else { const A = new Vector3(v[a], v[a + 1], v[a + 2]), B = new Vector3(v[b], v[b + 1], v[b + 2]); (c.path === 'translation' ? T : S)[c.i] = A.lerp(B, u); }
    }
    return [T, R, S];
  };
  return { at, duration };
}
const quatOf = m => { const t = new Vector3(), q = new Quaternion(), s = new Vector3(); m.decompose(t, q, s); return q.normalize(); };
const posOf = m => new Vector3().setFromMatrixPosition(m);

/* ---------- the survivor ---------- */
const tDoc = await io.read(targetPath), tSk = skeleton(tDoc);
const tJoints = tDoc.getRoot().listSkins()[0].listJoints().map(j => tSk.byNode.get(j));
const tBindW = fk(tSk, ...restPose(tSk));
const tIdx = name => { const i = tSk.byName.get(name); if (i === undefined) throw new Error('survivor has no ' + name); return i; };

/* ---------- each library ---------- */
const libs = {};
for (const [key, path, map] of [[1, ual1Path, MAP1], [2, ual2Path, MAP2]]) {
  const doc = await io.read(path), sk = skeleton(doc), anims = new Map(doc.getRoot().listAnimations().map(a => [a.getName(), a]));
  const refW = fk(sk, ...sampler(sk, anims.get('A_TPose')).at(0));
  const pairs = Object.entries(map).filter(([s]) => sk.byName.has(s)).map(([s, t]) => [sk.byName.get(s), tIdx(t)]);
  const srcOf = new Map(pairs.map(([s, t]) => [t, s]));
  // The survivor's reference pose: the bind pose with each aimed bone turned (least rotation) to point where the
  // library's bone points in its T-pose, parents first, so the two stand the same way.
  const refR = tSk.nodes.map(n => n.r.clone()), refWorldQ = [];
  tSk.nodes.forEach((n, i) => {
    const parentQ = n.parent < 0 ? new Quaternion() : refWorldQ[n.parent];
    let q = parentQ.clone().multiply(n.r);
    const aim = AIM[n.name], ci = aim !== undefined ? tSk.byName.get(aim) : undefined, s = srcOf.get(i), sc = ci !== undefined ? srcOf.get(ci) : undefined;
    if (ci !== undefined && s !== undefined && sc !== undefined) {
      const have = tSk.nodes[ci].t.clone().applyQuaternion(q).normalize();
      const want = posOf(refW[sc]).sub(posOf(refW[s])).normalize();
      q = new Quaternion().setFromUnitVectors(have, want).multiply(q);
    }
    refWorldQ[i] = q.normalize();
    refR[i] = parentQ.clone().invert().multiply(q).normalize();
  });
  const hipsS = sk.byName.get(Object.keys(map).find(k => map[k] === 'Hips')), hipsT = tIdx('Hips');
  const scale = posOf(tBindW[hipsT]).y / posOf(refW[hipsS]).y;
  libs[key] = { sk, anims, refW, pairs, srcOf, refWorldQ, refR, hipsS, hipsT, scale, refHips: posOf(refW[hipsS]) };
  console.log('library', key, 'bones matched', pairs.length, 'hip scale', scale.toFixed(3));
}

/* ---------- retarget ---------- */
const out = tDoc; // reuse the survivor document: drop its mesh, keep the skeleton, add the clips
const root = out.getRoot();
for (const n of root.listNodes()) { if (n.getMesh()) n.setMesh(null); n.setSkin(null); }
for (const m of root.listMeshes()) m.dispose();
const buffer = root.listBuffers()[0];
for (const [name, [lib, clip, opt]] of Object.entries(CLIPS)) {
  const L = libs[lib], anim = L.anims.get(clip); if (!anim) throw new Error('no clip ' + clip);
  const smp = sampler(L.sk, anim);
  let times;
  if (opt.hold !== undefined) times = [opt.hold < 0 ? smp.duration : opt.hold];
  else { const n = Math.max(2, Math.round(smp.duration * FPS) + 1); times = Array.from({ length: n }, (_, k) => Math.min(smp.duration, k / FPS)); }
  const rot = new Map(), hips = [];
  for (const t of times) {
    const W = fk(L.sk, ...smp.at(t));
    const worldQ = [];
    tSk.nodes.forEach((n, i) => {
      const parentQ = n.parent < 0 ? new Quaternion() : worldQ[n.parent], s = L.srcOf.get(i);
      let q;
      if (s !== undefined) q = quatOf(W[s]).multiply(quatOf(L.refW[s]).invert()).multiply(L.refWorldQ[i]).normalize();
      else q = parentQ.clone().multiply(L.refR[i]);
      worldQ[i] = q;
      if (s !== undefined || L.refR[i].angleTo(n.r) > 1e-4) { const local = parentQ.clone().invert().multiply(q).normalize(); (rot.get(i) || rot.set(i, []).get(i)).push(local); }
    });
    // Hips: the library's hip travel from its reference, scaled, added to the survivor's bind hip position.
    const p = posOf(W[L.hipsS]).sub(L.refHips).multiplyScalar(L.scale).add(posOf(tBindW[L.hipsT]));
    const parent = tSk.nodes[L.hipsT].parent, local = parent < 0 ? p : p.applyMatrix4(tBindW[parent].clone().invert());
    hips.push(local);
  }
  if (opt.loop && times.length > 2) { for (const list of rot.values()) list[list.length - 1] = list[0].clone(); hips[hips.length - 1] = hips[0].clone(); }
  const a = out.createAnimation(name);
  const input = out.createAccessor().setType('SCALAR').setArray(new Float32Array(opt.hold !== undefined ? [0] : times)).setBuffer(buffer);
  for (const [i, list] of rot) {
    // Keep quaternions in one hemisphere so interpolation takes the short way.
    for (let k = 1; k < list.length; k++) if (list[k].dot(list[k - 1]) < 0) list[k].set(-list[k].x, -list[k].y, -list[k].z, -list[k].w);
    const arr = new Float32Array(list.length * 4); list.forEach((q, k) => arr.set([q.x, q.y, q.z, q.w], k * 4));
    const smpl = out.createAnimationSampler().setInput(input).setOutput(out.createAccessor().setType('VEC4').setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR');
    a.addSampler(smpl).addChannel(out.createAnimationChannel().setTargetNode(tSk.nodes[i].node).setTargetPath('rotation').setSampler(smpl));
  }
  { const arr = new Float32Array(hips.length * 3); hips.forEach((v, k) => arr.set([v.x, v.y, v.z], k * 3));
    const smpl = out.createAnimationSampler().setInput(input).setOutput(out.createAccessor().setType('VEC3').setArray(arr).setBuffer(buffer)).setInterpolation('LINEAR');
    a.addSampler(smpl).addChannel(out.createAnimationChannel().setTargetNode(tSk.nodes[L.hipsT].node).setTargetPath('translation').setSampler(smpl)); }
  console.log(name.padEnd(12), clip.padEnd(20), times.length, 'frames', (times[times.length - 1] || 0).toFixed(2) + 's');
}
// Rest pose of the skeleton-only file: the survivor's bind (the game's body keeps its own).
for (const t of root.listTextures()) t.dispose();
for (const m of root.listMaterials()) m.dispose();
await out.transform(resample({ tolerance: 1e-4 }), prune({ keepLeaves: true }), dedup());
// Keyframes meshopt-packed: rotations as 16-bit quaternions, translations 12-bit exponential (about 30% smaller).
out.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.FILTER });
await io.write(outPath, out);
