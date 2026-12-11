'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const THREE = require('three');
const Systems = require('../public/systems.js');

// Geometry/material contracts use shipping Three r187. Pixel buffers are real;
// canvas paths/text and GPU shading are not rasterized by this unit-test harness.
function drawingContext() {
  const image = (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) });
  const gradient = () => ({ addColorStop() {} });
  let pixels;
  const text = [];
  return {
    text, createImageData: image,
    getImageData: (_x, _y, w, h) => pixels ? { width: w, height: h, data: pixels.data.slice() } : image(w, h),
    putImageData(value) { pixels = { width: value.width, height: value.height, data: value.data.slice() }; },
    fillRect() {}, strokeRect() {}, fillText(value) { text.push(value); }, beginPath() {},
    moveTo() {}, lineTo() {}, bezierCurveTo() {}, arc() {}, closePath() {}, fill() {},
    stroke() {}, save() {}, restore() {}, translate() {}, rotate() {},
    createLinearGradient: gradient, createRadialGradient: gradient
  };
}

const context = {
  window: {}, document: { createElement: () => {
    const drawing = drawingContext();
    return { width: 0, height: 0, getContext: () => drawing };
  } },
  WeakMap, Map, Set, Math, Float32Array, Uint8ClampedArray, Object, Array
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/visuals.js'), 'utf8'), context);
const V = context.window.HollowVisuals;

function meshCount(root) {
  let count = 0;
  root.traverse(o => { if (o.isMesh) count++; });
  return count;
}

function triangleCount(root) {
  let count = 0;
  root.traverse(o => { if (o.isMesh) count += (o.geometry.index?.count || o.geometry.attributes.position.count) / 3; });
  return count;
}

function assertFiniteGeometry(root) {
  root.traverse(o => {
    if (!o.isMesh) return;
    const geometry = o.geometry;
    assert.ok(geometry.isBufferGeometry);
    for (const [key, attribute] of Object.entries(geometry.attributes)) {
      for (const value of attribute.array) assert.ok(Number.isFinite(value), `${o.name || root.name} ${key} contains a non-finite component`);
      if (key === 'color' || key === 'normal') assert.equal(attribute.count, geometry.attributes.position.count);
    }
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    assert.ok(Number.isFinite(geometry.boundingSphere.radius));
  });
}

test('four articulated creatures preserve the game animation contract at bounded draw counts', () => {
  const counts = { warden: 24, stalker: 14, crawler: 11, shrieker: 15 };
  for (const [kind, max] of Object.entries(counts)) {
    const g = V.makeMonster(THREE, kind), u = g.userData;
    assert.equal(u.kind, kind);
    for (const name of ['legL', 'legR', 'armL', 'armR', 'neck', 'head']) assert.ok(u[name].isGroup, `${kind}.${name}`);
    assert.equal(u.limbs.length, 4);
    assert.ok(u.eyeMat.isMaterial);
    assert.equal(typeof u.glow.intensity, 'number');
    assert.equal(u.phase, 0);
    let lights = 0; g.traverse(o => { if (o.isLight) lights++; });
    assert.equal(lights, 0, 'creatures must not each add a light pass');
    assert.ok(meshCount(g) <= max, `${kind} exceeded its draw-call budget`);
    assert.ok(triangleCount(g) <= 45000, `${kind} exceeded its triangle budget`);
    const rule = Systems.MONSTERS[kind];
    assert.deepEqual([u.height, u.bodyRadius, u.headHeight], [rule.height, rule.radius, rule.head]);
    assert.equal(u.stride, kind === 'crawler' ? .2 : kind === 'warden' ? .27 : .44);
    assert.equal(u.knees.length, 2);
    assert.equal(u.elbows.length, 2);
    assert.equal(u.neck.position.y, rule.head, 'head pivot must agree with gameplay hit height');
    for (const limb of u.limbs) assert.equal(limb.parent, g);
    for (const joint of [...u.knees, ...u.elbows]) assert.ok(u.limbs.includes(joint.parent));
    const bounds = new THREE.Box3().setFromObject(g);
    assert.ok(bounds.max.y <= u.height + .035, `${kind} visual mesh exceeds declared hitbox height`);
    assert.ok(bounds.max.y >= u.height - .12, `${kind} visual mesh does not fill its declared height`);
    assert.ok(bounds.min.y >= -.035 && bounds.min.y < .09, `${kind} feet must rest near the floor`);
    const headBounds = new THREE.Box3().setFromObject(u.head);
    assert.ok(headBounds.min.y < rule.head && headBounds.max.y > rule.head, `${kind} head misses its hit height`);
    assertFiniteGeometry(g); V.disposeGroup(g);
  }
});

const GUNS = Systems.WEAPONS.map(w => w.id);

test('the Gravekeeper towers on the shared joint contract and owns its one lit lantern', () => {
  const g = V.makeMonster(THREE, 'gravekeeper'), sibling = V.makeMonster(THREE, 'gravekeeper'), u = g.userData;
  try {
    assert.equal(u.kind, 'gravekeeper');
    // Boss gameplay dimensions: 3.6 m tall, head hit height 3.05 m, 0.8 m body radius.
    assert.deepEqual([u.height, u.bodyRadius, u.headHeight], [3.6, .8, 3.05]);
    for (const key of ['legL', 'legR', 'armL', 'armR', 'neck', 'head', 'jaw', 'restPose', 'eyeMat', 'eyeColor', 'glow', 'limbs', 'knees', 'elbows',
      'phase', 'twitch', 'twitchT', 'speed', 'chasing', 'height', 'bodyRadius', 'headHeight', 'stride', 'resources']) assert.ok(key in u, key);
    for (const name of ['legL', 'legR', 'armL', 'armR', 'neck', 'head', 'jaw']) assert.ok(u[name].isGroup, name);
    assert.equal(u.head.parent, u.neck, 'the head is its own joint under the neck');
    assert.equal(u.jaw.parent, u.head);
    assert.equal(u.neck.position.y, u.headHeight, 'head pivot must agree with gameplay hit height');
    // (Element-wise: arrays built inside the visuals.js sandbox have another realm's prototype.)
    assert.ok([u.legL, u.legR, u.armL, u.armR].every((limb, i) => u.limbs[i] === limb) && u.limbs.length === 4);
    for (const limb of u.limbs) assert.equal(limb.parent, g);
    assert.equal(u.knees.length, 2); assert.equal(u.elbows.length, 2);
    for (const joint of [...u.knees, ...u.elbows]) assert.ok(u.limbs.includes(joint.parent));
    let lights = 0; g.traverse(o => { if (o.isLight) lights++; });
    assert.equal(lights, 0, 'the lantern glows by emission, not a light pass');
    assert.ok(meshCount(g) <= 16, `gravekeeper draws ${meshCount(g)}`);
    assert.ok(triangleCount(g) <= 45000);
    const bounds = new THREE.Box3().setFromObject(g);
    assert.ok(bounds.max.y <= u.height + .035 && bounds.max.y >= u.height - .12, `gravekeeper stands ${bounds.max.y.toFixed(3)} m`);
    assert.ok(bounds.min.y >= -.035 && bounds.min.y < .09, 'feet must rest near the floor');
    const headBounds = new THREE.Box3().setFromObject(u.head);
    assert.ok(headBounds.min.y < u.headHeight && headBounds.max.y > u.headHeight, 'head misses its hit height');
    // One owned eye and one owned lantern per clone: death writes and disposal never reach a sibling.
    const unique = u.resources.uniqueMaterials;
    assert.ok(unique.length === 2 && unique[0] === u.eyeMat && unique[1] === u.lanternMat, 'eye and lantern are the clone-owned materials');
    assert.notEqual(u.eyeMat, sibling.userData.eyeMat);
    assert.notEqual(u.lanternMat, sibling.userData.lanternMat);
    assert.ok(u.lanternMat.emissiveIntensity > 0 && u.lanternMat.emissive.getHex() !== 0);
    assert.equal(u.eyeMat.emissive.getHex(), 0);
    let eyes = 0, lanterns = 0;
    g.traverse(o => {
      if (!o.isMesh) return;
      assert.equal(o.material.metalness, 0);
      if (o.material === u.lanternMat) lanterns++;
      else if (o.material === u.eyeMat) { eyes++; assert.equal(o.parent, u.head); }
      else {
        assert.equal(o.material.emissive.getHex(), 0, 'nothing but the lantern glows');
        assert.ok(o.geometry.attributes.color, 'batched vertex tints');
      }
    });
    assert.deepEqual([eyes, lanterns], [1, 1]);
    sibling.userData.lanternMat.emissiveIntensity = 0;
    assert.ok(u.lanternMat.emissiveIntensity > 0, 'dousing one lantern leaves the other lit');
    // The jaw moves on its own and the mouth opens into shadow well behind the face.
    const closed = new THREE.Box3().setFromObject(u.jaw);
    u.jaw.rotation.x += .3;
    assert.ok(!closed.equals(new THREE.Box3().setFromObject(u.jaw)), 'jaw must move independently');
    u.jaw.rotation.x -= .3;
    g.updateMatrixWorld(true);
    const origin = new THREE.Vector3(0, -.16, 1).applyMatrix4(u.head.matrixWorld);
    const direction = new THREE.Vector3(0, 0, -1).transformDirection(u.head.matrixWorld);
    const hit = new THREE.Raycaster(origin, direction).intersectObject(u.head, true)[0];
    const color = hit.object.geometry.attributes.color, vertex = hit.face.a;
    assert.ok(color.getX(vertex) < .01 && color.getY(vertex) < .01 && color.getZ(vertex) < .01, 'mouth must open into shadow');
    const slit = u.head.children.find(mesh => mesh.material === u.eyeMat);
    assert.ok(u.head.worldToLocal(hit.point.clone()).z < slit.position.z - .015, 'mouth needs real depth');
    assertFiniteGeometry(g);
  } finally {
    V.disposeGroup(g); V.disposeGroup(sibling);
  }
});

test('weapon models have independent moving magazines, bolts, and correctly oriented muzzles', () => {
  const muzzle = {};
  for (const kind of GUNS) for (const world of [false, true]) {
    const g = V.makeWeapon(THREE, kind, world), u = g.userData;
    assert.equal(u.kind, kind);
    assert.ok(u.magazine.isGroup && u.magazine.parent);
    assert.ok(u.bolt.isGroup && u.bolt.parent);
    assert.ok(u.muzzleFlash.isMesh && !u.muzzleFlash.visible);
    assert.ok(u.muzzlePosition.z < 0);
    assert.ok(u.muzzleFlash.position.equals(u.muzzlePosition));
    assert.ok(meshCount(g) <= 15, kind + ' meshes ' + meshCount(g));
    assert.ok(triangleCount(g) <= 9000, kind + ' triangles ' + triangleCount(g));
    if (world) {
      assert.ok(u.grips.right.isVector3);
      // The muzzle is the front of the gun: nothing pokes out past it.
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g);
      assert.ok(box.min.z > u.muzzlePosition.z - 0.02 && box.min.z < u.muzzlePosition.z + 0.002, kind + ' muzzle ' + box.min.z);
    } else {
      assert.equal(typeof u.pose === 'function', ['magnum', 'marksman', 'lmg', 'crossbow', 'coach', 'flare', 'auto', 'minigun', 'barrett', 'launcher', 'rpg', 'flamer'].includes(kind), kind + ' pose');
      muzzle[kind] = -u.muzzlePosition.z;
    }
    assertFiniteGeometry(g); V.disposeGroup(g);
  }
  assert.ok(muzzle.shotgun > muzzle.rifle && muzzle.rifle > muzzle.pistol);
  assert.ok(muzzle.marksman > muzzle.shotgun && muzzle.lmg > muzzle.rifle);
  assert.ok(muzzle.smg > muzzle.magnum && muzzle.magnum < muzzle.rifle);
  const fallback = V.makeWeapon(THREE, 'blunderbuss');
  assert.equal(fallback.userData.kind, 'rifle');
  V.disposeGroup(fallback);
});

