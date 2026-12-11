'use strict';
// The creepier creatures (creature-ai.js): stop-motion holds, keeping pace with the prey, the "behind you" spots and
// eyeshine. Pure functions, so these pin the rules the game builds its scares on.
const test = require('node:test');
const assert = require('node:assert/strict');
const AI = require('../public/creature-ai.js');

test('stop-motion holds a frame for a beat, and now and then for much longer', () => {
  const S = AI.STUTTER;
  for (let i = 0; i <= 20; i++) {
    const r2 = i / 20;
    const short = AI.stutterHold(.9, r2), long = AI.stutterHold(.05, r2);
    assert.ok(short >= S.min - 1e-9 && short <= S.max + 1e-9, `short ${short}`);
    assert.ok(long >= S.freezeMin - 1e-9 && long <= S.freezeMax + 1e-9, `long ${long}`);
    assert.ok(long > short);
  }
  // Bad input still gives a sensible hold.
  assert.ok(AI.stutterHold(NaN, undefined) > 0);
});

test('unseen, it walks when its prey walks and stops a beat after they stop, with one late step', () => {
  let still = 0, steps = 0, moved = 0;
  const dt = 1 / 60;
  // Walking: it moves.
  for (let i = 0; i < 30; i++) { const r = AI.mirrorStep(still, true, dt, false); still = r.still; if (r.move) moved++; if (r.lateStep) steps++; }
  assert.equal(moved, 30); assert.equal(steps, 0);
  // They stop: it carries on for under a third of a second, then stands, and its last step lands once.
  let movingFrames = 0;
  for (let i = 0; i < 120; i++) { const r = AI.mirrorStep(still, false, dt, false); still = r.still; if (r.move) movingFrames++; if (r.lateStep) steps++; }
  assert.ok(movingFrames > 0 && movingFrames * dt <= AI.MIRROR.stop + dt, `${movingFrames}`);
  assert.equal(steps, 1);
  // They move again: so does it, at once.
  const r = AI.mirrorStep(still, true, dt, false);
  assert.equal(r.move, true); assert.equal(r.still, 0);
});

test('looked at, it does not move, and gives no late step', () => {
  let still = 0, late = 0;
  for (let i = 0; i < 60; i++) {
    const r = AI.mirrorStep(still, i < 20, 1 / 60, true); still = r.still;
    assert.equal(r.move, false); if (r.lateStep) late++;
  }
  assert.equal(late, 0);
});

test('behind someone\'s back means behind where they face', () => {
  // Survivor at the origin facing yaw 0 looks toward -z.
  assert.equal(AI.behindBack(0, 0, 0, 0, 6), true);
  assert.equal(AI.behindBack(0, 0, 0, 0, -6), false);
  assert.equal(AI.behindBack(0, 0, Math.PI, 0, -6), true);
  assert.equal(AI.behindBack(0, 0, 0, 6, 0), false, 'beside them is not behind');
});

test('"behind you" spots are behind the survivor, out of their view, a few metres off', () => {
  for (const yaw of [0, 1, 2.5, -2, Math.PI]) {
    const spots = AI.behindSpots(10, 20, yaw, 42);
    assert.ok(spots.length >= 12);
    // Repeatable for a seed.
    assert.deepEqual(spots, AI.behindSpots(10, 20, yaw, 42));
    for (const [x, z] of spots) {
      const d = Math.hypot(x - 10, z - 20);
      assert.ok(d >= 5 && d <= 9.5, `distance ${d}`);
      assert.ok(AI.outOfView(10, 20, yaw, x, z), `out of view at yaw ${yaw}`);
      assert.ok(AI.behindBack(10, 20, yaw, x, z));
    }
    // Straight behind comes first.
    const [x0, z0] = spots[0];
    assert.ok(Math.abs(Math.atan2(x0 - 10, z0 - 20) - Math.atan2(Math.sin(yaw), Math.cos(yaw))) < 1e-9);
  }
  // Straight ahead is in view.
  assert.equal(AI.outOfView(0, 0, 0, 0, -8), false);
});

test('eyeshine: only with the torch on, the beam on the eyes and the eyes facing back down it', () => {
  // Survivor at the origin facing -z; creature 10 m ahead looking back at them (yaw 0 faces +z).
  assert.ok(AI.eyeshine(0, 0, 0, true, 0, -10, 0) > .9);
  assert.equal(AI.eyeshine(0, 0, 0, false, 0, -10, 0), 0, 'torch off');
  assert.equal(AI.eyeshine(0, 0, 0, true, 0, -10, Math.PI), 0, 'facing away');
  assert.equal(AI.eyeshine(0, 0, 0, true, 6, -10, 0), 0, 'outside the beam');
  assert.equal(AI.eyeshine(0, 0, 0, true, 0, -1.5, 0), 0, 'too close to shine');
  assert.equal(AI.eyeshine(0, 0, 0, true, 0, -40, 0), 0, 'too far');
  const k = AI.eyeshine(0, 0, 0, true, 0, -10, 0);
  assert.ok(k >= 0 && k <= 1);
});
