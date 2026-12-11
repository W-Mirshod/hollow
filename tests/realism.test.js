'use strict';

// realism.mjs: the torch cookie and mist textures are deterministic data with a known shape, and the layer wires
// itself into a scene (fog node, spot map, shadow tuning) and back out again without touching game-owned fog values.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const load = () => import(pathToFileURL(path.join(__dirname, '..', 'public', 'realism.mjs')).href);
const three = async () => [await import('three/webgpu'), await import('three/tsl')];

function sampler(data, size) {
  // brightness (green channel, 0..1) at map radius r along angle a
  return (r, a = 0) => {
    const x = Math.round(((Math.cos(a) * r + 1) / 2) * size - 0.5), y = Math.round(((Math.sin(a) * r + 1) / 2) * size - 0.5);
    return data[(Math.min(size - 1, Math.max(0, y)) * size + Math.min(size - 1, Math.max(0, x))) * 4 + 1] / 255;
  };
}

test('torch cookie: hot centre, bright core, dim spill, dark outside the cone, the same every time', async () => {
  const { cookiePixels, TORCH_ANGLE, CORE_ANGLE } = await load();
  const size = 256, data = cookiePixels(size), at = sampler(data, size);
  assert.equal(data.length, size * size * 4);
  assert.deepEqual(cookiePixels(size), data, 'deterministic');
  const rc = Math.tan(CORE_ANGLE) / Math.tan(TORCH_ANGLE);
  assert.ok(at(0) > 0.9, 'centre is the brightest part: ' + at(0));
  for (let a = 0; a < Math.PI * 2; a += Math.PI / 4) {
    assert.ok(at(rc * 0.5, a) > 0.6, 'core stays bright at ' + a.toFixed(2));
    const spill = at((rc + 1) / 2 + 0.05, a);
    assert.ok(spill > 0.04 && spill < 0.3, 'spill is dim but present: ' + spill.toFixed(3));
    assert.ok(at(0.99, a) < 0.03, 'fades out at the cone edge');
  }
  assert.ok(at(1.4, Math.PI / 4) === 0, 'map corners are dark');
  // alpha is opaque everywhere; the tint stays a gentle shift (cool at the core rim, warm in the spill)
  for (let i = 0; i < data.length; i += 4 * 97) { assert.equal(data[i + 3], 255); assert.ok(Math.abs(data[i] - data[i + 1]) <= 16 && Math.abs(data[i + 2] - data[i + 1]) <= 16); }
});

test('mist noise covers the full range in both channels and tiles', async () => {
  const { mistPixels } = await load();
  const size = 64, data = mistPixels(size);
  for (const c of [0, 1]) {
    let lo = 255, hi = 0; for (let i = c; i < data.length; i += 4) { lo = Math.min(lo, data[i]); hi = Math.max(hi, data[i]); }
    assert.ok(lo < 10 && hi > 245, `channel ${c} spans ${lo}..${hi}`);
    // left and right edges continue each other (tileable): neighbouring texels across the seam differ only a little
    let seam = 0; for (let y = 0; y < size; y++) seam = Math.max(seam, Math.abs(data[(y * size + size - 1) * 4 + c] - data[(y * size) * 4 + c]));
    assert.ok(seam < 40, `channel ${c} seam step ${seam}`);
  }
});

test('ground mist follows the fog and stays bounded', async () => {
  const { mistFromFog } = await load();
  assert.equal(mistFromFog(0), 0);
  assert.equal(mistFromFog(undefined), 0);
  assert.ok(mistFromFog(0.024) > mistFromFog(0.012));
  assert.ok(mistFromFog(1) <= 0.18);
});

test('the layer installs the cookie, height fog and shadow tuning, follows quality, and removes itself', async () => {
  const [THREE, TSL] = await three();
  const { default: R, TORCH_ANGLE } = await load();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(70, 1, 0.04, 700);
  scene.fog = new THREE.FogExp2(0x101010, 0.025); scene.add(camera);
  const spot = new THREE.SpotLight(0xfff1d6, 0, 24, 0.42, 0.55); camera.add(spot);
  const target = new THREE.Object3D(); target.position.set(0, -0.25, -6); camera.add(target); spot.target = target;
  spot.userData.level = 4; spot.shadow.radius = 2; spot.shadow.normalBias = 0;
  const rl = R.create({ THREE, TSL, scene, camera, spot, quality: 'high' });
  let s = rl.snapshot();
  assert.equal(s.cookie, true); assert.equal(s.heightFog, true); assert.equal(s.torchAngle, +TORCH_ANGLE.toFixed(3));
  assert.equal(s.shadowRadius, 3); assert.ok(s.normalBias > 0);
  assert.ok(s.mist > 0, 'mist follows the fog');
  // the game keeps owning the fog: changing it moves the uniforms, not the other way round
  scene.fog.density = 0.01; scene.fog.color.setRGB(0.2, 0.1, 0.05);
  camera.updateMatrixWorld(true); rl.update(1 / 60);
  assert.equal(rl.uniforms.density.value, 0.01); assert.ok(Math.abs(rl.uniforms.color.value.r - 0.2) < 1e-6);
  assert.ok(rl.uniforms.torchDir.value.z < -0.9, 'beam points down the view');
  assert.ok(rl.uniforms.torch.value.r > 0, 'torch on lights the haze');
  spot.userData.level = 0; rl.update(1 / 60); assert.equal(rl.uniforms.torch.value.r, 0, 'torch off: no haze');
  const lamps = [new THREE.PointLight(0xffffff, 1, 13), new THREE.PointLight(0xffffff, 1, 13)];
  rl.setPracticals(lamps);
  assert.equal(rl.snapshot().lampShadows, 1, 'high: the nearest lamp casts shadows');
  assert.equal(lamps[0].castShadow, true); assert.equal(lamps[1].castShadow, false); assert.equal(lamps[0].shadow.mapSize.x, 512);
  lamps[0].intensity = 0; rl.update(0); assert.equal(lamps[0].shadow.autoUpdate, false, 'a dark lamp renders no shadow map');
  lamps[0].intensity = 2; rl.update(0); assert.equal(lamps[0].shadow.autoUpdate, true);
  rl.setQuality('medium'); assert.equal(lamps[0].castShadow, false, 'medium: lamps cast none');
  rl.setQuality('high'); assert.equal(lamps[0].castShadow, true);
  rl.setQuality('low'); s = rl.snapshot(); assert.equal(s.lampShadows, 0); assert.equal(s.quality, 'low'); assert.equal(s.shadowRadius, 1); assert.equal(rl.uniforms.detail.value, 0);
  rl.setMist(0.1, 1.2); rl.update(0); assert.ok(Math.abs(rl.uniforms.mist.value - 0.1) < 1e-6); assert.equal(rl.uniforms.height.value, 1.2);
  rl.setQuality('nonsense'); assert.equal(rl.quality, 'medium');
  rl.dispose();
  assert.equal(scene.fogNode, null); assert.equal(spot.map, null); assert.equal(spot.angle, 0.42); assert.equal(spot.shadow.radius, 2);
  assert.equal(scene.fog.density, 0.01, 'the game fog itself is never changed');
});