test('the revolver turns a chamber per shot and swings out, the M24 works its bolt after the shot, the M249 lifts its cover', () => {
  const magnum = V.makeWeapon(THREE, 'magnum').userData;
  magnum.pose(-1, 0, 9);
  const rest = magnum.cylinder.rotation.z;
  magnum.pose(-1, 1, 0); magnum.pose(-1, 0, 0.2);
  assert.ok(Math.abs(magnum.cylinder.rotation.z - rest - Math.PI / 3) < 1e-6);
  assert.equal(magnum.magazine.rotation.z, 0);
  magnum.pose(0.4, 0, 9);
  assert.ok(magnum.magazine.rotation.z > 1);
  magnum.pose(0.99, 0, 9);
  assert.ok(magnum.magazine.rotation.z < 1e-6);

  const marksman = V.makeWeapon(THREE, 'marksman').userData;
  const bolt = since => { marksman.pose(-1, 0, since); return [marksman.bolt.rotation.z, marksman.bolt.position.z]; };
  assert.ok(bolt(0.1).every(v => Math.abs(v) < 1e-9));
  const [lift, back] = bolt(0.56);
  assert.ok(lift > 1 && back > 0.08);
  assert.ok(bolt(0.9).every(v => Math.abs(v) < 1e-9));
  marksman.pose(0.5, 0, 9);
  assert.ok(marksman.bolt.rotation.z > 1 && marksman.bolt.position.z > 0.08);

  const lmg = V.makeWeapon(THREE, 'lmg').userData;
  lmg.pose(-1, 0, 9);
  assert.ok(lmg.cover.rotation.x === 0 && lmg.magazine.visible);
  lmg.pose(0.4, 0, 9);
  assert.ok(lmg.cover.rotation.x < -1 && !lmg.magazine.visible);
  lmg.pose(0.9, 0, 9);
  assert.ok(lmg.magazine.visible && lmg.cover.rotation.x === 0);
});

test('the co-op survivor keeps both hands on each weapon and its feet on the floor in every pose', () => {
  const s = V.makeSurvivor(THREE), u = s.userData;
  // The partner's weapon index is RULES.WEAPONS's.
  assert.deepEqual(Array.from(u.weapons, w => w.userData.kind), GUNS);
  assert.ok(u.weapons.every(w => w.userData.world));
  for (const [i, gun] of u.weapons.entries()) {
    u.setWeapon(i);
    assert.deepEqual(Array.from(u.weapons, w => w.visible), GUNS.map((_, j) => j === i));
    assert.ok(gun.userData.grips.right.isVector3);
    for (const crouch of [false, true]) for (const pitch of [-1, 0, 1]) for (const aim of [false, true]) for (const v of [0, 1.6, 5]) {
      for (let f = 0; f < 30; f++) u.animate({ vx: 0, vz: -v, yaw: 0, pitch, crouch, run: v > 2, aim }, 1 / 60);
      s.updateMatrixWorld(true);
      const inv = new THREE.Matrix4().copy(s.matrixWorld).invert();
      const grip = p => p.clone().applyMatrix4(gun.matrixWorld).applyMatrix4(inv);
      const g = gun.userData.grips;
      assert.ok(u.arms[1].wrist.distanceTo(grip(g.right)) < 0.03);
      assert.ok(u.arms[0].wrist.distanceTo(grip(g.left || g.right)) < 0.03);
      for (const leg of u.legs) assert.ok(leg.ankle.y >= 0.084 && leg.ankle.y < 0.25);
    }
  }
  u.fire();
  assert.ok(u.weapons[GUNS.length - 1].userData.muzzleFlash.visible);
  for (let f = 0; f < 10; f++) u.animate({}, 1 / 60);
  assert.ok(!u.weapons[GUNS.length - 1].userData.muzzleFlash.visible);
  u.flinch(1); u.animate({}, 1 / 60);
  assertFiniteGeometry(s);
  V.disposeGroup(s);
});

