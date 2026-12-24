// The Hollow: four things the engine does not do by itself. Loaded once, before the first material is built (boot.mjs).
import { LightsNode, Matrix4, Skeleton, SkinnedMesh, Vector3, WebGPURenderer } from 'three/webgpu';
import { If, length } from 'three/tsl';

/* 1. A light that is off costs nothing.
   The game keeps every light it may need (muzzle, blast, flare, headlight, fires) in the scene all the time, because adding
   one rebuilds every lit material. But the engine works each of them out in full for every pixel, black or not: a dozen
   dark lamps cost more than the sun. Here each lamp without a shadow stands behind a branch: a pixel out of its reach, or
   a lamp that is off, skips it. The pictures are the same. */
const full = LightsNode.prototype.setupDirectLight;
LightsNode.prototype.setupDirectLight = function (builder, lightNode, lightData) {
  const light = lightNode.light, reach = lightNode.cutoffDistanceNode;
  // A shadow is a texture read, which must not stand in a branch.
  if (!light || !(light.isPointLight || light.isSpotLight) || light.castShadow || light.map || light.colorNode || !reach) return full.call(this, builder, lightNode, lightData);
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
