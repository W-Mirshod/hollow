const test = require('node:test');
const assert = require('node:assert/strict');
const AA = require('../public/aimassist.js');

const view = (yaw = 0, pitch = 0) => ({ x: 0, y: 1.6, z: 0, yaw, pitch });
// A body straight ahead (looking down -Z), a little right, and one off to the side.
const ahead = { x: 0, y: 1.6, z: -10, r: .4 };

test('offset: yaw 0 looks down -Z, positive yaw turns left', () => {
  const o = AA.offset(view(), ahead);
  assert.ok(Math.abs(o.dyaw) < 1e-9 && Math.abs(o.dpitch) < 1e-9);
  const left = AA.offset(view(), { x: -10, y: 1.6, z: -10, r: .4 });
  assert.ok(Math.abs(left.dyaw - Math.PI / 4) < 1e-9, 'a body to the left is reached by turning yaw up');
  const above = AA.offset(view(), { x: 0, y: 11.6, z: -10, r: .4 });
  assert.ok(Math.abs(above.dpitch - Math.PI / 4) < 1e-9);
});

test('pick: nearest the crosshair inside the cone; nothing behind, out of range or far off', () => {
  const near = { x: .8, y: 1.6, z: -10, r: .4 }, wide = { x: 6, y: 1.6, z: -10, r: .4 };
  const sel = AA.pick(view(), [wide, near], false);
  assert.equal(sel.index, 1);
  assert.ok(sel.inPull);
  assert.equal(AA.pick(view(), [wide], false), null, '31 degrees off is never helped');
  assert.equal(AA.pick(view(), [{ x: 0, y: 1.6, z: 10, r: .4 }], false), null, 'behind');
  assert.equal(AA.pick(view(), [{ x: 0, y: 1.6, z: -60, r: .4 }], false), null, 'out of range');
  assert.equal(AA.pick(view(), [{ x: NaN, y: 0, z: 0 }], false), null);
  assert.equal(AA.pick(view(), [], false), null);
});

test('aiming widens the cone', () => {
  const t = { x: 1.6, y: 1.6, z: -10, r: .3 }; // about 9 degrees off: outside the hip cone, inside the aiming cone
  const hip = AA.pick(view(), [t], false), aimed = AA.pick(view(), [t], true);
  assert.ok(!hip || !hip.inPull);
  assert.ok(aimed && aimed.inPull);
});

test('pull eases toward the target, is capped per second and stops once on the body', () => {
  const t = { x: .9, y: 1.6, z: -10, r: .3 };
  let v = view();
  const first = AA.pull(AA.pick(v, [t], false), 1 / 60);
  assert.ok(first.yaw < 0, 'a body to the right is reached by turning yaw down');
  assert.ok(Math.hypot(first.yaw, first.pitch) <= AA.TUNE.maxRate / 60 + 1e-12);
  for (let i = 0; i < 240; i++) { const s = AA.pull(AA.pick(v, [t], false), 1 / 60); v = { ...v, yaw: v.yaw + s.yaw, pitch: v.pitch + s.pitch }; }
  const end = AA.pick(v, [t], false);
  assert.ok(end.ang <= end.body, 'after four seconds the crosshair is on the body');
  assert.deepEqual(AA.pull(null, 1 / 60), { yaw: 0, pitch: 0 });
  assert.deepEqual(AA.pull(AA.pick(view(), [ahead], false), 0), { yaw: 0, pitch: 0 });
});

test('friction slows the drag on or beside a body only', () => {
  assert.equal(AA.friction(AA.pick(view(), [ahead], false)), AA.TUNE.slow);
  assert.equal(AA.friction(null), 1);
});