test('procedural surface enhancement preserves the world transition node graph, albedo and its tiling', async () => {
  const { MeshStandardNodeMaterial } = await import('three/webgpu');
  const TSL = await import('three/tsl');
  const albedo = new THREE.Texture(), material = new MeshStandardNodeMaterial({ map: albedo });
  albedo.repeat.set(7, 3);
  const colorNode = TSL.texture(albedo), emissiveNode = TSL.vec3(1, 0.32, 0.06).mul(TSL.uniform(0));
  material.colorNode = colorNode; material.emissiveNode = emissiveNode;
  const output = V.enhanceMaterial(THREE, material, { kind: 'wall' });
  assert.equal(output, material);
  assert.equal(material.map, albedo);
  assert.equal(material.colorNode, colorNode);
  assert.equal(material.emissiveNode, emissiveNode);
  assert.ok(material.normalMap.isTexture && material.roughnessMap.isTexture);
  assert.ok(material.normalScale.x > 0 && material.normalScale.x < 1);
  // Surface detail tiles with the albedo (as r128's shared uvTransform did) without altering the cached maps.
  const plain = V.enhanceMaterial(THREE, new THREE.MeshStandardMaterial(), { kind: 'wall' });
  for (const [map, cached] of [[material.normalMap, plain.normalMap], [material.roughnessMap, plain.roughnessMap]]) {
    assert.deepEqual(map.repeat.toArray(), [7, 3]);
    assert.deepEqual(cached.repeat.toArray(), [1, 1]);
    assert.equal(map.image, cached.image);
    assert.equal(map.colorSpace, cached.colorSpace);
    assert.equal(cached.userData.hollowShared, true);
    assert.ok(material.userData.hollowOwnedMaps.includes(map));
  }
  material.dispose(); plain.dispose(); albedo.dispose();
});

test('rooms batch static geometry and keep both central navigation axes clear', () => {
  for (const type of ['infirmary', 'archive', 'generator', 'armory', 'security', 'lounge', 'maintenance', 'morgue']) {
    for (const width of [9, 15]) {
      const room = V.decorateRoom(THREE, { width, depth: 9, type });
      assert.ok(meshCount(room) <= 12, `${type} exceeded the room draw-call budget: ${meshCount(room)}`);
      assert.ok(triangleCount(room) <= 60000, `${type} exceeded its triangle budget`);
      assert.ok(room.userData.colliders.length >= 2);
      for (const c of room.userData.colliders) {
        for (const field of ['x', 'z', 'w', 'd', 'h']) assert.ok(Number.isFinite(c[field]));
        assert.ok(c.w > 0 && c.d > 0 && c.h > 0);
        assert.ok(Math.abs(c.x) - c.w / 2 > 0.65, `${type} blocks the north/south center path`);
        assert.ok(Math.abs(c.z) - c.d / 2 > 0.65, `${type} blocks the east/west center path`);
      }
      assertFiniteGeometry(room); V.disposeGroup(room);
    }
  }
});

test('disposing one asset cannot destroy another asset’s cached resources', () => {
  const first = V.makeMonster(THREE, 'stalker'), second = V.makeMonster(THREE, 'stalker');
  const shared = new Set(); second.traverse(o => { if (o.material?.userData.hollowShared) shared.add(o.material); });
  let sharedDisposals = 0, ownDisposals = 0;
  shared.forEach(m => m.addEventListener('dispose', () => sharedDisposals++));
  first.userData.eyeMat.addEventListener('dispose', () => ownDisposals++);
  V.disposeGroup(first);
  assert.equal(ownDisposals, 1);
  assert.equal(sharedDisposals, 0);
  assertFiniteGeometry(second); V.disposeGroup(second);
  assert.equal(sharedDisposals, 0);
});

test('Blackwater patients have dry recessed eyes and dressed articulated limbs without emission', () => {
  for (const kind of ['warden', 'stalker', 'crawler', 'shrieker']) {
    const g = V.makeMonster(THREE, kind), u = g.userData;
    assert.equal(u.direction, 'Blackwater Ward');
    assert.ok(u.eyeMat.isMeshStandardMaterial);
    assert.equal(u.eyeMat.emissive.getHex(), 0);
    assert.equal(u.eyeMat.toneMapped, true);
    const hsl = u.eyeMat.color.getHSL({});
    assert.ok(hsl.s < .18 && hsl.l < .06, `${kind} eyes should be nearly lost in shadow, not arcade lights`);
    assert.ok(u.eyeMat.roughness >= .8, 'no glossy doll-eye catchlights');
    let eyes = 0;
    g.traverse(o => {
      if (!o.isMesh) return;
      assert.ok(o.material.isMeshStandardMaterial, `${kind} must respond to scene lighting`);
      assert.equal(o.material.metalness, 0, 'patients must not wear fantasy metal armor');
      assert.equal(o.material.emissive.getHex(), 0);
      if (o.material === u.eyeMat) {
        eyes++;
        assert.equal(o.parent, u.head, 'no glowing throat or other luminous anatomy');
        const bounds = new THREE.Box3().setFromObject(o), size = bounds.getSize(new THREE.Vector3());
        assert.ok(size.x < .03 && size.y < .025 && size.z < .025, 'restrained inset eye slit');
        const face = new THREE.Box3();
        for (const mesh of u.head.children) {
          if (!mesh.isMesh || mesh.material === u.eyeMat) continue;
          mesh.geometry.computeBoundingBox();
          face.union(mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrix));
        }
        o.geometry.computeBoundingBox();
        const localEye = o.geometry.boundingBox.clone().applyMatrix4(o.matrix);
        assert.ok(localEye.max.z < face.max.z - .035, 'eye must be behind the facial ridges');
      } else {
        assert.ok(o.geometry.attributes.color, 'skin, clothing, and wraps retain batched vertex tints');
      }
    });
    assert.equal(eyes, 1, 'the obscured sockets share at most one tiny eye draw');
    for (const limb of u.limbs) {
      const before = new THREE.Box3().setFromObject(limb);
      limb.rotation.x = -0.6;
      const after = new THREE.Box3().setFromObject(limb);
      assert.ok(!before.equals(after), 'clothing and limb meshes must follow their animation joint');
    }
    u.eyeMat.color.set(0x120000);
    u.eyeMat.color.setHex(u.eyeColor);
    assert.equal(u.eyeMat.color.getHex(), u.eyeColor, 'game death/respawn color contract');
    V.disposeGroup(g);
  }
});