test('works without a torch and without fog', async () => {
  const [THREE, TSL] = await three();
  const { default: R } = await load();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const rl = R.create({ THREE, TSL, scene, camera });
  rl.update(0.016);
  assert.equal(rl.snapshot().cookie, false); assert.equal(rl.uniforms.density.value, 0);
  assert.throws(() => R.create({ THREE, TSL, scene }), /needs/);
  rl.dispose();
});

test('low tier swaps in a fog build without mist noise, and back', async () => {
  const [THREE, TSL] = await three();
  const { default: R } = await load();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  scene.fog = new THREE.FogExp2(0x101010, 0.02);
  const rl = R.create({ THREE, TSL, scene, camera, quality: 'high' });
  const high = scene.fogNode; assert.equal(rl.snapshot().mistNoise, true);
  rl.setQuality('medium'); assert.equal(scene.fogNode, high, 'medium keeps the same build (no rebuild)');
  rl.setQuality('low'); assert.notEqual(scene.fogNode, high); assert.equal(rl.snapshot().mistNoise, false); assert.equal(rl.snapshot().heightFog, true);
  const low = scene.fogNode;
  rl.setQuality('high'); assert.equal(scene.fogNode, high, 'cached builds are reused');
  rl.setQuality('low'); assert.equal(scene.fogNode, low);
  rl.dispose(); assert.equal(scene.fogNode, null);
});

test('the nearest lamp shadow sees static geometry only and renders when the lamp moves or the level changes', async () => {
  const [THREE, TSL] = await three();
  const { default: R, STATIC_LAYER } = await load();
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera();
  const root = new THREE.Group(); scene.add(root);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); wall.castShadow = true; root.add(wall);
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshStandardMaterial()); root.add(decal);
  const monster = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); monster.castShadow = true; scene.add(monster);
  const lamps = [new THREE.PointLight(0xffffff, 1, 13), new THREE.PointLight(0xffffff, 1, 13)];
  lamps.forEach(l => scene.add(l));
  const rl = R.create({ THREE, TSL, scene, camera, quality: 'high' });
  rl.setPracticals(lamps, root);
  const cam = lamps[0].shadow.camera;
  assert.equal(cam.layers.mask, 1 << STATIC_LAYER, 'lamp shadow camera sees the static layer only');
  rl.update(0);
  assert.ok(wall.layers.isEnabled(STATIC_LAYER) && wall.layers.isEnabled(0), 'walls tagged, still visible to the camera');
  assert.ok(!decal.layers.isEnabled(STATIC_LAYER), 'non-casters untouched'); assert.ok(!monster.layers.isEnabled(STATIC_LAYER), 'outside the root untouched');
  assert.equal(lamps[0].shadow.autoUpdate, false); assert.equal(lamps[0].shadow.needsUpdate, true);
  let n = rl.snapshot().lampShadowRenders; assert.equal(n, 1); assert.equal(rl.snapshot().lampShadowStatic, true);
  lamps[0].shadow.needsUpdate = false; rl.update(0); rl.update(0);
  assert.equal(rl.snapshot().lampShadowRenders, 1, 'still lamp: no re-render'); assert.equal(lamps[0].shadow.needsUpdate, false);
  lamps[0].position.set(3, 2, 0); lamps[0].updateMatrixWorld(); rl.update(0);
  assert.equal(rl.snapshot().lampShadowRenders, 2, 'moved lamp re-renders once'); assert.equal(lamps[0].shadow.needsUpdate, true);
  lamps[0].shadow.needsUpdate = false;
  root.clear(); const wall2 = wall.clone(); root.add(wall2); rl.update(0);
  assert.ok(wall2.layers.isEnabled(STATIC_LAYER), 'a rebuilt level is tagged'); assert.equal(rl.snapshot().lampShadowRenders, 3);
  lamps[0].intensity = 0; rl.update(0); lamps[0].shadow.needsUpdate = false;
  lamps[0].intensity = 1; rl.update(0); assert.equal(lamps[0].shadow.needsUpdate, true, 'relit lamp re-renders');
  rl.setQuality('medium'); assert.equal(lamps[0].castShadow, false); assert.equal(cam.layers.mask, 1);
  rl.dispose(); assert.equal(lamps[0].shadow.autoUpdate, true); assert.equal(cam.layers.mask, 1);
});
