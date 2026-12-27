'use strict';
// public/engine.mjs: bodies with bones keep still far from the middle of the world, and rays still find them there;
// and materials built ahead of a picture are built for the lamps of that moment;
// and a level that was left is let go of.
const test = require('node:test'), assert = require('node:assert/strict'), path = require('node:path'), { pathToFileURL } = require('node:url');
const load = async () => { const T = await import('three/webgpu'); await import(pathToFileURL(path.join(__dirname, '../public/engine.mjs')).href); return T; };

function body(T, at) {
  const g = new T.BufferGeometry(), n = 24, p = new Float32Array(n * 3), si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { p.set([Math.sin(i) * .1, i / n * .5, Math.cos(i) * .1], i * 3); si.set([i % 2, 1 - i % 2, 0, 0], i * 4); sw.set([.7, .3, 0, 0], i * 4); }
  g.setAttribute('position', new T.BufferAttribute(p, 3)); g.setAttribute('skinIndex', new T.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new T.BufferAttribute(sw, 4));
  const a = new T.Bone(), b = new T.Bone(); b.position.y = .25; a.add(b);
  const mesh = new T.SkinnedMesh(g, new T.MeshBasicMaterial()); mesh.add(a); mesh.updateMatrixWorld(true); mesh.bind(new T.Skeleton([a, b]));
  b.rotation.z = .4; mesh.rotation.y = .7; mesh.position.copy(at);
  return mesh;
}
// What the graphics card works out, in its own 32-bit numbers: bindMatrixInverse * sum(bone * (bindMatrix * v)).
function onCard(T, mesh, i) {
  const f = Math.fround, mul = (m, v) => [0, 1, 2].map(r => f(f(f(f(m[r]) * v[0]) + f(f(m[4 + r]) * v[1])) + f(f(f(m[8 + r]) * v[2]) + f(m[12 + r]))));
  const v = mul(mesh.bindMatrix.elements, new T.Vector3().fromBufferAttribute(mesh.geometry.attributes.position, i).toArray()), B = mesh.skeleton.boneMatrices, si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight;
  let sum = [0, 0, 0];
  for (let k = 0; k < 2; k++) { const w = sw.getComponent(i, k), q = mul(B.subarray(si.getComponent(i, k) * 16), v); sum = sum.map((s, r) => f(s + f(q[r] * w))); }
  return mul(mesh.bindMatrixInverse.elements, sum);
}

test('a skinned body has the same shape in the middle of the world and eight kilometres out, to a hundredth of a millimetre', async () => {
  const T = await load(), here = body(T, new T.Vector3(1, 0, 2)), far = body(T, new T.Vector3(-4712.337, 1.62, 7903.218));
  for (const m of [here, far]) { m.updateMatrixWorld(true); m.skeleton.update(); }
  let worst = 0;
  for (let i = 0; i < 24; i++) { const a = onCard(T, here, i), b = onCard(T, far, i); worst = Math.max(worst, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])); }
  assert.ok(worst < 1e-5, `${(worst * 1000).toFixed(4)} mm`);
});

test('the bones are measured from a point that follows the body', async () => {
  const T = await load(), m = body(T, new T.Vector3(0, 0, 0)); m.updateMatrixWorld(true); assert.equal(m.skeleton.near.length(), 0);
  m.position.set(200, 0, 0); m.updateMatrixWorld(true); assert.equal(m.skeleton.near.x, 0);
  m.position.set(3000.4, 0, -900); m.updateMatrixWorld(true); assert.deepEqual(m.skeleton.near.toArray(), [3000, 0, -900]);
});

test('rays and bounds still work in the world', async () => {
  const T = await load(), at = new T.Vector3(4100, 0, -1800), m = body(T, at); m.updateMatrixWorld(true); m.skeleton.update();
  const v = new T.Vector3(); m.getVertexPosition(20, v); assert.ok(v.length() < 1, 'in the body\'s own space');
  m.localToWorld(v); assert.ok(v.distanceTo(at) < 1, 'near the body in the world');
});

test('building materials ahead of time does not go by the lamps of the last picture', async () => {
  const T = await load(), at = { _isDeviceLost: true, info: { calls: 7 } };
  await T.WebGPURenderer.prototype.compileAsync.call(at);
  assert.equal(at.info.calls, 8, 'the engine works its key out anew when this number changes');
});

test('what was drawn in a scene is forgotten when its level is left; other scenes keep theirs', async () => {
  const T = await load(), scene = {}, hands = {}, gone = [], made = new Set();
  for (const s of [scene, hands, scene]) { const one = { scene: s, dispose() { gone.push(one); made.delete(one); } }; made.add(one); }
  assert.equal(T.WebGPURenderer.prototype.forget.call({ _objects: { _renderObjects: made } }, scene), 2);
  assert.ok(gone.every(one => one.scene === scene)); assert.equal(made.size, 1);
  assert.equal(T.WebGPURenderer.prototype.forget.call({}, scene), 0, 'nothing drawn yet');
});