test('creature rest poses are immutable additive baselines and upright jaws stay articulated', () => {
  for (const kind of ['warden', 'stalker', 'crawler', 'shrieker', 'gravekeeper']) {
    const g = V.makeMonster(THREE, kind), u = g.userData;
    assert.ok(Object.isFrozen(u.restPose));
    const parts = [...u.limbs, ...u.knees, ...u.elbows, u.neck, u.head, ...(u.jaw ? [u.jaw] : [])];
    for (const part of parts) {
      const rest = u.restPose[part.name];
      assert.ok(Object.isFrozen(rest), `${kind}.${part.name} needs a stable rest pose`);
      for (const axis of ['x', 'y', 'z']) {
        assert.equal(rest[axis], part.rotation[axis]);
        assert.ok(Number.isFinite(rest[axis]));
      }
      part.rotation.x += .31;
      assert.ok(Math.abs(part.rotation.x - rest.x - .31) < 1e-12, 'animation deltas must not mutate the baseline');
      part.rotation.set(rest.x, rest.y, rest.z);
    }
    if (kind === 'crawler') assert.equal(u.jaw, null, 'crawler spends its draw budget on four distal joints');
    else {
      assert.ok(u.jaw.isGroup && u.jaw.parent === u.head);
      const before = new THREE.Box3().setFromObject(u.jaw);
      u.jaw.rotation.x += .28;
      const after = new THREE.Box3().setFromObject(u.jaw);
      assert.ok(!before.equals(after), `${kind} jaw must move independently`);
      assert.equal(u.head.rotation.z, u.restPose.head.z);
    }
    // Legacy animation writes cannot straighten the child head or unbend the
    // authored limb endpoints. New animation can add deltas to the saved Eulers.
    const baseline = JSON.stringify(u.restPose);
    for (const limb of u.limbs) limb.rotation.set(-.3, 0, .1);
    for (const distal of [...u.knees, ...u.elbows]) distal.rotation.x = .2;
    u.neck.rotation.set(.15, 0, 0);
    assert.equal(u.head.rotation.z, u.restPose.head.z);
    assert.ok(Math.abs(u.head.rotation.z) >= .12, `${kind} face should remain canted`);
    assert.equal(JSON.stringify(u.restPose), baseline);
    assertFiniteGeometry(g); V.disposeGroup(g);
  }
});

test('creature silhouettes have distinct broken proportions and actual recessed mouths', () => {
  const models = Object.fromEntries(['warden', 'stalker', 'crawler', 'shrieker'].map(kind => [kind, V.makeMonster(THREE, kind)]));
  const size = group => new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
  const body = group => {
    const bounds = new THREE.Box3();
    for (const child of group.children) if (child.isMesh) bounds.union(new THREE.Box3().setFromObject(child));
    return bounds;
  };
  try {
    const w = models.warden.userData, s = models.stalker.userData, c = models.crawler.userData, sh = models.shrieker.userData;
    assert.ok(body(models.warden).max.y > w.headHeight + .3, 'Warden hunch must loom above the face pivot');
    assert.ok(body(models.warden).getSize(new THREE.Vector3()).x > body(models.stalker).getSize(new THREE.Vector3()).x * 1.6, 'Warden needs oppressive shoulder bulk');
    assert.ok(size(s.armL).y > size(s.armR).y * 1.25, 'stalker arms must be substantially mismatched, not mirrored');
    assert.ok(size(s.armL).y > s.height * .70, 'stalker hand must hang unnaturally far below the shoulder');
    assert.ok(Math.abs(s.head.rotation.z) > .30, 'stalker needs a severely canted cranial vault');
    const crawlerSize = size(models.crawler);
    assert.ok(crawlerSize.x > c.height * 1.5 && crawlerSize.z > c.height * 1.8, 'crawler must read as low and spiderlike');
    for (const distal of [...c.knees, ...c.elbows]) {
      assert.ok(distal.position.y > 0, 'crawler joints must fold above their roots, not hang like a standing doll');
      assert.ok(new THREE.Box3().setFromObject(distal).min.y < .13, 'each splayed limb must reach the floor');
    }
    assert.ok(size(sh.jaw).y > .65 && size(sh.jaw).y > size(w.jaw).y * 1.4, 'shrieker needs a split jaw extending down the throat');
    for (const [kind, g] of Object.entries(models)) {
      const u = g.userData;
      assert.notEqual(u.armL.position.y, u.armR.position.y, `${kind} shoulders must not be mirror copies`);
      g.updateMatrixWorld(true);
      const mouthY = { warden: -.11, stalker: -.17, crawler: -.075, shrieker: -.31 }[kind];
      const origin = new THREE.Vector3(0, mouthY, 1).applyMatrix4(u.head.matrixWorld);
      const direction = new THREE.Vector3(0, 0, -1).transformDirection(u.head.matrixWorld);
      const hit = new THREE.Raycaster(origin, direction).intersectObject(u.head, true)[0];
      assert.ok(hit?.face, `${kind} mouth must have an interior`);
      const color = hit.object.geometry.attributes.color, vertex = hit.face.a;
      assert.ok(color && color.getX(vertex) < .01 && color.getY(vertex) < .01 && color.getZ(vertex) < .01, `${kind} mouth must open into shadow, not solid skin`);
      const slit = u.head.children.find(mesh => mesh.material === u.eyeMat);
      assert.ok(u.head.worldToLocal(hit.point.clone()).z < slit.position.z - .015, `${kind} mouth needs real depth behind its facial rim`);
    }
  } finally {
    for (const g of Object.values(models)) V.disposeGroup(g);
  }
});

test('faceted creature primitives stay cached across rebuilds without spherical doll anatomy', () => {
  const allocated = [], tracked = { ...THREE };
  for (const name of ['BufferGeometry', 'BoxGeometry', 'CylinderGeometry', 'PlaneGeometry', 'SphereGeometry', 'LatheGeometry']) {
    tracked[name] = class extends THREE[name] {
      constructor(...args) { super(...args); allocated.push({ name, geometry: this }); }
    };
  }
  const shared = new Set(), owned = new Set(), disposals = new Map();
  const rebuild = () => {
    for (const kind of ['warden', 'stalker', 'crawler', 'shrieker', 'gravekeeper']) {
      const first = V.makeMonster(tracked, kind), second = V.makeMonster(tracked, kind);
      assert.notEqual(first.userData.eyeMat, second.userData.eyeMat);
      assert.equal(first.userData.resources.uniqueMaterials[0], first.userData.eyeMat);
      first.traverse(o => {
        if (!o.isMesh) return;
        for (const resource of [o.geometry, o.material, o.material.map, o.material.normalMap, o.material.roughnessMap]) {
          if (!resource || shared.has(resource) || owned.has(resource)) continue;
          (resource.userData.hollowShared ? shared : owned).add(resource);
          resource.addEventListener('dispose', () => disposals.set(resource, (disposals.get(resource) || 0) + 1));
        }
      });
      V.disposeGroup(first); V.disposeGroup(first);
      assertFiniteGeometry(second); V.disposeGroup(second);
    }
  };
  rebuild();
  const cached = allocated.filter(item => item.geometry.userData.hollowShared).map(item => item.geometry);
  assert.ok(cached.length > 0 && cached.length <= 12, 'unit hulls, tapers and rags need a small finite geometry cache');
  rebuild();
  assert.deepEqual(allocated.filter(item => item.geometry.userData.hollowShared).map(item => item.geometry), cached, 'rebuilding creatures must not grow primitive caches');
  assert.equal(allocated.filter(item => item.name === 'SphereGeometry' || item.name === 'LatheGeometry').length, 0, 'anatomy must use cut, off-centre facets instead of round doll volumes');
  assert.ok(owned.size > 0);
  for (const resource of owned) assert.equal(disposals.get(resource), 1, 'each owned batch/eye must be disposed exactly once');
  for (const resource of shared) assert.equal(disposals.get(resource), undefined, 'one creature must never dispose a shared material or texture');
  for (const geometry of cached) assert.ok(geometry.attributes.position.count < 300, 'cached primitive topology stays bounded');
});

