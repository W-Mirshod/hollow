// The Hollow: seven things the engine does not do by itself. Loaded once, before the first material is built (boot.mjs).
import { LightsNode, Matrix4, NodeFrame, NodeUpdateType, Object3D, Skeleton, SkinnedMesh, Vector3, WebGPURenderer } from 'three/webgpu';
import { If, length } from 'three/tsl';

/* 1. A light that is off costs nothing.
   The game keeps every light it may need (muzzle, blast, flare, headlight, fires) in the scene all the time, because adding
   one rebuilds every lit material. But the engine works each of them out in full for every pixel, black or not: a dozen
   dark lamps cost more than the sun. Here each lamp without a shadow stands behind a branch: a pixel out of its reach, or
   a lamp that is off, skips it. The pictures are the same: the sums that all lamps add to must begin before the first
   branch. Begun within one, they would begin anew in the next, and only the last lamp would be seen. */
const full = LightsNode.prototype.setupDirectLight, begun = new WeakMap();
function begin(builder) {
  const { reflectedLight: sums, lightingModel: model } = builder.context; let known = begun.get(builder); if (!known) begun.set(builder, known = new Set());
  for (const sum of [sums?.directDiffuse, sums?.directSpecular, model?.clearcoatSpecularDirect, model?.sheenSpecularDirect]) if (sum && !known.has(sum)) { known.add(sum); sum.addAssign(0); }
}
LightsNode.prototype.setupDirectLight = function (builder, lightNode, lightData) {
  const light = lightNode.light, reach = lightNode.cutoffDistanceNode;
  // A shadow is a texture read, which must not stand in a branch.
  if (!light || !(light.isPointLight || light.isSpotLight) || light.castShadow || light.map || light.colorNode || !reach) return full.call(this, builder, lightNode, lightData);
  begin(builder);
  const color = lightNode.colorNode, on = color.x.add(color.y).add(color.z).greaterThan(0);
  If(on.and(reach.lessThanEqual(0).or(length(lightNode.getLightVector(builder)).lessThan(reach))), () => { full.call(this, builder, lightNode, lightData); });
};

/* 2. A body with bones holds still far from the middle of the world.
   The graphics card is given each bone's place in the world, in numbers with seven digits: five kilometres out that is
   half a millimetre, and the hands on a gun 40 cm from the eye shiver. Here the bones are measured from a point near the
   body (skeleton.near), which moves along with it in steps. renderer.highPrecision (game.js) does the same for things
   without bones. */
const worldStep = SkinnedMesh.prototype.updateMatrixWorld, boneStep = SkinnedMesh.prototype.applyBoneTransform, STEP = 256;
SkinnedMesh.prototype.updateMatrixWorld = function (force) {
  worldStep.call(this, force);
  if (this.bindMode !== 'attached' || !this.skeleton) return;
  const w = this.matrixWorld.elements, near = this.skeleton.near || (this.skeleton.near = new Vector3());
  if (Math.abs(w[12] - near.x) > STEP || Math.abs(w[13] - near.y) > STEP || Math.abs(w[14] - near.z) > STEP) near.set(Math.round(w[12]), Math.round(w[13]), Math.round(w[14]));
  (this.worldInverse || (this.worldInverse = new Matrix4())).copy(this.bindMatrixInverse);
  const e = this.bindMatrixInverse.elements;
  for (let i = 0; i < 3; i++) e[12 + i] += e[i] * near.x + e[4 + i] * near.y + e[8 + i] * near.z;
};
// The engine's own rays and bounds work in the world.
SkinnedMesh.prototype.applyBoneTransform = function (index, target) {
  if (!this.worldInverse || this.bindMode !== 'attached') return boneStep.call(this, index, target);
  const shifted = this.bindMatrixInverse; this.bindMatrixInverse = this.worldInverse;
  try { return boneStep.call(this, index, target); } finally { this.bindMatrixInverse = shifted; }
};
const place = new Matrix4(), still = new Matrix4(), zero = new Vector3();
Skeleton.prototype.update = function () {
  const { bones, boneInverses, boneMatrices, boneTexture } = this, near = this.near || zero;
  for (let i = 0; i < bones.length; i++) {
    const e = place.multiplyMatrices(bones[i] ? bones[i].matrixWorld : still, boneInverses[i]).elements;
    e[12] -= near.x; e[13] -= near.y; e[14] -= near.z;
    place.toArray(boneMatrices, i * 16);
  }
  if (boneTexture !== null) boneTexture.needsUpdate = true;
};