test('a thing that has not moved is left alone, and what hangs on it follows when it does, however it is asked', async () => {
  const T = await load(), a = new T.Object3D(), b = new T.Object3D(), c = new T.Object3D(), at = o => o.matrixWorld.elements[12]; a.add(b); b.add(c); b.position.x = 1; c.position.x = 1;
  a.updateMatrixWorld(); assert.deepEqual([a, b, c].map(at), [0, 1, 2]);
  let sums = 0; const was = T.Matrix4.prototype.multiplyMatrices; T.Matrix4.prototype.multiplyMatrices = function (...m) { sums++; return was.apply(this, m); };
  try { a.updateMatrixWorld(); assert.equal(sums, 0, 'nothing moved'); a.position.x = 10; a.updateMatrixWorld(); assert.equal(sums, 2); } finally { T.Matrix4.prototype.multiplyMatrices = was; }
  assert.equal(at(c), 12);
  a.position.x = 20; assert.equal(b.getWorldPosition(new T.Vector3()).x, 21); a.updateMatrixWorld(); assert.equal(at(c), 22, 'the parent was asked for alone, and the child still follows');
  const d = new T.Object3D(); d.position.x = 100; d.updateMatrixWorld(); d.add(c); d.updateMatrixWorld(); assert.equal(at(c), 101, 'hung on another thing');
  d.remove(c); c.updateMatrixWorld(); assert.equal(at(c), 1, 'and on none');
  c.matrixAutoUpdate = false; c.matrix.makeTranslation(7, 0, 0); c.matrixWorldNeedsUpdate = true; c.updateMatrixWorld(); assert.equal(at(c), 7, 'a matrix written by hand');
  c.matrixAutoUpdate = true; c.updateMatrixWorld(); assert.equal(at(c), 1, 'and given up again');
  const e = new T.Object3D(); e.updateMatrixWorld(); const like = new T.Object3D(); like.matrix.makeTranslation(9, 0, 0); e.copy(like); e.updateMatrixWorld(); assert.equal(at(e), 0, 'copied from one whose matrix was stale');
});

test('what is hidden follows once it is shown, or when it is asked for', async () => {
  const T = await load(), a = new T.Object3D(), b = new T.Object3D(), c = new T.Object3D(), at = o => o.matrixWorld.elements[12]; a.add(b); b.add(c); a.updateMatrixWorld(); b.visible = false;
  a.position.x = 5; a.updateMatrixWorld(); assert.equal(at(c), 0); assert.equal(c.getWorldPosition(new T.Vector3()).x, 5);
  a.position.x = 6; a.updateMatrixWorld(true); assert.equal(at(c), 6); a.position.x = 7; a.updateMatrixWorld(); b.visible = true; a.updateMatrixWorld(); assert.equal(at(c), 7);
});

test('a number of a material is brought up to date once a picture, one of a thing each time', async () => {
  const T = await load(), f = new T.NodeFrame(), n = when => ({ asked: 0, getUpdateType: () => when, updateReference() { return this; }, update() { this.asked++; } }), r = n('render'), o = n('object'), s = n('frame');
  for (let i = 0; i < 3; i++) for (const x of [r, o, s]) f.updateNode(x); assert.deepEqual([r.asked, o.asked, s.asked], [0, 3, 0], 'as the engine has it: number 0 is no picture');
  for (let k = 1; k < 3; k++) { f.renderId = k; f.frameId = 1; for (let i = 0; i < 3; i++) for (const x of [r, o, s]) f.updateNode(x); } assert.deepEqual([r.asked, o.asked, s.asked], [2, 9, 1]);
  const g = new T.NodeFrame(); g.renderId = 2; g.updateNode(r); assert.equal(r.asked, 3, 'another renderer has its own count');
});

test('lamps behind branches all add to the same sums: these begin before the first branch, and once', async () => {
  const T = await load(), S = await import('three/tsl'), seen = [], sum = name => ({ addAssign(v) { assert.equal(v, 0); seen.push(name); } });
  const builder = { context: { reflectedLight: { directDiffuse: sum('diffuse'), directSpecular: sum('specular') }, lightingModel: { sheenSpecularDirect: sum('sheen'), direct() { seen.push('lamp'); } } } };
  const lamp = () => ({ light: { isPointLight: true }, cutoffDistanceNode: S.float(4), colorNode: S.vec3(1), getLightVector: () => S.vec3(0, 1, 0) }), before = S.getCurrentStack();
  S.setCurrentStack(S.stack());
  try { for (let i = 0; i < 3; i++) T.LightsNode.prototype.setupDirectLight.call({}, builder, lamp(), {}); } finally { S.setCurrentStack(before); }
  assert.deepEqual(seen, ['diffuse', 'specular', 'sheen'], 'nothing is lit outside a branch');
});