function assertClearGeometry(room) {
  room.updateMatrixWorld(true);
  const point = new THREE.Vector3();
  room.traverse(o => {
    if (!o.isMesh) return;
    const positions = o.geometry.attributes.position, index = o.geometry.index;
    const count = index ? index.count : positions.count;
    // Check triangle extents, not only collider metadata or individual vertices:
    // a wide panel can cross a doorway even when its corners miss the center.
    for (let i = 0; i < count; i += 3) {
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity, minY = Infinity;
      for (let j = 0; j < 3; j++) {
        point.fromBufferAttribute(positions, index ? index.getX(i + j) : i + j).applyMatrix4(o.matrixWorld);
        minX = Math.min(minX, point.x); maxX = Math.max(maxX, point.x);
        minZ = Math.min(minZ, point.z); maxZ = Math.max(maxZ, point.z); minY = Math.min(minY, point.y);
        assert.ok(Math.abs(point.x) <= room.userData.width / 2 + 0.01, `${room.name} exceeds room width`);
        assert.ok(Math.abs(point.z) <= room.userData.depth / 2 + 0.01, `${room.name} exceeds room depth`);
        assert.ok(point.y >= -0.01 && point.y <= room.userData.height + 0.01, `${room.name} exceeds floor/ceiling`);
      }
      if (minY >= 2.15) continue; // Architectural overhead services, not walking obstacles.
      assert.ok(maxX < -0.65 || minX > 0.65, `${room.name} triangle crosses north/south axis`);
      assert.ok(maxZ < -0.65 || minZ > 0.65, `${room.name} triangle crosses east/west axis`);
    }
  });
}

test('clinical dressing tells the ward story and actual geometry leaves navigation axes open', () => {
  for (const type of ['infirmary', 'archive', 'generator', 'armory', 'security', 'lounge', 'maintenance', 'morgue']) {
    for (const [width, depth] of [[7, 7], [9, 9], [15, 12]]) {
      const room = V.decorateRoom(THREE, { width, depth, type });
      assert.equal(room.userData.direction, 'Blackwater Ward');
      const dressing = room.userData.dressing;
      for (const kind of ['water damage', 'discarded evidence', 'unclaimed belongings']) {
        assert.ok(dressing.some(item => item.kind === kind), `${type} lacks ${kind}`);
      }
      if (type === 'infirmary') {
        for (const kind of ['stained mattress', 'body-shaped shroud', 'privacy curtain']) {
          const item = dressing.find(item => item.kind === kind);
          assert.ok(item, `infirmary lacks ${kind}`);
          assert.ok(item.bounds.max[0] < -0.65 && item.bounds.max[2] < -0.65);
        }
        const bed = room.userData.colliders.find(c => c.w < 1.3 && c.d > 1.8 && c.h > .5 && c.h < 1.1);
                if (depth >= 8) assert.ok(bed, 'an uncovered bed must remain a vaultable obstacle');
                assert.ok(room.userData.colliders.some(c => c.w < .5 && c.h > 1.9), 'IV poles have separate narrow colliders');
                const curtain = dressing.find(item => item.kind === 'privacy curtain');
        assert.ok(curtain.bounds.max[1] > 2.4 && curtain.bounds.min[1] > 0.4);
      }
      assertClearGeometry(room);
      assert.ok(meshCount(room) <= 12);
      assert.ok(triangleCount(room) <= 60000);
      let lights = 0; room.traverse(o => { if (o.isLight) lights++; });
      assert.equal(lights, 0);
      V.disposeGroup(room);
    }
  }
});

test('room aliases and constrained or invalid dimensions remain bounded and finite', () => {
  for (const type of ['medical', 'power', 'storage', 'control', 'shelter', 'safe', 'unknown']) {
    const room = V.decorateRoom(THREE, { width: 9, depth: 9, type });
    assert.ok(room.userData.colliders.length >= 2);
    assertClearGeometry(room); assertFiniteGeometry(room); V.disposeGroup(room);
  }
  for (const options of [
    { width: 3, depth: 3, height: 2.6 }, { width: 4, depth: 9 },
    { width: 9, depth: 4 }, { width: -20, depth: 0, height: -1 },
    { width: Infinity, depth: NaN, height: Infinity }, { width: 1000, depth: 1000 },
    { width: '9', depth: null, height: '3.2' }
  ]) {
    const room = V.decorateRoom(THREE, { ...options, type: 'medical' });
    assert.ok(room.userData.width <= 40 && room.userData.depth <= 40);
    assert.ok(meshCount(room) <= 12);
    assert.ok(triangleCount(room) <= 60000);
    assertClearGeometry(room); assertFiniteGeometry(room); V.disposeGroup(room);
  }
});

function pixels(map) {
  return map.image.getContext('2d').getImageData(0, 0, map.image.width, map.image.height).data;
}

test('procedural PBR pixels vary deterministically with cached linear normal/roughness maps', () => {
  assert.equal(THREE.REVISION, '187');
  for (const kind of ['wall', 'floor', 'metal', 'skin', 'fabric', 'concrete', 'wood']) {
    const first = V.enhanceMaterial(THREE, new THREE.MeshStandardMaterial(), { kind });
    const second = V.enhanceMaterial(THREE, new THREE.MeshStandardMaterial(), { kind });
    assert.equal(first.normalMap, second.normalMap);
    assert.equal(first.roughnessMap, second.roughnessMap);
    for (const map of [first.normalMap, first.roughnessMap]) {
      assert.equal(map.colorSpace, THREE.NoColorSpace);
      assert.equal(map.wrapS, THREE.RepeatWrapping);
      assert.equal(map.wrapT, THREE.RepeatWrapping);
      assert.equal(map.userData.hollowShared, true);
      assert.equal(map.image.width, 256);
    }
    const normal = pixels(first.normalMap), roughness = pixels(first.roughnessMap);
    const roughValues = new Set();
    for (let i = 0; i < normal.length; i += 4) {
      const len = Math.hypot(normal[i] / 255 * 2 - 1, normal[i + 1] / 255 * 2 - 1, normal[i + 2] / 255 * 2 - 1);
      assert.ok(Math.abs(len - 1) < 0.015);
      assert.equal(normal[i + 3], 255); assert.equal(roughness[i + 3], 255);
      roughValues.add(roughness[i]);
    }
    assert.ok(roughValues.size > 12, `${kind} has flat roughness`);
    // A fresh module cache with the same Three constructor must generate identical pixels.
    const fresh = { ...context, window: {} };
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/visuals.js'), 'utf8'), fresh);
    const regenerated = fresh.window.HollowVisuals.enhanceMaterial(THREE, new THREE.MeshStandardMaterial(), { kind });
    assert.deepEqual(pixels(regenerated.normalMap), normal);
    assert.deepEqual(pixels(regenerated.roughnessMap), roughness);
    first.dispose(); second.dispose(); regenerated.dispose();
  }
});

function canvasPixels(c) {
  return c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
}

// Mean absolute RGB step between two pixel columns (or rows) of a square canvas.
function edgeStep(data, n, a, b, rows) {
  let sum = 0;
  for (let k = 0; k < n; k++) {
    const p = (rows ? a * n + k : k * n + a) * 4, q = (rows ? b * n + k : k * n + b) * 4;
    sum += Math.abs(data[p] - data[q]) + Math.abs(data[p + 1] - data[q + 1]) + Math.abs(data[p + 2] - data[q + 2]);
  }
  return sum / n;
}