/* 3. What is made ready ahead of time is used.
   Every material is built for the lamps and the fog around it, and the engine notes which ones by a number that it works
   out once a picture. compileAsync is not a picture, so while a level loads behind its curtain it wrote down the number of
   the last picture before it: the first real one found that nothing fitted, threw all of it away and built it again, on
   the spot. */
const compile = WebGPURenderer.prototype.compileAsync;
WebGPURenderer.prototype.compileAsync = function (...args) {
  if (this.info) this.info.calls++;
  return compile.apply(this, args);
};

/* 4. A level that was left is forgotten.
   For each thing it has drawn, the engine keeps what it built for the lamps, the fog and the pictures of that moment, until
   the thing itself is thrown away. But cars, boxes, monsters and guns outlive a level: each held the whole country it was
   last seen in, some 30 to 55 MB a visit. forget(scene) lets go of all that; what is drawn again is made ready again,
   which it has to be anyway under other lamps. Not to be called in the middle of a picture. */
WebGPURenderer.prototype.forget = function (scene) {
  const made = this._objects && this._objects._renderObjects; let n = 0;
  if (made) for (const one of [...made]) if (one.scene === scene) { one.dispose(); n++; }
  return n;
};

/* 5. What has not moved is not worked out again.
   For every picture the engine puts each thing's place together from its position, turn and size, marks it as moved, and so
   works out the place in the world of all that hangs on it, seen or not: over a thousand things where a hundred are in
   sight. Here a thing counts as moved only when one of those ten numbers is another than last time. And each place in the
   world bears a number of its own, by which whatever hangs on it knows whether it has already followed: so it makes no
   difference who worked it out, or when, or on what it hung before. */
const compose = Object3D.prototype.updateMatrix, copyThing = Object3D.prototype.copy, pose = Skeleton.prototype.pose; let places = 0;
Object.assign(Object3D.prototype, { _kept: null, _place: 0, _from: -1 });   // (the ten numbers; the number of its place; that of the place it was measured from, 0 for none)
Object3D.prototype.updateMatrix = function () {
  const p = this.position, q = this.quaternion, s = this.scale; let k = this._kept;
  if (k === null) k = this._kept = new Float64Array(10);
  else if (k[0] === p.x && k[1] === p.y && k[2] === p.z && k[3] === q.x && k[4] === q.y && k[5] === q.z && k[6] === q.w && k[7] === s.x && k[8] === s.y && k[9] === s.z && this.pivot === null) return;
  k[0] = p.x; k[1] = p.y; k[2] = p.z; k[3] = q.x; k[4] = q.y; k[5] = q.z; k[6] = q.w; k[7] = s.x; k[8] = s.y; k[9] = s.z;
  compose.call(this);
};
// Its place in the world, if that is another than last time. (A matrix that somebody writes by hand is not ours to remember.)
function settle(o, force) {
  if (o.matrixAutoUpdate) o.updateMatrix(); else if (o._kept !== null) o._kept = null;
  const on = o.parent, from = on === null ? 0 : on._place || (on._place = ++places);
  if (!o.matrixWorldNeedsUpdate && !force && o._from === from) return false;
  if (o.matrixWorldAutoUpdate === true) { if (on === null) o.matrixWorld.copy(o.matrix); else o.matrixWorld.multiplyMatrices(on.matrixWorld, o.matrix); }
  o.matrixWorldNeedsUpdate = false; o._from = from; o._place = ++places; return true;
}
// (What is hidden is left as it is until it is shown, as skipHidden() in game.js does for the scene; whoever wants to read its
// place meanwhile asks with force, or by updateWorldMatrix as getWorldPosition does.)
Object3D.prototype.updateMatrixWorld = function (force) {
  settle(this, force);
  const c = this.children; for (let i = 0, n = c.length; i < n; i++) if (force || c[i].visible) c[i].updateMatrixWorld(force);
};
Object3D.prototype.updateWorldMatrix = function (up, down, force = false) {
  if (up === true && this.parent !== null) this.parent.updateWorldMatrix(true, false);
  force = settle(this, force); if (down !== true) return;
  const c = this.children; for (let i = 0, n = c.length; i < n; i++) c[i].updateWorldMatrix(false, true, force);
};
// (these two write a thing's matrices past its position, turn and size)
Object3D.prototype.copy = function (...args) { copyThing.apply(this, args); this._kept = null; this._from = -1; return this; };
Skeleton.prototype.pose = function () { pose.call(this); for (const b of this.bones) if (b) { b._kept = null; b._from = -1; } };

