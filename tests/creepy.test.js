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

test('looking: in front within the torch, a few metres in the dark, never behind', () => {
  const CAI = require('../public/creature-ai.js');
  // Survivor at the origin facing yaw 0 looks down -z.
  assert.equal(CAI.looking(0, 0, 0, true, 0, -15), true);
  assert.equal(CAI.looking(0, 0, 0, false, 0, -15), false);
  assert.equal(CAI.looking(0, 0, 0, false, 0, -5), true);
  assert.equal(CAI.looking(0, 0, 0, true, 0, 10), false);
  assert.equal(CAI.looking(0, 0, 0, true, 12, -2), false);
});

test('caught in a look: stock still for its budget, then a lurch, and the budget refills only unwatched', () => {
  const CAI = require('../public/creature-ai.js');
  let s = CAI.caughtStep(undefined, true, .5);
  assert.equal(s.still, true);
  for (let i = 0; i < 4; i++) s = CAI.caughtStep(s, true, .5);
  assert.equal(s.still, false, 'the budget runs out');
  assert.ok(s.lurch > 0, 'it comes on in a lurch');
  s = CAI.caughtStep(s, true, 1);
  assert.equal(s.still, false); assert.equal(s.budget, 0, 'no refill while still watched');
  for (let i = 0; i < 20; i++) s = CAI.caughtStep(s, false, .5);
  assert.equal(s.budget, CAI.CAUGHT.budget);
  s = CAI.caughtStep(s, true, .1); assert.equal(s.still, true);
  s = CAI.caughtStep(s, false, .1); assert.equal(s.still, false); assert.equal(s.lurch, CAI.CAUGHT.lurch, 'looking away sets it off');
  assert.equal(CAI.caughtStep({}, true, .1, 1.1).budget.toFixed(2), '1.00', 'a smaller budget for some');
});

test('in plain sight: the middle and both sides of the body must be clear', () => {
  const CAI = require('../public/creature-ai.js');
  // A wall along x = 1 from z = -10 to z = -5.6: it hides the right side of a body standing at (0, -8) seen from (0, 0)? no;
  // simpler: a thin post at (.5, -4) clips the line to the right edge only.
  const post = (ax, az, bx, bz) => { for (let k = 0; k <= 1; k += .01) { const x = ax + (bx - ax) * k, z = az + (bz - az) * k; if (Math.hypot(x - .5, z + 4) < .2) return false; } return true; };
  assert.equal(post(0, 0, 0, -8), true, 'the middle alone is clear');
  assert.equal(CAI.inPlainSight(post, 0, 0, 0, -8, .9), false, 'but its side is behind the post');
  assert.equal(CAI.inPlainSight(() => true, 0, 0, 0, -8, .9), true);
});