test('ward surfaces are coherent, tileable, deterministic PBR sets sized by the quality tier', () => {
  assert.deepEqual({ ...V.configure({ quality: 'nonsense' }) }, { quality: 'low' });
  assert.throws(() => V.surface('ward-nothing'));
  const fresh = { ...context, window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/visuals.js'), 'utf8'), fresh);
  const n = 128;
  for (const kind of ['ward-wall', 'ward-floor', 'ward-ceiling']) {
    const set = V.surface(kind, { size: n });
    assert.equal(V.surface(kind, { size: n }), set, `${kind} is cached`);
    assert.equal(set.size, n);
    const albedo = canvasPixels(set.albedo), normal = canvasPixels(set.normal), roughness = canvasPixels(set.roughness);
    const roughValues = new Set();
    let tilted = 0, minRough = 255, maxRough = 0;
    for (let i = 0; i < normal.length; i += 4) {
      const x = normal[i] / 255 * 2 - 1, y = normal[i + 1] / 255 * 2 - 1, z = normal[i + 2] / 255 * 2 - 1;
      assert.ok(Math.abs(Math.hypot(x, y, z) - 1) < 0.02, `${kind} normal is not unit length`);
      assert.ok(z > 0, `${kind} normal points into the surface`);
      if (Math.hypot(x, y) > 0.03) tilted++;
      assert.equal(albedo[i + 3], 255); assert.equal(normal[i + 3], 255); assert.equal(roughness[i + 3], 255);
      roughValues.add(roughness[i]); minRough = Math.min(minRough, roughness[i]); maxRough = Math.max(maxRough, roughness[i]);
    }
    assert.ok(tilted > n * n * 0.02, `${kind} has almost no relief`);
    assert.ok(roughValues.size > 24 && maxRough - minRough > 100, `${kind} roughness is flat`);
    // Maps wrap without seams: the wrap step is no larger than ordinary neighbouring steps (walls tile horizontally).
    for (const rows of kind === 'ward-wall' ? [false] : [false, true]) {
      let inner = 0;
      for (let k = 0; k < n - 1; k++) inner += edgeStep(albedo, n, k, k + 1, rows);
      assert.ok(edgeStep(albedo, n, n - 1, 0, rows) < (inner / (n - 1)) * 2.5 + 2, `${kind} shows a seam`);
    }
    const again = fresh.window.HollowVisuals.surface(kind, { size: n });
    for (const map of ['albedo', 'normal', 'roughness']) assert.deepEqual(canvasPixels(again[map]), canvasPixels(set[map]), `${kind} ${map} is not deterministic`);
  }
  // Floors carry glossy standing water beside rough grout; the wall's enamel wainscot is glossier than its matte paint.
  const floor = canvasPixels(V.surface('ward-floor', { size: n }).roughness);
  let wet = 0;
  for (let i = 0; i < floor.length; i += 4) if (floor[i] < 0.12 * 255) wet++;
  assert.ok(wet > 0 && wet < n * n * 0.35, 'standing water is missing or floods the floor');
  const wall = canvasPixels(V.surface('ward-wall', { size: n }).roughness), rowMean = y => {
    let sum = 0; for (let x = 0; x < n; x++) sum += wall[(y * n + x) * 4]; return sum / n;
  };
  assert.ok(rowMean(Math.round(n * 0.75)) + 40 < rowMean(Math.round(n * 0.25)), 'wainscot enamel is not glossier than the upper paint');
  const macro = V.surface('ward-macro', { size: 64 });
  const m = canvasPixels(macro.map);
  for (let c = 0; c < 3; c++) {
    let lo = 255, hi = 0;
    for (let i = c; i < m.length; i += 4) { lo = Math.min(lo, m[i]); hi = Math.max(hi, m[i]); }
    assert.ok(hi - lo > 200, `macro channel ${c} lacks range`);
  }
});

test('worker-painted surfaces fill page placeholders with exactly the pixels the page would paint', () => {
  const source = fs.readFileSync(path.join(__dirname, '../public/visuals.js'), 'utf8');
  const load = withDocument => {
    const sandbox = { ...context, window: {} };
    if (!withDocument) delete sandbox.document;
    vm.runInNewContext(source, sandbox);
    return { V: sandbox.window.HollowVisuals, sandbox };
  };
  // A texture worker has no DOM: maps stay raw pixels (transferable buffers).
  const worker = load(false).V, page = load(true).V, reference = load(true).V, n = 32;
  const raw = worker.surface('ward-floor', { size: n });
  for (const map of ['albedo', 'normal', 'roughness']) {
    assert.equal(raw[map].width, n); assert.equal(raw[map].height, n);
    assert.ok(raw[map].data instanceof Uint8ClampedArray && raw[map].data.length === n * n * 4);
  }
  // The page's placeholder is blank until the worker's pixels arrive, then holds what the page would have painted.
  const set = page.surface('ward-floor', { size: n, pending: true });
  assert.equal(page.surface('ward-floor', { size: n }), set, 'a placeholder is the cached surface, not painted again');
  let filled = 0;
  page.whenPainted(set, got => { assert.equal(got, set); filled++; });
  assert.equal(filled, 0);
  assert.equal(page.adoptSurface('ward-floor', raw), true);
  assert.equal(filled, 1);
  const painted = reference.surface('ward-floor', { size: n });
  for (const map of ['albedo', 'normal', 'roughness']) assert.deepEqual(canvasPixels(set[map]), canvasPixels(painted[map]), `adopted ${map} differs`);
  assert.equal(page.adoptSurface('ward-floor', raw), false, 'a painted surface is never replaced');
  page.whenPainted(set, () => filled++);
  assert.equal(filled, 2, 'a painted surface answers at once');
  // A placeholder no worker fills is painted on the page by settleSurfaces(), once.
  const ceiling = page.surface('ward-ceiling', { size: n, pending: true });
  assert.equal(page.settleSurfaces(), 1);
  assert.equal(page.settleSurfaces(), 0);
  const ceilingRef = reference.surface('ward-ceiling', { size: n });
  for (const map of ['albedo', 'normal', 'roughness']) assert.deepEqual(canvasPixels(ceiling[map]), canvasPixels(ceilingRef[map]), `settled ${map} differs`);
  // A surface adopted before anyone asks is served from the cache.
  assert.equal(page.adoptSurface('gun-wood', worker.surface('gun-wood', { size: n })), true);
  const wood = page.surface('gun-wood', { size: n });
  assert.deepEqual(canvasPixels(wood.albedo), canvasPixels(reference.surface('gun-wood', { size: n }).albedo));
  assert.equal(page.adoptSurface('ward-nothing', raw), false);
  // The plan hands every surface to exactly one worker, each group (then the rest) ahead of the next.
  const all = worker.surfacePlan('high', 1)[0];
  assert.ok(all.includes('ward-wall') && all.includes('ward-decals') && all.includes('material-skin'));
  const order = [['gun-metal', 'material-skin'], ['ward-wall', 'ward-floor']];
  const plan = worker.surfacePlan('high', 3, order);
  assert.equal(plan.length, 3);
  assert.deepEqual([...plan.flat()].sort(), [...all].sort());
  const group = kind => order.findIndex(kinds => kinds.includes(kind));
  for (const kinds of plan) {
    const ranks = [...kinds].map(kind => group(kind) < 0 ? order.length : group(kind));
    assert.deepEqual(ranks, [...ranks].sort((a, b) => a - b), 'a worker paints its groups in order');
  }
});

test('painted canvases derive matching relief and paint-driven roughness maps', () => {
  const [w, h] = [64, 32], source = context.document.createElement('canvas'), x = source.getContext('2d');
  source.width = w; source.height = h;
  const img = x.createImageData(w, h);
  for (let i = 0; i < w * h; i++) {
    const v = (i % w) >= 20 && (i % w) < 40 ? 220 : 40;
    img.data[i * 4] = v; img.data[i * 4 + 1] = v * 0.8; img.data[i * 4 + 2] = 30; img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  const maps = V.deriveMaps(source, { roughness: (r, g, b, l) => l > 0.5 ? 0.25 : 0.8 });
  const normal = canvasPixels(maps.normal), rough = canvasPixels(maps.roughness);
  assert.equal(maps.normal.width, w); assert.equal(maps.roughness.height, h);
  const at = (data, px, py) => data[(py * w + px) * 4];
  assert.equal(at(rough, 30, 5), Math.round(0.25 * 255)); assert.equal(at(rough, 5, 5), Math.round(0.8 * 255));
  // The bright band is raised: its left edge faces -x (red < 128), its right edge +x.
  assert.ok(at(normal, 20, 5) < 110 && at(normal, 39, 5) > 146);
  assert.equal(at(normal, 30, 5), 128);
});

test('ward fabrics carry colored stains and signs identify the facility below the manor', () => {
  const room = V.decorateRoom(THREE, { type: 'infirmary' }), lines = [];
  let foundFabric = false;
  room.traverse(o => {
    if (!o.isMesh || !o.material.map) return;
    lines.push(...o.material.map.image.getContext('2d').text);
    if (o.material.userData.hollowSurface !== 'fabric' || foundFabric) return;
    foundFabric = true;
    const data = pixels(o.material.map), levels = new Set();
    let stained = 0;
    for (let i = 0; i < data.length; i += 4) {
      levels.add(data[i]);
      if (data[i] - data[i + 2] > 5) stained++;
    }
    assert.ok(levels.size > 40 && stained > 1000, 'fabric should have uneven ochre/grey soiling');
    assert.equal(o.material.map.colorSpace, THREE.SRGBColorSpace);
  });
  assert.ok(foundFabric);
  assert.ok(lines.includes('BLACKWATER WARD / BELOW MANOR'));
  assert.ok(lines.includes('DISCHARGES: 00'));
  V.disposeGroup(room);
});

test('ward teardown is idempotent and preserves all cached geometries, materials, and textures', () => {
  for (const make of [() => V.makeMonster(THREE, 'shrieker'), () => V.decorateRoom(THREE, { type: 'infirmary' })]) {
    const first = make(), second = make(), shared = new Set(), owned = new Set();
    first.traverse(o => {
      if (!o.isMesh) return;
      for (const resource of [o.geometry, o.material, o.material.map, o.material.normalMap, o.material.roughnessMap]) {
        if (!resource) continue;
        (resource.userData.hollowShared ? shared : owned).add(resource);
      }
    });
    let sharedDisposals = 0;
    const disposals = new Map();
    shared.forEach(resource => resource.addEventListener('dispose', () => sharedDisposals++));
    owned.forEach(resource => resource.addEventListener('dispose', () => disposals.set(resource, (disposals.get(resource) || 0) + 1)));
    const parent = new THREE.Group(); parent.add(first);
    V.disposeGroup(first); V.disposeGroup(first);
    assert.equal(first.parent, null);
    assert.equal(sharedDisposals, 0);
    assert.ok(owned.size > 0);
    for (const resource of owned) assert.equal(disposals.get(resource), 1);
    assertFiniteGeometry(second); V.disposeGroup(second);
    assert.equal(sharedDisposals, 0);
  }
});

function wardOptions(seed = 42) {
  return { ...Systems.generateMaze(Systems.seeded(seed)), cellSize: Systems.CELL, height: 3.2, seed };
}

function wardSnapshot(group) {
  const meshes = [];
  group.traverse(o => {
    if (o.isMesh) meshes.push({
      matrix: o.matrix.toArray(), index: o.geometry.index && Array.from(o.geometry.index.array),
      attributes: Object.fromEntries(Object.entries(o.geometry.attributes).map(([k, a]) => [k, Array.from(a.array)])),
      color: o.material.color.getHex(), emissive: o.material.emissive.getHex(),
      text: o.material.map?.image.getContext('2d').text
    });
  });
  return JSON.stringify({ meshes, practicals: group.userData.practicals });
}

// Test actual triangle extents, not declared collider/placement metadata. Every
// primitive must fit a corridor cell; only flush floor/wall or overhead detail
// may occupy its volume. Boundary vertices get a small floating-point tolerance.
function assertWardClear(group, options) {
  const { grid, rooms, cellSize: s, height } = options, epsilon = 0.00002;
  const excluded = (x, z) => rooms.some(r =>
    (x >= r.x && x < r.x + r.w && z >= r.z && z < r.z + r.d) || (r.door?.x === x && r.door?.z === z));
  group.updateMatrixWorld(true);
  group.traverse(o => {
    if (!o.isMesh) return;
    const position = o.geometry.attributes.position, index = o.geometry.index;
    for (let i = 0; i < (index?.count || position.count); i += 3) {
      const bounds = new THREE.Box3();
      for (let j = 0; j < 3; j++) bounds.expandByPoint(new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(i + j) : i + j).applyMatrix4(o.matrixWorld));
      assert.ok(bounds.min.y >= -epsilon && bounds.max.y <= height + epsilon, 'detail stays between floor and ceiling');
      const x0 = Math.floor((bounds.min.x + bounds.max.x) / (2 * s));
      const z0 = Math.floor((bounds.min.z + bounds.max.z) / (2 * s));
      let safe = false;
      for (let z = z0 - 1; z <= z0 + 1; z++) for (let x = x0 - 1; x <= x0 + 1; x++) {
        if (grid[z]?.[x] !== 0 || excluded(x, z) || x === 0 || z === 0 || z === grid.length - 1 || x === grid[z].length - 1) continue;
        if (bounds.min.x < x * s - epsilon || bounds.max.x > (x + 1) * s + epsilon ||
            bounds.min.z < z * s - epsilon || bounds.max.z > (z + 1) * s + epsilon) continue;
        if (bounds.max.y <= 0.02 || bounds.min.y > 2.65) { safe = true; continue; }
        const flush = 0.08 + epsilon;
        if ((grid[z][x - 1] === 1 && bounds.max.x <= x * s + flush) ||
            (grid[z][x + 1] === 1 && bounds.min.x >= (x + 1) * s - flush) ||
            (grid[z - 1]?.[x] === 1 && bounds.max.z <= z * s + flush) ||
            (grid[z + 1]?.[x] === 1 && bounds.min.z >= (z + 1) * s - flush)) safe = true;
      }
      assert.ok(safe, `corridor obstruction or room intrusion at ${bounds.min.toArray()} / ${bounds.max.toArray()}`);
    }
  });
}

test('corridor dressing stays within thirteen material draws on structured floorplans without lights or shadows', () => {
  for (const seed of [0, 1, 42]) {
    const options = wardOptions(seed), before = JSON.stringify(options);
    const group = V.decorateWard(THREE, options);
    assert.ok(group.isGroup && group.userData.decoration);
    assert.equal(group.userData.colliders.length, 0);
    assert.equal(JSON.stringify(options), before, 'must not mutate the floorplan');
    assert.ok(meshCount(group) >= 8 && meshCount(group) <= 13);
    const materials = new Set();
    group.traverse(o => {
      assert.ok(!o.isLight);
      if (!o.isMesh) return;
      assert.ok(!Array.isArray(o.material), 'one draw per mesh');
      assert.equal(o.castShadow, false, 'no additional shadow passes');
      assert.ok(o.material.isMeshStandardMaterial);
      materials.add(o.material);
    });
    assert.equal(materials.size, meshCount(group), 'all static details batch by material');
    assertFiniteGeometry(group); assertWardClear(group, options); V.disposeGroup(group);
  }
});

test('working corridor tubes are sparse, pale warm, separated, and match pooled-light metadata', () => {
  const options = wardOptions(), group = V.decorateWard(THREE, options), lamps = group.userData.practicals;
  assert.ok(lamps.length > 0 && lamps.length <= 8);
  let glowing = 0, deadVertices = 0;
  group.traverse(o => {
    if (!o.isMesh) return;
    if (o.material.emissive.getHex() !== 0) {
      glowing++;
      assert.equal(o.material.emissive.getHex(), 0xe6d6b5);
      assert.ok(o.material.emissiveIntensity <= 0.5);
      // One small box/tube per practical; the other tube in its housing is dead.
      assert.equal(o.geometry.attributes.position.count, lamps.length * 36);
      const pos = o.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 36) {
        const bounds = new THREE.Box3();
        for (let j = i; j < i + 36; j++) bounds.expandByPoint(new THREE.Vector3().fromBufferAttribute(pos, j));
        const center = bounds.getCenter(new THREE.Vector3());
        assert.ok(lamps.some(l => Math.hypot(l.x - center.x, l.z - center.z) < 0.07));
      }
    } else if (!o.material.map && o.material.color.getHex() !== 0) deadVertices += o.geometry.attributes.position.count;
  });
  assert.equal(glowing, 1);
  assert.ok(deadVertices >= lamps.length * 7 * 36, 'at most one in four fixtures has a surviving tube');
  for (let i = 0; i < lamps.length; i++) {
    const lamp = lamps[i];
    assert.deepEqual(Object.keys(lamp).sort(), ['color', 'phase', 'x', 'z']);
    assert.ok([lamp.x, lamp.z, lamp.phase].every(Number.isFinite));
    assert.equal(lamp.color, 0xe6d6b5);
    assert.ok(lamp.phase >= 0 && lamp.phase < Math.PI * 2);
    for (let j = 0; j < i; j++) assert.ok(Math.hypot(lamp.x - lamps[j].x, lamp.z - lamps[j].z) >= 12);
  }
  V.disposeGroup(group);
});