/* 6. Whether a number has been brought up to date for this picture is written on it.
   Each thing drawn asks that of some thirty numbers of its material and its lamps, 1500 questions a picture, and the engine
   looks up every answer in a dictionary. */
const ask = NodeFrame.prototype.updateNode;
NodeFrame.prototype.updateNode = function (node) {
  const when = node.getUpdateType(this), of = node.updateReference(this);
  if (when === NodeUpdateType.OBJECT) { node.update(this); return; }
  if (when !== NodeUpdateType.RENDER && when !== NodeUpdateType.FRAME) { if (when !== NodeUpdateType.NONE) ask.call(this, node); return; }
  let done = node._done; if (done === undefined || node._doneOf !== of || node._doneBy !== this) { done = node._done = this._getMaps(this.updateMap, of); node._doneOf = of; node._doneBy = this; }
  if (when === NodeUpdateType.RENDER) { if (done.renderId !== this.renderId && node.update(this) !== false) done.renderId = this.renderId; }
  else if (done.frameId !== this.frameId && node.update(this) !== false) done.frameId = this.frameId;
};

/* 7. What was looked up for the last picture is looked up only once.
   For each thing drawn the engine goes through dictionaries within dictionaries to what it built for it (by the thing, its
   material, the picture and the lamps), to whether its groups of numbers are up to date, and to one key that is the same for
   everything in a picture. All three answers are nearly always last time's, so they are kept where they are asked for. */
const init = WebGPURenderer.prototype.init, PLAIN = 4;
WebGPURenderer.prototype.init = async function () { const done = await init.call(this); if (this._objects && this._nodes) remember(this._objects, this._nodes, this.info); return done; };
function remember(objects, nodes, info) {
  if (objects._quick) return; objects._quick = true;
  const chain = objects.getChainMap, dressed = new WeakSet();
  objects.getChainMap = function (pass) { const m = chain.call(this, pass); if (!dressed.has(m)) { dressed.add(m); quick(m); } return m; };
  // (the picture's scene, its lamps and its number)
  const key = nodes.getCacheKey; let scene = null, lights = null, call = -1, last = 0;
  nodes.getCacheKey = function (s, l) { if (s !== scene || l !== lights || info.calls !== call) { last = key.call(this, s, l); scene = s; lights = l; call = info.calls; } return last; };
  // (the note is the group's own: a copy of a group starts without one)
  nodes.updateGroup = function (group) {
    const node = group.groupNode; if (node.updateType === NodeUpdateType.OBJECT) return true;
    if (group._noteOf === group && group._noteBy === node && group._note === node.version) return false;
    group._noteOf = group; group._noteBy = node; group._note = node.version; return true;
  };
}
// Each thing remembers what was built for it last, once for its own material and once for one that stands in for it (shadows).
function quick(map) {
  const { get, set, delete: drop } = map;
  map.get = function (keys) {
    const o = keys[0], name = keys.length === PLAIN ? '_built' : '_builtOver', b = o[name];
    if (b && b.map === map && b.a === keys[1] && b.b === keys[2] && b.c === keys[3] && b.d === keys[4]) return b.it;
    const it = get.call(this, keys); if (it === undefined) return it;
    const n = b || (o[name] = {}); n.map = map; n.a = keys[1]; n.b = keys[2]; n.c = keys[3]; n.d = keys[4]; n.it = it; return it;
  };
  map.set = function (keys, it) { keys[0]._built = keys[0]._builtOver = null; return set.call(this, keys, it); };
  map.delete = function (keys) { if (keys[0]) keys[0]._built = keys[0]._builtOver = null; return drop.call(this, keys); };
}