test('corridor placement and lamp phases are seed-deterministic across disposal and fresh caches', () => {
  const options = wardOptions(), first = V.decorateWard(THREE, options), expected = wardSnapshot(first);
  V.disposeGroup(first);
  const second = V.decorateWard(THREE, options);
  assert.equal(wardSnapshot(second), expected);
  const fresh = { ...context, window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, '../public/visuals.js'), 'utf8'), fresh);
  const regenerated = fresh.window.HollowVisuals.decorateWard(THREE, options);
  assert.equal(wardSnapshot(regenerated), expected);
  const different = V.decorateWard(THREE, { ...options, seed: 43 });
  assert.notEqual(wardSnapshot(different), expected);
  V.disposeGroup(second); V.disposeGroup(different); fresh.window.HollowVisuals.disposeGroup(regenerated);
});

test('exit placards follow connected corridor routes rather than pointing through rooms', () => {
  const grid = Array.from({ length: 7 }, () => Array(25).fill(1));
  for (let x = 1; x < 25; x++) grid[2][x] = 0;
  for (let x = 1; x < 24; x++) grid[4][x] = 0; // Disconnected service hall.
  const options = { grid, rooms: [], cellSize: 3, height: 3.2, seed: 12 };
  const group = V.decorateWard(THREE, options);
  let signs = 0;
  group.traverse(o => {
    const lines = o.material?.map?.image.getContext('2d').text || [];
    if (!lines.includes('EVACUATION ROUTE')) return;
    signs++;
    const right = lines.includes('EXIT >'), pos = o.geometry.attributes.position, normal = o.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      assert.ok(pos.getZ(i) >= 6 && pos.getZ(i) <= 9, 'only the connected hall has signs');
      // On north/south walls, local right is +/-world X respectively.
      assert.ok((right ? 1 : -1) * normal.getZ(i) > 0.99, 'arrow points east toward the exit');
    }
  });
  assert.ok(signs > 0);
  assertWardClear(group, options); V.disposeGroup(group);
  const blocked = V.decorateWard(THREE, { ...options, rooms: [{ x: 10, z: 2, w: 1, d: 1 }] });
  blocked.traverse(o => {
    if (!(o.material?.map?.image.getContext('2d').text || []).includes('EVACUATION ROUTE')) return;
    const pos = o.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) assert.ok(pos.getX(i) > 33, 'route cannot cross excluded room cells');
  });
  V.disposeGroup(blocked);
});

test('corridor teardown disposes owned batches once and preserves bounded shared caches', () => {
  const options = wardOptions(), first = V.decorateWard(THREE, options), second = V.decorateWard(THREE, options);
  const shared = new Set(), owned = new Set();
  first.traverse(o => {
    if (!o.isMesh) return;
    for (const resource of [o.geometry, o.material, o.material.map, o.material.normalMap, o.material.roughnessMap]) {
      if (resource) (resource.userData.hollowShared ? shared : owned).add(resource);
    }
  });
  const disposals = new Map();
  for (const resource of [...shared, ...owned]) resource.addEventListener('dispose', () => disposals.set(resource, (disposals.get(resource) || 0) + 1));
  const parent = new THREE.Group(); parent.add(first);
  V.disposeGroup(first); V.disposeGroup(first);
  assert.equal(first.parent, null);
  assert.ok(owned.size > 0);
  for (const resource of owned) assert.equal(disposals.get(resource), 1);
  for (const resource of shared) assert.equal(disposals.get(resource), undefined);
  for (const seed of [43, 44, 45]) {
    const rebuilt = V.decorateWard(THREE, { ...options, seed });
    rebuilt.traverse(o => {
      if (!o.isMesh) return;
      for (const resource of [o.material, o.material.map, o.material.normalMap, o.material.roughnessMap]) {
        if (resource) assert.ok(shared.has(resource), 'seed must not create new cached materials or maps');
      }
    });
    V.disposeGroup(rebuilt);
  }
  assertFiniteGeometry(second); V.disposeGroup(second);
  for (const resource of shared) assert.equal(disposals.get(resource), undefined);
});

test('empty, room-only, ragged and low-ceiling wards remain safe without overhead obstructions', () => {
  for (const options of [{}, { grid: null }, { grid: [] }, { grid: [[1, 1], [1, 1]] },
    { grid: [[0]], cellSize: NaN }, { grid: [[0]], height: Infinity },
    { grid: [[1, 1, 1], [1, 0, 1], [1, 1, 1]], rooms: [{ x: 1, z: 1, w: 1, d: 1 }] }]) {
    const group = V.decorateWard(THREE, options);
    assert.equal(meshCount(group), 0); assert.equal(group.userData.practicals.length, 0); V.disposeGroup(group);
  }
  for (const s of [0.5, 1.5, 3, 5]) for (const height of [1.5, 2.7, 2.95, 4]) {
    const options = { grid: [[1, 1, 1, 1, 1], [1, 0, 0, 0, 1], [1, 0, 1], [], [1, 1, 1]], rooms: [], cellSize: s, height, seed: 7 };
    const group = V.decorateWard(THREE, options);
    if (height < 2.95) assert.equal(group.userData.practicals.length, 0);
    assert.ok(meshCount(group) <= 13);
    assertFiniteGeometry(group); assertWardClear(group, options); V.disposeGroup(group);
  }
});

test('flashlight owns its switchable optics and disposes that texture without touching caches', () => {
  const light = V.makeFlashlight(THREE), u = light.userData;
  assert.ok(u.lens.isMesh && u.lens.material === u.lensMaterial);
  assert.ok(u.muzzlePosition.z < 0);
  assert.ok(meshCount(light) <= 8);
  let mapDisposals = 0;
  u.lensMaterial.map.addEventListener('dispose', () => mapDisposals++);
  assertFiniteGeometry(light); V.disposeGroup(light); V.disposeGroup(light);
  assert.equal(mapDisposals, 1);
});
